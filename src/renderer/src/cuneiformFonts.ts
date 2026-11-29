import {useEffect} from 'react'
import {CUNEIFORM_FONT_FAMILY, type CuneiformFontId} from '../../shared/cuneiformScript'

const loads = new Map<CuneiformFontId, Promise<boolean>>()

function loadFont(id: CuneiformFontId): Promise<boolean> {
  const pending = loads.get(id)
  if (pending) return pending

  const load = registerFont(id)
  loads.set(id, load)
  return load
}

async function registerFont(id: CuneiformFontId): Promise<boolean> {
  const family = CUNEIFORM_FONT_FAMILY[id]
  try {
    const bytes = await window.ancientSources?.readCuneiformFont?.(id)
    if (bytes) {
      document.fonts.add(await new FontFace(family, bytes).load())
      return true
    }
  } catch {
    // Missing or unreadable font files use the system fallback.
  }

  if (id === 'assurbanipal') {
    try {
      const face = new FontFace(family, 'local("Assurbanipal"), local("Assurbanipal Regular")')
      document.fonts.add(await face.load())
      return true
    } catch {
      return false
    }
  }
  return false
}

export function useCuneiformFont(id: CuneiformFontId, visible: boolean): void {
  useEffect(() => {
    if (!visible || typeof FontFace === 'undefined' || !document.fonts) return
    // Load the general face as well so missing glyphs fall back per character.
    if (id !== 'noto') void loadFont('noto')
    void loadFont(id).then(loaded => {
      if (id === 'assurbanipal' && loaded) document.documentElement.dataset.fontAssurbanipal = 'ready'
    })
  }, [id, visible])
}
