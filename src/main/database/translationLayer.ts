import {openPooledReadonly} from './readonlyPool'
import { existsSync } from 'node:fs'
import { findResearchFile } from './researchFile'
import type { CorpusId,ParallelTranslations } from '../../shared/types'

export interface ParallelTranslationResult {
  byVerse:Map<string,ParallelTranslations>
  queryCount:number
  durationMs:number
  warning?:string
}

export const translationDatabasePath=(researchRoot:string|null|undefined)=>findResearchFile(researchRoot,'KR:EN translations.sqlite',[['BHS','KR:EN translations.sqlite'],['Translation','KR:EN translations.sqlite']])??findResearchFile(researchRoot,'translations.sqlite',[['BHS','translations.sqlite'],['Translation','translations.sqlite']])

/** The KRV source is Obsidian Markdown. Heading markers are layout, not verse text.
 * Keep their words and leave the source database/provenance untouched. */
export const bibleTranslationText=(value:string)=>value.replace(/^[ \t]{0,3}#{1,6}[ \t]+/gm,'').trim()

export function loadParallelTranslations(dbPath:string|undefined,corpusId:CorpusId,book:string,chapter:string|number):ParallelTranslationResult{
  const started=Date.now(),byVerse=new Map<string,ParallelTranslations>()
  if(!dbPath||!existsSync(dbPath)||!['bhs','nt'].includes(corpusId))return {byVerse,queryCount:0,durationMs:Date.now()-started}
  const corpus=corpusId==='bhs'?'BHS':'NT'
  try{
    const db=openPooledReadonly(dbPath)
    const rows=db.prepare(`SELECT va.corpus_verse,va.translation_code,t.text,va.alignment_type,va.target_order
      FROM verse_alignment va
      JOIN translations t ON t.translation_code=va.translation_code AND t.book_key=va.target_book_key AND t.chapter=va.target_chapter AND t.verse=va.target_verse
      WHERE va.corpus=? AND va.corpus_book=? AND va.corpus_chapter=? AND va.translation_code IN ('KRV','WEB')
      ORDER BY va.corpus_verse,va.translation_code,va.target_order`).all(corpus,book,Number(chapter)) as Array<{corpus_verse:number;translation_code:'KRV'|'WEB';text:string;alignment_type:string;target_order:number}>
    for(const row of rows){const key=String(row.corpus_verse),current=byVerse.get(key)??{},existing=current[row.translation_code],translated=bibleTranslationText(row.text);current[row.translation_code]=existing?`${existing} ${translated}`:translated;current.alignment={...(current.alignment??{}),[row.translation_code]:row.alignment_type};byVerse.set(key,current)}
    return {byVerse,queryCount:1,durationMs:Date.now()-started}
  }catch(error){
    console.error('Parallel translation lookup unavailable:',error)
    return {byVerse:new Map(),queryCount:0,durationMs:Date.now()-started,warning:'Translations unavailable: the translation SQLite could not be read or is incompatible. Check or replace translations.sqlite. Original text remains available.'}
  }
}
