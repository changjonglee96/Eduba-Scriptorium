export interface CatssNote {
  raw: string
  symbol: string
  description: string
  side: 'greek' | 'hebrew' | 'both' | 'unknown'
  undocumented: boolean
  uncertain: boolean
  reference?: string
  referenceKind?: 'lxx-verse-label'
}

// Tov–Polak 2008, §2: CATSS book codes used in cross-references (<de24.7>, <cc9.14,k10.15>) and parallel labels ([e6.6] in 1 Esdras)
const BOOK_CODES: Record<string, string> = {ge:'Gen',ex:'Exod',le:'Lev',nu:'Num',de:'Deut',dt:'Deut',js:'Josh',ja:'Josh (A)',jj:'Judg',j:'Judg (A)',s:'1 Sam',ss:'2 Sam',k:'1 Kgs',kk:'2 Kgs',is:'Isa',je:'Jer',ez:'Ezek',ho:'Hos',jl:'Joel',am:'Amos',ob:'Obad',jo:'Jonah',mi:'Mic',na:'Nah',ha:'Hab',ze:'Zeph',hg:'Hag',za:'Zech',ma:'Mal',p:'Ps',ps:'Ps',jb:'Job',pr:'Prov',ru:'Ruth',ca:'Song',qo:'Eccl',la:'Lam',es:'Esth',d:'Dan',e:'Ezra',ne:'Neh',c:'1 Chr',cc:'2 Chr',cf:'',ee:'1 Esd','1k':'1 Kgs','2k':'2 Kgs','1s':'1 Sam','2s':'2 Sam','1c':'1 Chr','2c':'2 Chr',si:'Sir',ba:'Bar',dd:'Dan (Th)'}
/** "de24.7", "cc9.14,k10.15", "Dt 1.8", "12.16^" → "Deut 24:7", "2 Chr 9:14, 1 Kgs 10:15", … (undefined when not a reference) */
function readableReferences(text: string): string | undefined {
  let book = '', compare = ''  // <cf1.11,18>: "cf." (compare) within the same book, not a book code
  const parts = text.replace(/([\d^])\s+(?=\^?\d)/g, '$1,').split(',').map(part => part.trim()).filter(Boolean)
  if (!parts.length) return undefined
  const out: string[] = []
  for (const part of parts) {
    const match = part.match(/^(\^)?([12]?[A-Za-z]{1,2})?[ .]?(\d+)(?:[.: ](\d+[a-z]?(?:-\d*[a-z]?)?))?(\^)?$/)
    if (!match) return undefined
    const code = match[2]?.toLowerCase()
    if (code) { if (BOOK_CODES[code] === undefined) return undefined; if (code === 'cf') compare = 'cf. '; else book = BOOK_CODES[code] + ' ' }
    out.push(`${book}${match[4] ? `${match[3]}:${match[4]}` : match[3]}${match[1] || match[5] ? ' (word order)' : ''}`)
  }
  return compare + out.join(', ')
}

