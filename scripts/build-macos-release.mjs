import { createRequire } from 'node:module'
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const require = createRequire(import.meta.url)
const { signingConfiguration, notaryCredentials, run, auditBundle, manifest } = require('./macos/signing.cjs')
const root = path.resolve(import.meta.dirname, '..')
const pkg = require('../package.json')
const args = process.argv.slice(2)
const option = (name, fallback) => args.includes(name) ? args[args.indexOf(name) + 1] : fallback
const signingMode = option('--mode', 'adhoc')
const env = { ...process.env, EDUBA_MAC_SIGNING_MODE: signingMode }
// Validate before building, creating output, or importing a certificate.
signingConfiguration(env)
if (process.platform !== 'darwin') throw new Error('macOS signing requires a macOS build host')
if (env.CSC_IDENTITY_AUTO_DISCOVERY === 'false') throw new Error('Unset CSC_IDENTITY_AUTO_DISCOVERY=false; it disables macOS signing')
if (signingMode === 'developer-id' && !env.CSC_LINK) {
  const identities = run('security', ['find-identity', '-v', '-p', 'codesigning']).stdout
  if (!identities.includes('Developer ID Application:')) throw new Error('No Developer ID Application identity is available; install the certificate and private key or set CSC_LINK')
}
if (args.includes('--preflight-only')) { console.log(`Preflight passed: ${signingMode}`); process.exit(0) }

const auditRoot = path.join(root, 'artifacts')
fs.mkdirSync(auditRoot, { recursive: true })
const auditDirectory = fs.mkdtempSync(path.join(auditRoot, `macos-signing-${pkg.version}-${signingMode}-`))
const stage = path.join(auditDirectory, 'build')
env.EDUBA_RELEASE_OUTPUT = stage
env.EDUBA_SIGNING_AUDIT_DIR = auditDirectory
const suffix = signingMode === 'adhoc' ? ' Ad-hoc' : ''
const name = `Eduba Scriptorium ${pkg.version}${suffix}.dmg`
const finalDirectory = path.resolve(option('--output', path.join(root, `Eduba ${pkg.version}${signingMode === 'adhoc' ? ' Ad-hoc' : ' Release'}`)))
const finalFile = path.join(finalDirectory, name)
const reportFile = path.join(auditDirectory, 'final-verification.json')
console.log(`Signing mode: ${signingMode}. Audit directory: ${auditDirectory}`)
const buildLog = fs.createWriteStream(path.join(auditDirectory, 'build.log'))
async function build(tool, parameters) {
  await new Promise((resolve, reject) => {
    const child = spawn(path.join(root, 'node_modules', '.bin', tool), parameters, { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] })
    for (const pipe of [child.stdout, child.stderr]) pipe.on('data', chunk => { process.stdout.write(chunk); buildLog.write(chunk) })
    child.once('error', reject)
    child.once('exit', code => code === 0 ? resolve() : reject(new Error(`${tool} exited with code ${code}`)))
  })
}

let mountPoint
const extractedDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'eduba-signing-extracted-'))
try {
  // The builder rebuilds native dependencies, creates ASAR, copies resources,
  // applies Info.plist/fuses, signs nested code inside-out, then creates the DMG.
  await build('electron-vite', ['build'])
  await build('electron-builder', ['--config', 'electron-builder.release.cjs', '--mac', 'dmg', '--arm64', '--publish', 'never'])
  const stagedApp = path.join(stage, 'mac-arm64', `${pkg.productName}.app`)
  const dmg = path.join(stage, name)
  const afterSign = JSON.parse(fs.readFileSync(path.join(auditDirectory, 'after-sign.json'), 'utf8'))
  assert.deepEqual(manifest(stagedApp), afterSign.manifest, 'App bundle changed after signing')
  const stagedAudit = auditBundle(stagedApp, signingMode)
  if (signingMode === 'developer-id') {
    // The app is notarized/stapled by electron-builder before afterSign.
    // Then notarize and staple the signed DMG itself; the app is never edited.
    await require('@electron/notarize').notarize({ tool: 'notarytool', appPath: dmg, ...notaryCredentials(env) })
    run('codesign', ['--verify', '--strict', '--verbose=2', dmg])
    run('xcrun', ['stapler', 'validate', dmg])
  }
  const imageVerification = run('hdiutil', ['verify', dmg])
  const attachmentPlist = run('hdiutil', ['attach', '-readonly', '-nobrowse', '-plist', dmg]).stdout
  // Use macOS's plist parser; avoid JavaScript plist/xmldom version coupling.
  const converted = spawnSync('/usr/bin/plutil', ['-convert', 'json', '-o', '-', '-'], { input: attachmentPlist, encoding: 'utf8' })
  if (converted.status !== 0) throw new Error(`Cannot parse DMG mount info: ${converted.stderr}`)
  const attachment = JSON.parse(converted.stdout)
  const mounted = attachment['system-entities'].find(entity => entity['mount-point'])
  if (!mounted) throw new Error('DMG did not mount')
  mountPoint = mounted['mount-point']
  const mountedApp = path.join(mountPoint, `${pkg.productName}.app`)
  const extractedApp = path.join(extractedDirectory, `${pkg.productName}.app`)
  run('ditto', [mountedApp, extractedApp])
  const mountedAudit = auditBundle(mountedApp, signingMode)
  const extractedAudit = auditBundle(extractedApp, signingMode)
  assert.deepEqual(manifest(extractedApp), afterSign.manifest, 'DMG extraction changed the signed bundle')
  if (signingMode === 'developer-id') {
    run('xcrun', ['stapler', 'validate', extractedApp])
    run('spctl', ['--assess', '--type', 'execute', '--verbose=4', extractedApp])
  }
  const gatekeeper = run('spctl', ['--assess', '--type', 'execute', '--verbose=4', extractedApp], false)
  const sha256 = crypto.createHash('sha256').update(fs.readFileSync(dmg)).digest('hex')
  const report = {
    version: pkg.version, signingMode, notarized: signingMode === 'developer-id',
    gatekeeperApproved: gatekeeper.status === 0, gatekeeper,
    imageVerification, stagedAudit, mountedAudit, extractedAudit,
    afterSignBundleUnchanged: true, extractedBundleIdentical: true,
    dmg: finalFile, sha256, bytes: fs.statSync(dmg).size,
    stagedApp, auditDirectory,
  }
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + '\n')
  fs.mkdirSync(finalDirectory, { recursive: true })
  // Publish only the verified image. Preserve an earlier artifact if present.
  if (fs.existsSync(finalFile)) fs.renameSync(finalFile, path.join(auditDirectory, `previous-${name}`))
  fs.copyFileSync(dmg, finalFile)
  fs.writeFileSync(path.join(finalDirectory, `${name}.sha256`), `${sha256}  ${name}\n`)
  console.log(JSON.stringify({ dmg: finalFile, signingMode, notarized: report.notarized, gatekeeperApproved: report.gatekeeperApproved, sha256, report: reportFile }, null, 2))
} finally {
  if (mountPoint) run('hdiutil', ['detach', mountPoint], false)
  fs.rmSync(extractedDirectory, { recursive: true, force: true })
  buildLog.end()
}
