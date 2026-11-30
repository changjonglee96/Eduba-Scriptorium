import { mkdir, open } from 'node:fs/promises'
import path from 'node:path'

const releaseRoot = 'https://github.com/changjonglee96/Eduba-Scriptorium/releases'
const latestRelease = 'https://api.github.com/repos/changjonglee96/Eduba-Scriptorium/releases/latest'
const stableVersion = /^(0|[1-9]\d{0,14})\.(0|[1-9]\d{0,14})\.(0|[1-9]\d{0,14})$/

export function availableMacUpdate(current: string, release: unknown) {
  if (!release || typeof release !== 'object' || !stableVersion.test(current)) return undefined
  const { tag_name: tag, draft, prerelease, assets } = release as Record<string, unknown>
  if (typeof tag !== 'string' || draft !== false || prerelease !== false || !Array.isArray(assets)) return undefined
  const version = tag.replace(/^v/, '')
  if (!stableVersion.test(version)) return undefined
  const currentParts = current.split('.').map(Number)
  const versionParts = version.split('.').map(Number)
  const changedPart = versionParts.findIndex((part, index) => part !== currentParts[index])
  if (changedPart < 0 || versionParts[changedPart] < currentParts[changedPart]) return undefined
  if (!assets.some(asset => asset?.state === 'uploaded' && typeof asset.name === 'string' && /^eduba[ .-]scriptorium[ .-].+\.dmg$/i.test(asset.name))) return undefined
  return { version, url: `${releaseRoot}/tag/${tag}` }
}

export async function fetchMacUpdate(current: string) {
  const response = await fetch(latestRelease, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Eduba-Scriptorium' },
    signal: AbortSignal.timeout(6000)
  })
  if (!response.ok) throw new Error(`GitHub release check returned ${response.status}`)
  return availableMacUpdate(current, await response.json())
}

/** Claim a version atomically so concurrent checks and restarts never repeat the startup notification. */
export async function claimUpdateNotification(profile: string, version: string) {
  if (!stableVersion.test(version)) throw new Error('Invalid update version')
  const folder = path.join(profile, 'update-notifications')
  await mkdir(folder, { recursive: true })
  try {
    const marker = await open(path.join(folder, version), 'wx')
    await marker.close()
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false
    throw error
  }
}

export function macUpdateDialogOptions(version: string, language: 'ko' | 'en'): Electron.MessageBoxOptions {
  const ko = language === 'ko'
  return {
    type: 'info',
    message: ko ? `${version} 업데이트가 있습니다.` : `Version ${version} is available.`,
    detail: ko ? 'GitHub 릴리스에서 새 설치 파일을 받을 수 있습니다.' : 'Download the installer from GitHub Releases.',
    buttons: ko ? ['다운로드', '취소'] : ['Download', 'Cancel'],
    defaultId: 0,
    cancelId: 1
  }
}
