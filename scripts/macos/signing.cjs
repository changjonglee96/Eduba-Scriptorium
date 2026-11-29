const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawnSync } = require('node:child_process')

function mode(env = process.env) {
  const value = env.EDUBA_MAC_SIGNING_MODE || 'adhoc'
  if (!['adhoc', 'developer-id'].includes(value)) throw new Error(`Unknown macOS signing mode: ${value}`)
  return value
}

function notaryCredentials(env = process.env) {
  if (env.APPLE_KEYCHAIN_PROFILE) return { keychainProfile: env.APPLE_KEYCHAIN_PROFILE, ...(env.APPLE_KEYCHAIN ? { keychain: env.APPLE_KEYCHAIN } : {}) }
  if (env.APPLE_API_KEY && env.APPLE_API_KEY_ID && env.APPLE_API_ISSUER) return { appleApiKey: env.APPLE_API_KEY, appleApiKeyId: env.APPLE_API_KEY_ID, appleApiIssuer: env.APPLE_API_ISSUER }
  if (env.APPLE_ID && env.APPLE_APP_SPECIFIC_PASSWORD && env.APPLE_TEAM_ID) return { appleId: env.APPLE_ID, appleIdPassword: env.APPLE_APP_SPECIFIC_PASSWORD, teamId: env.APPLE_TEAM_ID }
  throw new Error('Developer ID mode requires notarization credentials. Prefer an APPLE_KEYCHAIN_PROFILE; no unsigned or unnotarized fallback is allowed.')
}

function signingConfiguration(env = process.env) {
  const signingMode = mode(env)
  const identity = env.EDUBA_MAC_SIGNING_IDENTITY || env.CSC_NAME
  if (signingMode === 'developer-id') {
    if (!identity || identity === '-') throw new Error('Developer ID mode requires EDUBA_MAC_SIGNING_IDENTITY (certificate name without the Developer ID Application prefix, or SHA-1 hash).')
    notaryCredentials(env)
  }
  return {
    identity: signingMode === 'adhoc' ? '-' : identity.replace(/^Developer ID Application:\s*/, ''),
    type: 'distribution', hardenedRuntime: true, strictVerify: true,
    entitlements: `build/entitlements.mac.${signingMode}.plist`,
    entitlementsInherit: `build/entitlements.mac.${signingMode}.plist`,
    notarize: signingMode === 'developer-id',
  }
}

function run(command, args, required = true) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 })
  const value = { command, args, status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' }
  if (required && (result.error || result.status !== 0)) throw new Error(`${command} failed (${result.status}): ${value.stderr || result.error}`)
  return value
}

function walk(root) {
  const entries = []
  function visit(directory) {
    for (const name of fs.readdirSync(directory).sort()) {
      const file = path.join(directory, name), stat = fs.lstatSync(file)
      if (stat.isSymbolicLink()) entries.push({ file, type: 'symlink', target: fs.readlinkSync(file) })
      else if (stat.isDirectory()) { entries.push({ file, type: 'directory' }); visit(file) }
      else if (stat.isFile()) entries.push({ file, type: 'file' })
    }
  }
  visit(root)
  return entries
}

function manifest(app) {
  return walk(app).map(entry => ({
    path: path.relative(app, entry.file), type: entry.type,
    ...(entry.type === 'file' ? { sha256: crypto.createHash('sha256').update(fs.readFileSync(entry.file)).digest('hex') } : {}),
    ...(entry.type === 'symlink' ? { target: entry.target } : {}),
  }))
}

function isMachO(file) {
  const fd = fs.openSync(file, 'r'), bytes = Buffer.alloc(4)
  try { if (fs.readSync(fd, bytes, 0, 4, 0) !== 4) return false }
  finally { fs.closeSync(fd) }
  return ['feedface', 'cefaedfe', 'feedfacf', 'cffaedfe', 'cafebabe', 'bebafeca', 'cafebabf', 'bfbafeca'].includes(bytes.toString('hex'))
}

