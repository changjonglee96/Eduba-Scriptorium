import type {ParallelChapter,ParallelPassage} from '../../../shared/parallels'
import type {MishnahBhsPassage} from '../../../shared/mishnahBhs'
import type {DocumentLocation,DocumentReaderData} from '../../../shared/types'

// Renderer-side chapter cache for the unified Parallels relation rail.
// Keyed by relation kind + corpus + book + chapter (never by pane): the payload is immutable and pane-independent, so Split panes share it
// while their toggle state stays per-pane. Only successful `available` results are cached, in a bounded LRU; in-flight requests are shared.
export type RelationKind='parallel'
const LIMIT=48
type Entry={value?:ParallelChapter;promise?:Promise<ParallelChapter>}
const cache=new Map<string,Entry>()
export type RelationPassage=ParallelPassage|MishnahBhsPassage
export type RelationPassageTarget={corpus:'bhs'|'nt';book:string;chapter:number;verse:number}|{corpus:'mishnah';segmentId:number}
const passageCache=new Map<string,{value?:RelationPassage;promise?:Promise<RelationPassage>}>()
const documentPassages=new Map<string,Promise<DocumentReaderData>>()
/** A native parallel only needs one source unit. Shared by hover, the rail popup
 * and the comparison dialog; Reader navigation keeps its full-document path. */
export function loadRelationDocument(location:DocumentLocation):Promise<DocumentReaderData>{
  const {tokenId,tokenPosition,readerOffset,...identity}=location,key=JSON.stringify(identity)
  const hit=documentPassages.get(key)
  if(hit){documentPassages.delete(key);documentPassages.set(key,hit);return hit}
  const request=window.ancientSources.openDocument({corpusId:location.corpusId,location,passageOnly:true})
  documentPassages.set(key,request)
  request.catch(()=>{if(documentPassages.get(key)===request)documentPassages.delete(key)})
  while(documentPassages.size>LIMIT)documentPassages.delete(documentPassages.keys().next().value!)
  return request
}
const passageKey=(target:RelationPassageTarget)=>target.corpus==='mishnah'?`mishnah:${target.segmentId}`:`${target.corpus}:${target.book}:${target.chapter}:${target.verse}`
export function peekRelationPassage(target:RelationPassageTarget):RelationPassage|undefined{
  const key=passageKey(target),entry=passageCache.get(key)
  if(!entry?.value)return undefined
  passageCache.delete(key);passageCache.set(key,entry)
  return entry.value
}
/** Full target text is pane-independent; share successful loads and in-flight requests. */
export function loadRelationPassage(target:RelationPassageTarget):Promise<RelationPassage>{
  const key=passageKey(target),existing=passageCache.get(key)
  const value=peekRelationPassage(target)
  if(value)return Promise.resolve(value)
  if(existing?.promise)return existing.promise
  const entry:{value?:RelationPassage;promise?:Promise<RelationPassage>}={}
  const api=window.ancientSources
  const request=Promise.resolve().then<RelationPassage>(()=>target.corpus==='mishnah'?api.getMishnahBhsPassage(target.segmentId):target.corpus==='nt'?api.getCrossPassage('nt',target.book,target.chapter,target.verse):api.getParallelPassage(target.book,target.chapter,target.verse))
  entry.promise=request.then(result=>{
    if(passageCache.get(key)===entry){
      if(result.text?.trim()){entry.value=result;entry.promise=undefined;passageCache.delete(key);passageCache.set(key,entry)}
      else passageCache.delete(key)
    }
    return result
  },error=>{if(passageCache.get(key)===entry)passageCache.delete(key);throw error})
  passageCache.set(key,entry)
  while(passageCache.size>LIMIT)passageCache.delete(passageCache.keys().next().value!)
  return entry.promise
}
let generation=0
const listeners=new Set<()=>void>()
export const relationCacheGeneration=()=>generation
export function subscribeRelationCache(listener:()=>void){listeners.add(listener);return()=>{listeners.delete(listener)}}
const key=(kind:RelationKind,corpus:'bhs'|'nt',book:string,chapter:number)=>`${kind}\u0000${corpus}\u0000${book}\u0000${chapter}`

export const EMPTY_RELATION_CHAPTER:ParallelChapter=Object.freeze({available:false,byVerse:Object.freeze({}) as Record<string,never>})
function touch(k:string,entry:Entry){cache.delete(k);cache.set(k,entry);while(cache.size>LIMIT)cache.delete(cache.keys().next().value as string)}
/** Synchronous read of a loaded chapter (refreshes its LRU position). */
export function peekRelationChapter(kind:RelationKind,corpus:'bhs'|'nt',book:string,chapter:number):ParallelChapter|undefined{
  const k=key(kind,corpus,book,chapter),entry=cache.get(k)
  if(!entry?.value)return undefined
  touch(k,entry);return entry.value
}
export function loadRelationChapter(kind:RelationKind,corpus:'bhs'|'nt',book:string,chapter:number):Promise<ParallelChapter>{
  const k=key(kind,corpus,book,chapter),existing=cache.get(k)
  if(existing?.value)return Promise.resolve(existing.value)
  if(existing?.promise)return existing.promise
  const api=window.ancientSources
  const request=api?.getParallelChapter?.(corpus,book,chapter)??(corpus==='bhs'?api?.getBhsParallels?.(book,chapter):undefined)
  if(!request)return Promise.resolve(EMPTY_RELATION_CHAPTER)
  const entry:Entry={}
  const promise=request.then(result=>{
    if(cache.get(k)===entry){if(result.available&&!result.error){entry.value=result;entry.promise=undefined;touch(k,entry)}else cache.delete(k)}
    return result
  },error=>{if(cache.get(k)===entry)cache.delete(k);throw error})
  entry.promise=promise;cache.set(k,entry)
  return promise
}
/** Start the unified Parallels query; no-op when already loaded or in flight. */
export function prefetchRelationChapter(corpus:'bhs'|'nt',book:string|undefined,chapter:number|string|undefined){
  const number=Number(chapter)
  if(!book||!Number.isSafeInteger(number)||number<1)return
  void loadRelationChapter('parallel',corpus,book,number).catch(()=>undefined)
}
/** Called before a document open request so the relation data loads while the chapter text is being read. */
export function prefetchRelationsForLocation(location:Pick<DocumentLocation,'corpusId'|'book'|'chapter'>|undefined){
  if(location&&(location.corpusId==='bhs'||location.corpusId==='nt'))prefetchRelationChapter(location.corpusId,location.book,location.chapter)
}
export function resetRelationCache(){cache.clear();passageCache.clear();documentPassages.clear();generation++;listeners.forEach(listener=>listener())}
export const relationCacheSize=()=>cache.size
