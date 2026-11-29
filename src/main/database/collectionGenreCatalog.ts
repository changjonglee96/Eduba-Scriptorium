import {memoForFile,openPooledReadonly} from './readonlyPool'
import {DSS_SECTARIAN_SQL} from '../../shared/collectionPresentation'
import {CAIRO_GENRES,IIP_GENRES,ETCBC_GENRES,iipGenreKeys,etcbcGenreKey,collectionGenreLabel,collectionCatalogLanguageLabel,collectionCatalogLanguageMatches} from '../../shared/collectionCatalog'
import type {CollectionCatalogSource} from '../../shared/collectionCatalog'
import type {DocumentLocation,LibraryBrowseRequest,LibraryBrowseResult,LibraryEntry} from '../../shared/types'

type CatalogDocument={id:string;name:string;subtitle:string;genres:string[];languages:string[];documentId?:number;occurrenceId?:number}
/** Only light source metadata is cached; never transcription, translation, or token arrays. */
export function collectionGenreInventory(file:string,source:CollectionCatalogSource):CatalogDocument[]{
 return memoForFile(file,`collection-genre-inventory:${source}`,()=>{
  const db=openPooledReadonly(file)
  if(source==='pgp')return (db.prepare('SELECT pgpid,shelfmark,type,tags,languages_primary,languages_secondary FROM documents').all() as Array<{pgpid:string;shelfmark:string;type:string;tags:string;languages_primary:string;languages_secondary:string}>).map(row=>({id:String(row.pgpid),name:row.shelfmark||`PGPID ${row.pgpid}`,subtitle:[`PGPID ${row.pgpid}`,row.tags].filter(Boolean).join(' · '),genres:[row.type?.trim()||'Unclassified'],languages:[...(/hebrew/i.test(row.languages_primary+','+row.languages_secondary)?['he']:[]),...(/aramaic/i.test(row.languages_primary+','+row.languages_secondary)?['arc']:[])]})).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true})||a.id.localeCompare(b.id))
  if(source==='iip')return (db.prepare('SELECT iip_id,settlement,genre,text_languages_json FROM inscriptions ORDER BY iip_id').all() as Array<{iip_id:string;settlement:string;genre:string;text_languages_json:string}>).map(row=>({id:row.iip_id,name:row.iip_id,subtitle:[row.settlement,row.genre?.replace(/#/gu,'')].filter(Boolean).join(' · '),genres:iipGenreKeys(row.genre),languages:(()=>{try{return JSON.parse(row.text_languages_json) as string[]}catch{return []}})()}))
  return (db.prepare(`SELECT o.id occurrence_id,d.id document_id,d.canonical_designation FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE d.canonical_designation NOT IN ${DSS_SECTARIAN_SQL} ORDER BY d.canonical_designation`).all() as Array<{occurrence_id:number;document_id:number;canonical_designation:string}>).map(row=>({id:String(row.occurrence_id),name:row.canonical_designation,subtitle:'ETCBC',genres:[etcbcGenreKey(row.canonical_designation)],languages:['he'],documentId:row.document_id,occurrenceId:row.occurrence_id}))
 })
}
export function collectionGenreEntries(file:string,source:CollectionCatalogSource,genre?:string,language?:DocumentLocation['collectionLanguage']):LibraryEntry[]{
 const docs=collectionGenreInventory(file,source).filter(doc=>(!genre||doc.genres.includes(genre))&&collectionCatalogLanguageMatches(doc.languages,language)),extra=source==='etcbc'?openPooledReadonly(file):undefined
 const first=extra?.prepare('SELECT id,line_id,word_position FROM words WHERE document_occurrence_id=? ORDER BY id LIMIT 1')
 return docs.flatMap(doc=>{
  const scope={collectionCatalogView:'genre' as const,collectionSource:source,...(language?{collectionLanguage:language}:{}),...(genre?{collectionGenre:genre}:{})}
  let location:DocumentLocation
  if(source==='etcbc'){
   const token=first!.get(doc.occurrenceId) as {id:number;line_id:number;word_position:number}|undefined
   if(!token)return []
   location={...scope,corpusId:'dss_extrabiblical',documentId:doc.documentId,documentOccurrenceId:doc.occurrenceId,contextUnitId:token.line_id,tokenId:token.id,tokenPosition:token.word_position}
  }else location={...scope,corpusId:source==='pgp'?'cairo_geniza':'extra_biblical',documentId:doc.id,contextUnitId:`document:${doc.id}`,tokenId:`document:${doc.id}`,tokenPosition:1}
  return [{key:`${source}:${doc.id}`,label:doc.name,subtitle:doc.subtitle,kind:'document' as const,location}]
 })
}
export function browseCollectionGenres(file:string,request:LibraryBrowseRequest,extraPath?:string):LibraryBrowseResult{
 const started=Date.now(),isPgp=request.corpusId==='cairo_geniza',parent=request.parent??{},language=parent.language?String(parent.language) as DocumentLocation['collectionLanguage']:undefined,page=Math.max(1,request.page??1),pageSize=Math.min(100,Math.max(10,request.pageSize??50)),offset=(page-1)*pageSize
 const make=(entries:LibraryEntry[],documentCount?:number):LibraryBrowseResult=>({entries:entries.slice(offset,offset+pageSize),total:entries.length,page,pageSize,documentCount,hierarchy:['language','genre','document'],queryMs:Date.now()-started})
 const child=(level:string,p:Record<string,string|number>):LibraryBrowseRequest=>({corpusId:request.corpusId,level,parent:{catalogView:'genre',...(language?{language}:{}),...p},page:1,pageSize})
 if(!language){
  const inventories=isPgp?[collectionGenreInventory(file,'pgp')]:[collectionGenreInventory(file,'iip'),...(extraPath?[collectionGenreInventory(extraPath,'etcbc')]:[])]
  const docs=inventories.flat(),languages=isPgp?['he','arc','other']:['he','arc','grc','other']
  return make(languages.flatMap(key=>{const count=docs.filter(doc=>collectionCatalogLanguageMatches(doc.languages,key)).length;return count?[{key,label:collectionCatalogLanguageLabel(key),subtitle:`${count.toLocaleString()} documents`,kind:'group' as const,child:child('genres',{language:key})}]:[]}),docs.length)
 }
 if(!isPgp&&!parent.source){
  const sources:Array<[CollectionCatalogSource,string]>= [['iip',file],...(extraPath?[['etcbc',extraPath] as [CollectionCatalogSource,string]]:[])]
  const genre=parent.genre?String(parent.genre):undefined
  if(genre){
   const entries=sources.flatMap(([source,path])=>collectionGenreEntries(path,source,genre,language)).sort((a,b)=>a.label.localeCompare(b.label,'en',{numeric:true}))
   return make(entries,entries.length)
  }
  const counts=new Map<string,{count:number;label:string}>()
  let total=0
  for(const [source,path] of sources){
   const docs=collectionGenreInventory(path,source).filter(doc=>collectionCatalogLanguageMatches(doc.languages,language))
   total+=docs.length
   for(const doc of docs)for(const key of doc.genres){
    const existing=counts.get(key)
    counts.set(key,{count:(existing?.count??0)+1,label:existing?.label??collectionGenreLabel(source,key)})
   }
  }
  return make([...counts].map(([genre,value])=>({key:genre,label:value.label,subtitle:`${value.count.toLocaleString()} documents`,kind:'group' as const,child:child('genre-documents',{genre})})),total)
 }
 const source:CollectionCatalogSource=isPgp?'pgp':parent.source==='etcbc'?'etcbc':'iip',path=source==='etcbc'?extraPath:file
 if(!path)return make([],0)
 const docs=collectionGenreInventory(path,source).filter(doc=>collectionCatalogLanguageMatches(doc.languages,language)),genre=parent.genre?String(parent.genre):undefined
 if(genre)return make(collectionGenreEntries(path,source,genre,language),docs.filter(doc=>doc.genres.includes(genre)).length)
 const order=source==='pgp'?CAIRO_GENRES:source==='iip'?Object.keys(IIP_GENRES):Object.keys(ETCBC_GENRES),counts=new Map<string,number>()
 for(const doc of docs)for(const key of doc.genres)counts.set(key,(counts.get(key)??0)+1)
 const keys=[...order.filter(key=>counts.has(key)),...[...counts.keys()].filter(key=>!order.includes(key))]
 return make(keys.map(key=>({key,label:collectionGenreLabel(source,key),subtitle:`${counts.get(key)!.toLocaleString()} documents`,kind:'group',child:child('genre-documents',{source,genre:key})})),docs.length)
}
