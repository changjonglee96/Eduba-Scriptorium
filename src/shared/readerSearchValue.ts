import type { CorpusId } from './types'

/** Manuscript markup belongs to display, not an indexed lexical form. */
export function readerFormSearchValue(corpus:CorpusId,surface:string,normalized?:string):string{
  if(corpus!=='dss'&&corpus!=='dss_extrabiblical')return surface
  // Standalone/search-result DSS tokens already carry words.surface_normalized.
  if(normalized!==undefined)return normalized.trim()
  // Embedded witnesses retain manuscript text but may not have the search field.
  // Keep all surviving/restored Hebrew letters, without inventing missing ones.
  return surface.normalize('NFKD').replace(/[^\u05d0-\u05ea]/gu,'')
}

/** Source lexical annotations are retained in storage, but are not query letters. */
export function readerLemmaSearchValue(corpus:CorpusId,lemma:string):string{
  if(corpus==='dss'||corpus==='dss_extrabiblical')return [...new Set(lemma.split(',').map(part=>part.normalize('NFKD').replace(/\p{M}/gu,'').normalize('NFC').trim().replace(/_\d+$/u,'').replace(/[\[\]#?]/gu,'')).filter(Boolean))].join(',')
  // ETCBC [ marks a verbal lexeme, / a nominal one; neither is part of the headword.
  if(corpus==='sp')return lemma.replace(/[\[/]+$/u,'')
  return lemma
}