/** Tov 1991 and Tov–Polak 2008 (MT-LXX Parallel manual), with distributed-file sigla documented by Kingham. Column b is excluded. */
export function parseCatssNote(raw: string, side: CatssNote['side'] = 'unknown'): CatssNote {
  const uncertain = raw.includes('?'), clean = raw.replace(/\?/g, '')
  let symbol = raw, description = 'Not Explained', reference: string | undefined
  const definitions: Record<string, string> = {
    d: 'Doublet', t: 'Transliterated Hebrew word', '!': 'Hebrew infinitive absolute (translation technique)',
    p: 'Greek preverb representing a Hebrew preposition', s: 'Hebrew comparative or superlative reflected in Greek',
    x: 'Apparent minus or plus from lack of equivalence over a long stretch',
    v: 'Main LXX text reflects a secondary reading; original reading reflected in a variant',
    g: 'Difference between Rahlfs and Göttingen editions', z: 'Reference to the Göttingen text', '*': 'LXX agrees with ketib', '**': 'LXX agrees with qere',
    '+': 'Greek word added for stylistic reasons', '+h': 'Stylistic addition of εἰμί', gl: 'Divergence explained by the Greek lexicon',
    og: 'Long stretch of Greek not reflecting a Hebrew or Aramaic source', c: 'Suggested conjectural emendation within the LXX',
  }
  // Sirach: agreement of a Hebrew manuscript with the LXX word (Tov–Polak 2008, §11)
  const SIRACH_MS: Record<string, string> = {'1':'Geniza ms B','2':'Geniza ms B (margin)','3':'Geniza ms A','4':'Geniza ms C','5':'Geniza ms D','6':'Geniza ms E','7':'Masada scroll','8':'Masada scroll (corrector)','9':'11QPsa / 2Q18','0':'Geniza ms F'}
  const crossReference = /^<[^<>]+>$/.test(clean) && !/^<\d+q/.test(clean) && !/^<\d+\.\d+>$/.test(clean) ? readableReferences(clean.slice(1, -1)) : undefined
  const bookLabel = /^\[\[?[12]?[A-Za-z]{1,2}[ .]?\d[^\]]*\]\]?$/.test(clean) ? readableReferences(clean.replace(/^\[\[?|\]\]?$/g, '')) : undefined
  const numbered = clean.match(/^\[(\[)?(\d+[a-z]?)\]\]?$/)
  // User-confirmed CATSS witness siglum; agreement, not a claim of dependence.
  // CATSS uses bracketed LXX locations in several forms, including subverse
  // letters and comma-separated alternatives (e.g. [2.35c,5.14a]). They are
  // verse-location labels, not ordinary sigla; treating them as unknown notes
  // made the same long label appear over many aligned Greek words.
  const lxxVerseLabel = clean.match(/^\[((?:\d+\.\d+[a-z]?(?:-\d*[a-z])?)(?:,\s*(?:\d+\.\d+|\d+)[a-z]?)*)\]$/)
  const lxxVerseReferences = lxxVerseLabel ? (() => {
    let chapter: string | undefined
    return lxxVerseLabel[1].split(',').map(part => {
      const value = part.trim(), explicit = value.match(/^(\d+)\.(\d+[a-z]?(?:-\d*[a-z])?)$/)
      if (explicit) chapter = explicit[1]
      return explicit ? `${explicit[1]}.${explicit[2]}` : chapter ? `${chapter}.${value}` : value
    })
  })() : undefined
  if (lxxVerseLabel) {
    symbol = lxxVerseReferences!.join(', ')
    reference = lxxVerseReferences!.join(',')
    const displayReferences = lxxVerseReferences!.map(value => value.replace('.', ':'))
    description = `${lxxVerseReferences!.length===1?'LXX verse':'LXX verses'} ${displayReferences.join(', ')}`
  }
  else if (/^<sp>$/i.test(clean)) {symbol = 'sp'; description = 'LXX agrees with the Samaritan Pentateuch'}
  else if (clean === '<sp~>') {symbol = 'sp'; description = 'LXX partly agrees with the Samaritan Pentateuch'}
  else if (clean === '<sp^>') {symbol = 'sp'; description = 'LXX agrees with the Samaritan Pentateuch in word order'}
  else if (clean === '<sp->') {symbol = 'sp'; description = 'Word not present in the Samaritan Pentateuch'}
  else if (clean === '<sb>') {symbol = 'sb'; description = 'LXX agrees with the Samaritan pronunciation tradition'}
  else if (/^<\d+q[a-z]*>$/.test(clean)) {const [, cave, scroll] = clean.match(/^<(\d+)q([a-z]*)>$/)!; symbol = 'q'; description = `LXX agrees with Qumran cave ${cave} scroll ${scroll}`}
  else if (/^<\*?q[^>]*>$/.test(clean)) {const body = clean.slice(1, -1), partial = body.startsWith('*'), order = body.endsWith('^'), tag = body.replace(/^\*/, '').replace(/\^$/, '').slice(1)
    symbol = 'q'
    if (tag === '=') description = 'MT agrees with the Qumran text'
    else if (tag === '-') description = 'Word not present in the Qumran text'
    else {const scroll = tag === 'm' ? 'Qumran mezuzot' : tag === 'p' ? 'Qumran phylacteries' : tag === '11t' ? 'Temple Scroll (11Q)' : tag === '11pl' ? '11QpaleoLev' : /^\d/.test(tag) ? `Qumran cave ${tag.match(/^\d+/)![0]} scroll ${tag.replace(/^\d+/, '')}` : 'Qumran'
      description = `LXX ${partial ? 'partly agrees' : 'agrees'} with ${scroll}${order ? ' in word order' : ''}`}}
  else if (/^\{\d+\}$/.test(clean)) {const mss = [...clean.slice(1, -1)].map(digit => SIRACH_MS[digit]); symbol = clean.slice(1, -1); description = `Hebrew ${mss.join(', ')} ${mss.length > 1 ? 'agree' : 'agrees'} with the LXX`}
  else if (numbered) { symbol = ''; reference = `${numbered[1] ? 'MT' : 'LXX'}:${numbered[2]}`; description = `${numbered[1] ? 'MT' : 'LXX'} verse ${numbered[2]}` }
  else if (/^<\d+\.\d+>$/.test(clean)) { symbol = '↗'; reference = clean.slice(1, -1).replace('.', ':'); description = `See ${reference}` }
  // cross-references to other places or books (<de24.7>, <1.13,15>, <^12.16>) and parallel labels ([e6.6], [cc.35.27] in 1 Esdras)
  else if (crossReference) { symbol = '↗'; description = crossReference.startsWith('cf. ') ? crossReference : `See ${crossReference}` }
  // [[nu33.18]] (Hebrew column) is an MT reference; [e6.6] (1 Esdras) names the parallel passage
  else if (bookLabel) { symbol = ''; description = `${clean.startsWith('[[') ? 'MT' : 'Parallel'}: ${bookLabel}` }
  else if (clean === '[..]') {symbol = ''; description = 'Lacuna in the Hebrew manuscript'}
  // Sirach Hebrew manuscripts (Tov–Polak 2008, §11): [ ] reconstructed letters, <…> manuscript readings in pointed brackets
  else if (/^\[\[?[^\da-z\]][^\]]*\]\]?$/.test(clean) && !/\d/.test(clean)) { symbol = ''; description = 'Reconstructed Hebrew letters' }
  else if (/^<[^\da-z>][^>]*>$/.test(clean) && !/\d/.test(clean)) { symbol = ''; description = 'Hebrew manuscript reading (pointed brackets)' }
  else if (['*', '**', '*z'].includes(clean)) description = ({'*':'Ketib','**':'Qere','*z':'Qere without ketib or ketib without qere'} as Record<string,string>)[clean]
  // Tov–Polak 2008, §14 (1,347 times, Job)
  else if (clean === '{---%}') {symbol = '%'; description = 'Not in the Old Greek; supplied in Job by Theodotion under asterisk'}
  else if (clean === '{...%}' || clean === '{#}') {symbol = '…'; description = 'Asterized passage in Job'}
  else if (/^\{\.\.[\^~]/.test(clean)) {symbol = '^'; description = 'Stylistic or grammatical transposition'}
  else if (/^\{\.\.p/.test(clean)) {symbol = 'p'; description = 'Preposition added according to Greek usage or translation habits'}
  else if (/^\{\.\.d/.test(clean)) {symbol = 'd'; description = 'Double-duty rendering referring to more than one Hebrew word'}
  else if (/^\{\.\.r/.test(clean)) {symbol = 'r'; description = 'Hebrew elements repeated in translation'}
  else if (/^\{\.\.\./.test(clean) && clean !== '{---%}') {symbol = '…'; description = 'Equivalent reflected elsewhere in the text'}
  // {..H( A(MARTI/A}: CATSS writes the "elsewhere" equivalent with two dots before Greek/Hebrew text too
  else if (/^\{\.\.[^a-z.]/.test(clean)) {symbol = '…'; description = 'Equivalent reflected elsewhere in the text'}
  // {cA(GI/WN}: conjectural emendation followed by the suggested Greek word
  else if (/^\{c[A-Z(]/.test(clean)) {symbol = 'c'; description = definitions.c}
  else if (/^\{.*\}$/.test(clean)) {const family = clean.slice(1, -1); if (definitions[family]) {symbol = family; description = definitions[family]}}
  else if (raw === '?') description = 'Questionable notation or equivalent'
  const undocumented = description === 'Not Explained'
  // An unexplained siglum is never drawn as a long raw string over the Greek: one dot marks it, the popup keeps the raw text.
  if (undocumented && symbol.length > 3) symbol = '•'
  return {raw, symbol, description: description + (uncertain ? ' (uncertain)' : ''), side, undocumented, uncertain, reference, ...(lxxVerseLabel?{referenceKind:'lxx-verse-label' as const}:{})}
}

/**
 * Collapse CATSS verse-location labels to one marker at the first Greek unit
 * in each BHS verse. A CATSS location can be repeated across several aligned
 * words and can also span adjacent MT verses; suppress references already
 * shown earlier in this loaded BHS chapter.
 */
export function keepFirstCatssLxxVerseLabels<
  TUnit extends {catssLxxTokens?:TToken[]},
  TToken extends {surface:string;placeholder?:boolean;notes?:CatssNote[]}
>(units:TUnit[]):TUnit[]{
  const seenReferences=new Set<string>(),seenNumbers=new Set<string>()
  return units.map(unit=>{
    const tokens=unit.catssLxxTokens
    if(!tokens?.length)return unit
    const allLabelNotes=tokens.flatMap(token=>token.notes?.filter(note=>note.referenceKind==='lxx-verse-label')??[])
    if(!allLabelNotes.length)return unit
    const references:string[]=[],seenInVerse=new Set<string>()
    for(const note of allLabelNotes)for(const reference of (note.reference??'').split(',').filter(Boolean)){
      if(!seenInVerse.has(reference)){seenInVerse.add(reference);if(!seenReferences.has(reference))references.push(reference)}
    }
    for(const note of allLabelNotes)for(const reference of (note.reference??'').split(',').filter(Boolean))seenReferences.add(reference)
    const cleaned=tokens.map(token=>{
      const notes=token.notes?.filter(note=>note.referenceKind!=='lxx-verse-label')
      return !notes?.length&&token.notes?.length?{...token,notes:undefined}:notes?.length?{...token,notes}:token
    })
    if(references.length){
      const firstGreek=cleaned.findIndex(token=>!token.placeholder&&token.surface!=='—')
      const anchor=firstGreek<0?0:firstGreek
      const aggregate=parseCatssNote(`[${references.join(',')}]`,'greek')
      const token=cleaned[anchor]
      cleaned[anchor]={...token,notes:[aggregate,...(token.notes??[])]}
    }
    return {...unit,catssLxxTokens:cleaned}
  }).map(unit=>{
    // Plain verse numbers ([25] LXX, [[25]] MT) repeat over every aligned word of a CATSS line: keep the first in the chapter.
    const tokens=unit.catssLxxTokens
    if(!tokens?.some(token=>token.notes?.some(note=>/^(LXX|MT):\d+[a-z]?$/.test(note.reference??'')||note.raw.startsWith('<'))))return unit
    const seenInUnit=new Set<string>()
    return {...unit,catssLxxTokens:tokens.map(token=>{
      if(!token.notes?.length)return token
      // cross-references (<1.15>, <sp>) also repeat on each word of a CATSS line: keep the first in the verse
      const notes=token.notes.filter(note=>{if(note.raw.startsWith('<')){if(seenInUnit.has(note.raw))return false;seenInUnit.add(note.raw);return true}const key=note.reference??'';if(!/^(LXX|MT):\d+[a-z]?$/.test(key))return true;if(seenNumbers.has(key))return false;seenNumbers.add(key);return true})
      return notes.length===token.notes.length?token:{...token,notes:notes.length?notes:undefined}
    })}
  })
}