function auditBundle(app, signingMode = 'adhoc', required = true) {
  const entries = walk(app)
  const targets = [app, ...entries.filter(e =>
    e.type === 'directory' && /\.(app|framework|xpc)$/.test(e.file) || e.type === 'file' && isMachO(e.file)
  ).map(e => e.file)]
  const signatures = targets.map(file => ({
    path: path.relative(app, file) || '.',
    ...run('codesign', ['--verify', '--strict', '--verbose=2', file], false),
  }))
  const deep = run('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], false)
  const details = run('codesign', ['--display', '--verbose=4', app], false)
  const description = details.stdout + details.stderr
  const codeResources = fs.existsSync(path.join(app, 'Contents/_CodeSignature/CodeResources'))
  const correctMode = signingMode === 'adhoc'
    ? /Signature=adhoc/.test(description) && !/linker-signed/.test(description)
    : /Authority=Developer ID Application:/.test(description) && /TeamIdentifier=(?!not set)\S+/.test(description) && /runtime/.test(description)
  const failures = signatures.filter(x => x.status !== 0)
  const valid = deep.status === 0 && details.status === 0 && codeResources && correctMode && failures.length === 0
  const report = { app, signingMode, codeResources, valid, targetCount: targets.length, failedTargetCount: failures.length, signatures, deep, details }
  if (required && !valid) throw new Error(`Invalid ${signingMode} bundle: CodeResources=${codeResources}, nested failures=${failures.length}, deep=${deep.stderr}, signature=${description}`)
  return report
}

async function beforePack(context) {
  if (context.electronPlatformName !== 'darwin') return
  signingConfiguration()
  if (process.env.CSC_IDENTITY_AUTO_DISCOVERY === 'false') throw new Error('CSC_IDENTITY_AUTO_DISCOVERY=false disables the explicit macOS signing step; unset it for this build.')
}

async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`)
  const resources = path.join(app, 'Contents/Resources')
  for (const relative of ['Contents/Info.plist', 'Contents/Resources/app.asar']) {
    if (!fs.existsSync(path.join(app, relative))) throw new Error(`Pre-sign resource missing: ${relative}`)
  }
  const entries = walk(resources)
  // better-sqlite3 13 ships platform N-API prebuilds; older releases used
  // build/Release/better_sqlite3.node. Validate the target platform's binary.
  const arch = ['ia32','x64','armv7l','arm64','universal'][context.arch]
  if (!entries.some(e => e.type === 'file' && (
    e.file.endsWith(`/better-sqlite3/prebuilds/darwin-${arch}.node`) || e.file.endsWith('/better_sqlite3.node')
  ))) throw new Error(`Native SQLite module for darwin-${arch} missing before signing`)
  const looseDB = entries.filter(e => e.type === 'file' && /\.(sqlite|sqlite3|db)$/i.test(e.file))
  const archivedDB = require('@electron/asar').listPackage(path.join(resources, 'app.asar')).filter(name => /\.(sqlite|sqlite3|db)$/i.test(name))
  if (looseDB.length || archivedDB.length) throw new Error('Corpus/user DB must not be included in the app bundle')
}

async function afterSign(context) {
  if (context.electronPlatformName !== 'darwin') return
  const app = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`)
  const signingMode = mode(), audit = auditBundle(app, signingMode)
  if (signingMode === 'developer-id') {
    run('xcrun', ['stapler', 'validate', app])
    run('spctl', ['--assess', '--type', 'execute', '--verbose=4', app])
  }
  const directory = process.env.EDUBA_SIGNING_AUDIT_DIR || context.outDir
  fs.mkdirSync(directory, { recursive: true })
  // Only write outside the signed bundle. No resource cleanup happens here.
  fs.writeFileSync(path.join(directory, 'after-sign.json'), JSON.stringify({ ...audit, manifest: manifest(app) }, null, 2) + '\n')
}

module.exports = { mode, notaryCredentials, signingConfiguration, run, walk, manifest, auditBundle, beforePack, afterPack, afterSign }
