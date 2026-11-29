import {openPooledReadonly} from './readonlyPool'
import Database from 'better-sqlite3'
import {findResearchFile} from './researchFile'
import type {ParallelChapter,ParallelPassage,ParallelReference} from '../../shared/parallels'
import {loadParallelTranslations} from './translationLayer'
import {loadParallelPassage} from './parallels'

export const crossDatabasePath=(root:string|null|undefined)=>findResearchFile(root,'CrossReferences.runtime.sqlite',[['BHS','Cross sqlite','CrossReferences.runtime.sqlite']])

function metadata(db:Database.Database,key:string):unknown{
  const value=db.prepare('SELECT value FROM metadata WHERE key=?').pluck().get(key)
  if(typeof value!=='string')return undefined
  try{return JSON.parse(value)}catch{return value}
}
export function crossCompatibility(crossFile:string|undefined,parallelFile:string|undefined){
  if(!crossFile)return {available:false,compatible:false,view:'active_cross_references' as const}
  const cross=openPooledReadonly(crossFile)
  const sourceHash=metadata(cross,'parallels_sha256')
  if(typeof sourceHash!=='string'||!parallelFile)return {available:true,compatible:false,view:'active_cross_references' as const}
  try{
    const parallel=openPooledReadonly(parallelFile)
    const compatible=sourceHash===metadata(parallel,'source_snapshot_hash')
    return {available:true,compatible,view:'active_cross_references' as const}
  }catch{return {available:true,compatible:false,view:'active_cross_references' as const}}
}
export function loadCrossChapter(crossFile:string|undefined,parallelFile:string|undefined,corpus:'bhs'|'nt',book:string,chapter:number):ParallelChapter{
  if(!crossFile)return {available:false,byVerse:{}}
  if(!Number.isSafeInteger(chapter)||chapter<1||chapter>150)throw new Error('Invalid chapter')
  const contract=crossCompatibility(crossFile,parallelFile),db=openPooledReadonly(crossFile)
  const rows=db.prepare(`SELECT source_verse,target_corpus corpusId,target_book book,target_chapter chapter,target_verse verse,
    ROW_NUMBER() OVER(PARTITION BY source_verse ORDER BY derived_score DESC,target_corpus,target_book,target_chapter,target_verse) displayOrder
    FROM ${contract.view} WHERE source_corpus=? AND source_book=? AND source_chapter=?
    ORDER BY source_verse,displayOrder`).all(corpus,book,chapter) as (ParallelReference&{source_verse:number})[]
  const byVerse:ParallelChapter['byVerse']={}
  for(const {source_verse,...target} of rows)(byVerse[String(source_verse)]??=[]).push(target)
  return {available:true,byVerse}
}
export function loadCrossPassage(bhsFile:string|undefined,ntFile:string|undefined,translationFile:string|undefined,corpus:'bhs'|'nt',book:string,chapter:number,verse:number):ParallelPassage{
  if(corpus==='bhs')return loadParallelPassage(bhsFile,translationFile,book,chapter,verse)
  if(!ntFile)throw new Error('Greek NT SQLite unavailable')
  const db=openPooledReadonly(ntFile)
  const rows=db.prepare('SELECT id,verse_id,surface,before_text,after_text,word_position FROM words WHERE book=? AND chapter=? AND verse=? ORDER BY word_position').all(book,chapter,verse) as {id:number;verse_id:number;surface:string;before_text:string;after_text:string;word_position:number}[]
  if(!rows.length)throw new Error('Greek NT verse not found')
  const translation=loadParallelTranslations(translationFile,'nt',book,chapter)
  return {text:rows.map(row=>`${row.before_text??''}${row.surface??''}${row.after_text??''}`).join(' ').replace(/\s+/g,' ').trim(),translations:translation.byVerse.get(String(verse))??{},translationWarning:translation.warning,location:{corpusId:'nt',book,chapter,verse,contextUnitId:rows[0].verse_id,tokenId:rows[0].id,tokenPosition:rows[0].word_position}}
}
