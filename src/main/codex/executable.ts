import { accessSync, constants, statSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Single place that decides which Codex executable Eduba runs. A bundled native Codex package is intentionally NOT a candidate:
// the app never ships one (see AGENT_HANDOFF "0.6.4 Codex-binary investigation"); an external Codex (ChatGPT app, Homebrew, PATH, CODEX_PATH) is used.
export type CodexExecutableSource = 'CODEX_PATH' | 'selected-cli' | 'chatgpt-app' | 'homebrew-apple-silicon' | 'homebrew-intel' | 'PATH'
export type CodexExecutable =
  | { found: true; path: string; source: CodexExecutableSource; ignoredCodexPath?: string }
  | { found: false; searched: string[]; ignoredCodexPath?: string }

export const CHATGPT_APP_CODEX_RELATIVE = ['Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex', 'Contents/Resources/codex', 'Contents/Resources/codex-cli/bin/codex']
let configuredCodexExecutable:string|undefined
export const setConfiguredCodexExecutable=(file?:string)=>{configuredCodexExecutable=file}
let configuredChatGptApp: string | undefined
export const setConfiguredChatGptApp = (appPath?: string) => { configuredChatGptApp = appPath }
export function chatGptCodexPath(appPath:string,isExecutable=isExecutableFile){
  return CHATGPT_APP_CODEX_RELATIVE.map(relative=>path.join(appPath,relative)).find(isExecutable)
}
export const HOMEBREW_CODEX_CANDIDATES = [
  { path: '/opt/homebrew/bin/codex', source: 'homebrew-apple-silicon' as const },
  { path: '/usr/local/bin/codex', source: 'homebrew-intel' as const }
]

export interface CodexResolverEnvironment {
  env: NodeJS.ProcessEnv
  platform: NodeJS.Platform
  homeDir: string
  isExecutable(file: string): boolean
  chatGptAppPath?: string
  codexExecutablePath?:string
}
export const isExecutableFile = (file: string) => {
  try { if (!statSync(file).isFile()) return false; accessSync(file, constants.X_OK); return true } catch { return false }
}
const defaults = (): CodexResolverEnvironment => ({ env: process.env, platform: process.platform, homeDir: os.homedir(), isExecutable: isExecutableFile,chatGptAppPath:configuredChatGptApp,codexExecutablePath:configuredCodexExecutable })

/** Priority: CODEX_PATH → ChatGPT.app → /opt/homebrew/bin/codex → /usr/local/bin/codex → `codex` on PATH → not found. Only existing executables are ever returned. */
export function resolveCodexExecutable(overrides: Partial<CodexResolverEnvironment> = {}): CodexExecutable {
  const { env, platform, homeDir, isExecutable,chatGptAppPath,codexExecutablePath } = { ...defaults(), ...overrides }
  const searched: string[] = []
  const check = (file: string) => { searched.push(file); return isExecutable(file) }
  let ignoredCodexPath: string | undefined
  const custom = env.CODEX_PATH?.trim()
  if (custom) {
    if (check(custom)) return { found: true, path: custom, source: 'CODEX_PATH' }
    ignoredCodexPath = custom // set but missing / not executable: never returned, discovery continues
  }
  if(codexExecutablePath&&check(codexExecutablePath))return {found:true,path:codexExecutablePath,source:'selected-cli',ignoredCodexPath}
  if (platform === 'darwin') {
    for (const app of [...new Set([chatGptAppPath,'/Applications/ChatGPT.app', path.join(homeDir, 'Applications', 'ChatGPT.app')].filter((p):p is string=>Boolean(p)))])
      for (const relative of CHATGPT_APP_CODEX_RELATIVE) { const file = path.join(app, relative); if (check(file)) return { found: true, path: file, source: 'chatgpt-app', ignoredCodexPath } }
  }
  // Finder/Dock launches get a minimal PATH, so the usual Homebrew locations are checked explicitly (Apple Silicon and Intel).
  for (const candidate of HOMEBREW_CODEX_CANDIDATES) if (check(candidate.path)) return { found: true, path: candidate.path, source: candidate.source, ignoredCodexPath }
  for (const directory of (env.PATH ?? '').split(path.delimiter).filter(Boolean)) {
    const file = path.join(directory, 'codex')
    if (searched.includes(file)) continue
    if (check(file)) return { found: true, path: file, source: 'PATH', ignoredCodexPath }
  }
  return { found: false, searched, ignoredCodexPath }
}

export class CodexNotFoundError extends Error {
  readonly code = 'CODEX_NOT_FOUND'
  constructor() { super('Codex not found. Select your ChatGPT application or Codex CLI executable.'); this.name = 'CodexNotFoundError' }
}
export const isCodexNotFound = (error: unknown) => (error as { code?: unknown } | null)?.code === 'CODEX_NOT_FOUND'
/** The resolved executable path, or `undefined` when no Codex is installed (never a bare `"codex"` string that would fail later with ENOENT). */
export const codexBinaryPath = (overrides?: Partial<CodexResolverEnvironment>): string | undefined => { const result = resolveCodexExecutable(overrides); return result.found ? result.path : undefined }
export const requireCodexBinaryPath = (overrides?: Partial<CodexResolverEnvironment>): string => { const found = codexBinaryPath(overrides); if (!found) throw new CodexNotFoundError(); return found }
