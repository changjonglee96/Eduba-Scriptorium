export const CUNEIFORM_FONT_FILES = {
  assurbanipal: 'Assurbanipal-Neo Assyrian.ttf',
  esagil: 'Esagil-Neo Babylonian.ttf',
  santakku: 'Santakku-Old Babylonian cursive.ttf',
  santakkuM: 'SantakkuM-Old Babylonian momumental.ttf',
  ullikummiA: 'UllikummiA.ttf',
  noto: 'NotoSansCuneiform-Regular.ttf',
} as const

export type CuneiformFontId = keyof typeof CUNEIFORM_FONT_FILES

export const CUNEIFORM_FONT_FAMILY: Record<CuneiformFontId, string> = {
  assurbanipal: 'Eduba Assurbanipal',
  esagil: 'Eduba Esagil',
  santakku: 'Eduba Santakku',
  santakkuM: 'Eduba SantakkuM',
  ullikummiA: 'Eduba Ullikummi A',
  noto: 'Eduba Noto Sans Cuneiform',
}

/** CDLI appends date ranges to period names. Ambiguous labels retain the general font. */
export function cuneiformFontForPeriod(period: unknown, documentId?: string): CuneiformFontId {
  if (documentId === 'P464358') return 'santakkuM'
  const name = String(period ?? '').trim().toLowerCase()
    .replace(/\s*\(\s*(?:ca\.\s*)?\d[\d\s–-]*\s*bce?\s*\)\.?$/, '')
    .replace(/[–-]/g, ' ').replace(/\s+/g, ' ')

  if (name === 'neo assyrian' || name === 'middle assyrian' || name === 'middle babylonian') return 'assurbanipal'
  if (name === 'neo babylonian') return 'esagil'
  if (name === 'old babylonian' || name === 'early old babylonian') return 'santakku'
  if (name === 'hittite' || name === 'middle hittite') return 'ullikummiA'
  return 'noto'
}
