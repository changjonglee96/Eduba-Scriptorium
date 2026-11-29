import type {DocumentLocation} from './types'

export interface GreekLexiconEntry {entryId:string;headword:string;gloss:string;location:DocumentLocation}
export interface GreekLexiconMatch {state:'exact'|'ambiguous'|'unmatched'|'unavailable';method?:'identity'|'lemma'|'normalized'|'alias'|'form';entries:GreekLexiconEntry[]}
export interface GreekLexiconArticle {headword:string;transliteration:string;morphology:string;gloss:string;sections:Array<{lexicon:string;html:string;status:string;headword?:string;transliteration?:string;morphology?:string;gloss?:string}>;references:Array<{citation:string;location:DocumentLocation}>}
export const greekExactKey=(value:string)=>value.normalize('NFC').toLowerCase().replace(/ς/g,'σ').trim()
export const greekRelaxedKey=(value:string)=>greekExactKey(value).normalize('NFD').replace(/\p{M}/gu,'').normalize('NFC')
