import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { expect, it } from 'vitest'
import { availableMacUpdate, claimUpdateNotification } from '../src/main/appUpdates'

const release = {
  tag_name: 'v2.3.10',
  draft: false,
  prerelease: false,
  assets: [{ name: 'Eduba.Scriptorium.2.3.10.Ad-hoc.dmg', state: 'uploaded' }]
}

it('offers a newer stable Mac release using a URL on the configured repository', () => {
  expect(availableMacUpdate('2.3.5', { ...release, html_url: 'https://example.org/' })).toEqual({
    version: '2.3.10',
    url: 'https://github.com/changjonglee96/Eduba-Scriptorium/releases/tag/v2.3.10'
  })
  expect(availableMacUpdate('2.3.10', release)).toBeUndefined()
  expect(availableMacUpdate('3.0.0', release)).toBeUndefined()
})

it('ignores drafts, prereleases, malformed tags and releases without an uploaded DMG', () => {
  for (const excluded of [
    { draft: true }, { prerelease: true }, { tag_name: 'v2.3.10-beta.1' },
    { tag_name: '../2.3.10' }, { assets: [] },
    { assets: [{ name: 'Eduba-Scriptorium-2.3.10-Setup.exe', state: 'uploaded' }] },
    { assets: [{ name: 'Eduba.Scriptorium.2.3.10.Ad-hoc.dmg', state: 'new' }] }
  ]) expect(availableMacUpdate('2.3.5', { ...release, ...excluded })).toBeUndefined()
})

it('claims each version once across concurrent checks and subsequent invocations', async () => {
  const profile = await mkdtemp(path.join(os.tmpdir(), 'eduba-update-test-'))
  try {
    const results = await Promise.all(Array.from({ length: 5 }, () => claimUpdateNotification(profile, '2.3.10')))
    expect(results.filter(Boolean)).toHaveLength(1)
    await expect(claimUpdateNotification(profile, '2.3.10')).resolves.toBe(false)
    await expect(claimUpdateNotification(profile, '2.3.11')).resolves.toBe(true)
  } finally {
    await rm(profile, { recursive: true, force: true })
  }
})
