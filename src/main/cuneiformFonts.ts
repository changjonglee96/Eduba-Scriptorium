import {open, realpath} from 'node:fs/promises'
import {isAbsolute, join, relative, sep} from 'node:path'
import {CUNEIFORM_FONT_FILES, type CuneiformFontId} from '../shared/cuneiformScript'

const FONT_DIRECTORY = 'Akkadian fonts'
const MAX_FONT_BYTES = 8 * 1024 * 1024

export async function readCuneiformFont(researchRoot: string | null | undefined, id: unknown): Promise<ArrayBuffer | null> {
  if (!researchRoot || typeof id !== 'string' || !Object.hasOwn(CUNEIFORM_FONT_FILES, id)) return null
  const fontId = id as CuneiformFontId

  try {
    const root = await realpath(researchRoot)
    const file = await realpath(join(root, FONT_DIRECTORY, CUNEIFORM_FONT_FILES[fontId])).catch(error => {
      if (fontId === 'ullikummiA') return realpath(join(root, FONT_DIRECTORY, 'Ullikummi-hittite', CUNEIFORM_FONT_FILES.ullikummiA))
      if (fontId === 'assurbanipal' || fontId === 'noto') {
        const legacyName = fontId === 'assurbanipal' ? 'Assurbanipal.ttf' : CUNEIFORM_FONT_FILES.noto
        return realpath(join(root, 'Akkadian fonts - Please install', legacyName))
      }
      throw error
    })
    const fromRoot = relative(root, file)
    if (isAbsolute(fromRoot) || fromRoot === '..' || fromRoot.startsWith('..' + sep)) return null

    const font = await open(file, 'r')
    try {
      const stat = await font.stat()
      const {size} = stat
      if (!stat.isFile() || size < 12 || size > MAX_FONT_BYTES) return null
      const bytes = new Uint8Array(size)
      const {bytesRead} = await font.read(bytes, 0, size, 0)
      return bytesRead === size ? bytes.buffer : null
    } finally {
      await font.close()
    }
  } catch {
    return null
  }
}
