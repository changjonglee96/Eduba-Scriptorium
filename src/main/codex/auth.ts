import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { Codex } from '@openai/codex-sdk'
import { codexModelOptions } from './models'
import { CodexNotFoundError, isCodexNotFound, requireCodexBinaryPath, resolveCodexExecutable } from './executable'
import type { CodexPreferences, CodexStatus, ResearchBackendState } from '../../shared/types'

const execFileAsync = promisify(execFile)
export { codexBinaryPath, requireCodexBinaryPath, resolveCodexExecutable, isCodexNotFound, CodexNotFoundError } from './executable'

export interface BackendHealth { state: ResearchBackendState; sqliteHealthy: boolean; availableCorpusCount: number; detail?: string }

export function parseLoginStatus(exitCode: number, output: string): CodexStatus['authentication'] {
  const detail = output.trim()
  if (exitCode === 0 && /^Logged in using ChatGPT\.?$/im.test(detail)) return { state: 'signed_in', method: 'chatgpt', detail }
  if (exitCode === 0 && /logged in using (?:an )?API key/i.test(detail)) return { state: 'signed_in', method: 'api_key', detail }
  if (exitCode === 0 && /logged in using (?:an )?access token/i.test(detail)) return { state: 'signed_in', method: 'access_token', detail }
  if (exitCode !== 0 && /not logged in|logged out|no (?:valid )?(?:login|credentials)/i.test(detail)) return { state: 'signed_out', detail }
  if (exitCode === 0 && /^Logged in\b/im.test(detail)) return { state: 'signed_in', method: 'unknown', detail }
  return { state: exitCode === 0 ? 'signed_out' : 'error', detail: detail || `codex login status exited with code ${exitCode}` }
}

async function authenticationStatus(): Promise<CodexStatus['authentication']> {
  const executable = resolveCodexExecutable()
  // A missing executable is not an authentication failure: report it separately (the UI shows "Codex not found").
  if (!executable.found) return { state: 'codex_missing', detail: 'Codex executable not found' }
  try {
    const { stdout, stderr } = await execFileAsync(executable.path, ['login', 'status'], { timeout: 10_000 })
    return parseLoginStatus(0, `${stdout}${stderr}`)
  } catch (error: any) {
    if (error?.code === 'ENOENT') return { state: 'codex_missing', detail: 'Codex executable not found' }
    const output = `${error?.stdout ?? ''}${error?.stderr ?? ''}`
    return parseLoginStatus(Number(error?.code) || 1, output || (error instanceof Error ? error.message : 'Codex CLI unavailable'))
  }
}

export async function checkCodexAvailability(workingDirectory: string, preferences:CodexPreferences={}): Promise<CodexStatus['service']> {
  try {
    const codex = new Codex({ codexPathOverride: requireCodexBinaryPath() })
    const thread = codex.startThread({ ...codexModelOptions(preferences), sandboxMode: 'read-only', workingDirectory, skipGitRepoCheck: true, networkAccessEnabled: false, webSearchMode: 'disabled', approvalPolicy: 'never' })
    const response = await thread.run('Service availability check. Reply with exactly OK.')
    if (!/^OK\.?$/i.test(response.finalResponse.trim())) return { state: 'error', detail: 'Codex responded, but the availability response was unexpected.', checkedAt: new Date().toISOString() }
    return { state: 'reachable', detail: 'A minimal Codex SDK request completed.', checkedAt: new Date().toISOString() }
  } catch (error) {
    if (isCodexNotFound(error)) return { state: 'unavailable', detail: 'Codex not found', checkedAt: new Date().toISOString() }
    const detail = error instanceof Error ? error.message : 'Codex service check failed'
    return { state: /401|unauthorized|authentication|not logged in/i.test(detail) ? 'unavailable' : 'error', detail, checkedAt: new Date().toISOString() }
  }
}

export async function getCodexStatus(options: { checkService?: boolean; workingDirectory: string; backend: BackendHealth; preferences?:CodexPreferences }): Promise<CodexStatus> {
  const authentication = await authenticationStatus()
  const executable = resolveCodexExecutable()
  const service = authentication.state !== 'signed_in'
    ? { state: 'unavailable' as const, detail: authentication.state === 'codex_missing' ? 'Codex not found' : authentication.state === 'signed_out' ? 'Sign in is required.' : authentication.detail }
    : options.checkService ? await checkCodexAvailability(options.workingDirectory,options.preferences) : { state: 'checking' as const, detail: 'Service check has not run yet.' }
  const backend = options.backend.state === 'ready' && authentication.state === 'signed_in' && (service.state === 'error' || service.state === 'unavailable') ? { ...options.backend, state: 'codex_error' as const, detail: service.detail } : options.backend
  return { authentication, service, backend, ready: authentication.state === 'signed_in' && service.state === 'reachable' && backend.state === 'ready', sdkAvailable: true, executable: executable.found ? { found: true, path: executable.path, source: executable.source } : { found: false } }
}

function waitForLogin(): Promise<void> {
  return new Promise((resolve, reject) => {
    let binary: string
    try { binary = requireCodexBinaryPath() } catch (error) { reject(error); return }
    const child = spawn(binary, ['login'], { stdio: 'ignore' })
    const timer = setTimeout(() => { child.kill('SIGTERM'); reject(new Error('Codex login timed out before the browser flow completed.')) }, 10 * 60_000)
    child.once('error', error => { clearTimeout(timer); reject((error as NodeJS.ErrnoException).code === 'ENOENT' ? new CodexNotFoundError() : error) })
    child.once('exit', code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(`Codex login exited with code ${code ?? 'unknown'}`)) })
  })
}

export async function signInCodex(options: { workingDirectory: string; backend: BackendHealth; preferences?:CodexPreferences }): Promise<CodexStatus> {
  try { await waitForLogin() }
  catch (error) {
    const status = await getCodexStatus({ ...options, checkService: false })
    return status.authentication.state === 'signed_in' || status.authentication.state === 'codex_missing' ? status : { ...status, authentication: { state: 'error', detail: error instanceof Error ? error.message : 'Codex login failed' } }
  }
  return getCodexStatus({ ...options, checkService: true })
}

export async function signOutCodex(options: { workingDirectory: string; backend: BackendHealth; preferences?:CodexPreferences }): Promise<CodexStatus> {
  try { await execFileAsync(requireCodexBinaryPath(), ['logout'], { timeout: 15_000 }) } catch { /* status below is authoritative */ }
  return getCodexStatus({ ...options, checkService: false })
}
