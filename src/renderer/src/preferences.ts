// Optional UI preferences must not block opening a Reader or returning search results.
export function readPreference(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writePreference(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // React state still holds the choice for this session.
  }
}

export function readStringList(key: string): string[] | undefined {
  const raw = readPreference(key)
  if (!raw) return undefined
  try {
    const value: unknown = JSON.parse(raw)
    if (Array.isArray(value)) return value.filter(item => typeof item === 'string')
  } catch {
    return undefined
  }
}
