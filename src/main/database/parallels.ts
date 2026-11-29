import {openPooledReadonly} from './readonlyPool'
import {findResearchFile} from './researchFile'
import {resolveBiblicalBookCode} from '../../shared/biblicalBooks'
import type {ParallelChapter,ParallelPassage,ParallelReference} from '../../shared/parallels'
import {loadParallelTranslations} from './translationLayer'
import {getBhsWordsCatssMembers} from './lxxCatss'

// Parallels.sqlite: verse links + endpoint_links between any corpora (the former Parallels.runtime.sqlite name is no longer read).
export const PARALLELS_FILE='Parallels.sqlite'
export function parallelsDatabasePath(root:string|null|undefined){
  if(!root)return undefined
  return findResearchFile(root,PARALLELS_FILE,[['Parallels',PARALLELS_FILE]])
}
function reference(corpus:'bhs'|'nt',book:string,chapter:number,verse?:number){
  if(resolveBiblicalBookCode(corpus,book)!==book||!Number.isSafeInteger(chapter)||chapter<1||chapter>150||verse!==undefined&&(!Number.isSafeInteger(verse)||verse<1||verse>200))throw new Error(`Invalid ${corpus.toUpperCase()} reference`)
}
export function loadParallelChapter(file:string|undefined,corpus:'bhs'|'nt',book:string,chapter:number):ParallelChapter{
  reference(corpus,book,chapter)
  if(!file)return {available:false,byVerse:{}}
  const db=openPooledReadonly(file)
  if(JSON.parse(String(db.prepare("SELECT value FROM metadata WHERE key='parallel_policy'").pluck().get()))!=='eduba-parallels-v2')throw new Error('Unsupported Parallels runtime SQLite schema')
  const columns=new Set((db.prepare('PRAGMA table_info(current_verse_links)').all() as {name:string}[]).map(row=>row.name))
  if(!columns.has('source_corpus')||!columns.has('target_corpus')){
    if(corpus==='nt')return {available:true,byVerse:{}}
    const legacy=db.prepare(`SELECT source_verse,target_book book,target_chapter chapter,target_verse verse,display_order displayOrder FROM current_verse_links WHERE source_book=? AND source_chapter=? ORDER BY source_verse,display_order`).all(book,chapter) as (ParallelReference&{source_verse:number})[]
    const legacyByVerse:ParallelChapter['byVerse']={}
    for(const {source_verse,...target} of legacy)(legacyByVerse[String(source_verse)]??=[]).push(target)
    return {available:true,byVerse:legacyByVerse}
  }
  // A curated link is one stored direction (a third of them have no reverse row), but it is one relation: show it on both verses,
  // its own direction first, as the link dialog's duplicate check and deletion already treat it.
  const rows=db.prepare(`SELECT source_verse,corpusId,book,chapter,verse,displayOrder FROM (
      SELECT source_verse,target_corpus corpusId,target_book book,target_chapter chapter,target_verse verse,display_order displayOrder,0 reverse FROM current_verse_links WHERE source_corpus=? AND source_book=? AND source_chapter=?
      UNION ALL SELECT target_verse,source_corpus,source_book,source_chapter,source_verse,display_order,1 FROM current_verse_links WHERE target_corpus=? AND target_book=? AND target_chapter=?)
    ORDER BY source_verse,reverse,displayOrder`).all(corpus,book,chapter,corpus,book,chapter) as (ParallelReference&{source_verse:number})[]
  const byVerse:ParallelChapter['byVerse']={},seen=new Set<string>()
  for(const {source_verse,...target} of rows){
    const key=`${source_verse}\u0000${target.corpusId}\u0000${target.book}\u0000${target.chapter}\u0000${target.verse}`
    if(seen.has(key))continue
    // Display order continues across both directions (1, 2, … per verse).
    const list=(byVerse[String(source_verse)]??=[]);seen.add(key);list.push({...target,displayOrder:list.length+1})
  }
  return {available:true,byVerse}
}
export function loadBhsParallels(file:string|undefined,book:string,chapter:number):ParallelChapter{return loadParallelChapter(file,'bhs',book,chapter)}
export function loadParallelPassage(file:string|undefined,translationPath:string|undefined,book:string,chapter:number,verse:number):ParallelPassage{
  reference('bhs',book,chapter,verse)
  if(!file)throw new Error('BHS SQLite unavailable')
  const db=openPooledReadonly(file)
  const rows=db.prepare('SELECT id,surface,trailer,word_number FROM words WHERE book=? AND chapter=? AND verse=? ORDER BY word_number').all(book,chapter,verse) as {id:number;surface:string;trailer:string;word_number:number}[]
  if(!rows.length)throw new Error('BHS verse not found')
  const translation=loadParallelTranslations(translationPath,'bhs',book,chapter)
  return {text:rows.map(row=>(row.surface??'')+row.trailer).join(''),translations:translation.byVerse.get(String(verse))??{},translationWarning:translation.warning,location:{corpusId:'bhs',book,chapter,verse,contextUnitId:`${book}:${chapter}:${verse}`,tokenId:rows[0].id,tokenPosition:rows[0].word_number}}
}
export async function loadBhsParallelLxxText(bhsFile:string|undefined,lxxFile:string|undefined,book:string,chapter:number,verse:number):Promise<string|undefined>{
  if(!bhsFile||!lxxFile)return undefined
  reference('bhs',book,chapter,verse)
  const db=openPooledReadonly(bhsFile)
  let ids:number[]
  ids=(db.prepare('SELECT id FROM words WHERE book=? AND chapter=? AND verse=? ORDER BY word_number').all(book,chapter,verse) as {id:number}[]).map(row=>row.id)
  if(!ids.length)return undefined
  const members=await getBhsWordsCatssMembers(lxxFile,ids)
  const unique=new Map<string,{order:number;surface:string}>()
  for(const member of members){
    if(member.greek_unit_id==null||!member.unicode_surface)continue
    unique.set(String(member.greek_unit_id),{order:Number(member.source_order),surface:String(member.unicode_surface)})
  }
  return [...unique.values()].sort((a,b)=>a.order-b.order).map(item=>item.surface).join(' ')||undefined
}
