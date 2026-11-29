import {oraccDocumentTitle} from './oraccDocumentTitle'
import Database from 'better-sqlite3'
import {ensurePassageTranslations,saveEndpointTranslations,hydrateEndpointTranslations} from './passageTranslationStore'
import {existsSync,mkdirSync,unlinkSync} from 'node:fs'
import path from 'node:path'
import {openPooledReadonly,memoForFile} from './readonlyPool'
import {findResearchFile} from './researchFile'
import {resolveBiblicalBookCode,biblicalBookNameFromCode,biblicalBookOrder,CANONICAL_BIBLE_BOOK_CODES} from '../../shared/biblicalBooks'
import {userLinkForbidden,type ParallelEndpoint,type ParallelListRequest,type ParallelListResult,type CreateUserParallelsResult,type UserParallelsForUnits} from '../../shared/userParallels'
import type {CorpusId,DocumentLocation} from '../../shared/types'

export const LEGACY_USER_PARALLELS_FILE='User.parallel.sqlite'
export function parallelStorePath(root:string|null|undefined){
  if(process.env.EDUBA_PARALLELS_FILE)return process.env.EDUBA_PARALLELS_FILE
  if(process.env.EDUBA_USER_PARALLELS_FILE)return path.join(path.dirname(process.env.EDUBA_USER_PARALLELS_FILE),'Parallels.sqlite') // older test harness override
  if(!root)return undefined
  return findResearchFile(root,'Parallels.sqlite',[['Parallels','Parallels.sqlite']])??path.join(root,'Parallels','Parallels.sqlite')
}
/** Kept only as the old sync-state identity; the legacy database is never an active store. */
export function legacyParallelStatePath(file:string|undefined){return file?path.join(path.dirname(file),LEGACY_USER_PARALLELS_FILE):undefined}
const hasTable=(db:Database.Database,name:string)=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name))
export function openParallelWriter(file:string){
  mkdirSync(path.dirname(file),{recursive:true})
  const db=new Database(file);db.pragma('foreign_keys=ON');db.pragma('busy_timeout=5000');db.pragma('journal_mode=DELETE')
  db.exec(`CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS books(id INTEGER PRIMARY KEY,canonical_book TEXT NOT NULL UNIQUE,corpus TEXT NOT NULL DEFAULT 'bhs');
    CREATE TABLE IF NOT EXISTS passages(id INTEGER PRIMARY KEY,book_id INTEGER NOT NULL REFERENCES books(id),chapter INTEGER NOT NULL,verse INTEGER NOT NULL,token_id INTEGER,UNIQUE(book_id,chapter,verse));
    CREATE TABLE IF NOT EXISTS parallel_edges(source_id INTEGER NOT NULL REFERENCES passages(id),display_order INTEGER NOT NULL,target_id INTEGER NOT NULL REFERENCES passages(id),PRIMARY KEY(source_id,display_order,target_id)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS parallel_edges_target ON parallel_edges(target_id,source_id);
    CREATE TABLE IF NOT EXISTS endpoint_links(id INTEGER PRIMARY KEY,a_corpus TEXT NOT NULL,a_key TEXT NOT NULL,a_json TEXT NOT NULL,b_corpus TEXT NOT NULL,b_key TEXT NOT NULL,b_json TEXT NOT NULL,UNIQUE(a_corpus,a_key,b_corpus,b_key));
    CREATE VIEW IF NOT EXISTS current_verse_links AS SELECT sb.corpus source_corpus,sb.canonical_book source_book,sp.chapter source_chapter,sp.verse source_verse,tb.corpus target_corpus,tb.canonical_book target_book,tp.chapter target_chapter,tp.verse target_verse,e.display_order FROM parallel_edges e JOIN passages sp ON sp.id=e.source_id JOIN books sb ON sb.id=sp.book_id JOIN passages tp ON tp.id=e.target_id JOIN books tb ON tb.id=tp.book_id;
    INSERT OR IGNORE INTO metadata VALUES('parallel_policy','"eduba-parallels-v2"');`)
  const columns=new Set((db.prepare('PRAGMA table_info(endpoint_links)').all() as {name:string}[]).map(row=>row.name))
  for(const column of ['created_at','relation_kind','evidence'])if(!columns.has(column))db.exec(`ALTER TABLE endpoint_links ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`)
  db.exec(`CREATE INDEX IF NOT EXISTS endpoint_links_a ON endpoint_links(a_corpus,a_key);CREATE INDEX IF NOT EXISTS endpoint_links_b ON endpoint_links(b_corpus,b_key);`)
  ensurePassageTranslations(db)
  return db
}
const bible=(corpus:CorpusId)=>corpus==='bhs'||corpus==='nt'
export function canonicalEndpoint(value:ParallelEndpoint):ParallelEndpoint{
  const endpoint={...value,location:{...value.location}}
  if(!bible(value.corpusId))return endpoint
  const parsed=/^(.+):(\d+):(\d+)$/.exec(value.key),location=value.location
  const book=resolveBiblicalBookCode(value.corpusId as 'bhs'|'nt',String(location.book??parsed?.[1]??'')),chapter=Number(location.chapter??parsed?.[2]),verse=Number(location.verse??parsed?.[3])
  if(book&&Number.isSafeInteger(chapter)&&chapter>0&&Number.isSafeInteger(verse)&&verse>0){endpoint.key=`${book}:${chapter}:${verse}`;endpoint.location={...location,book,chapter,verse}}
  return endpoint
}
export function pairEndpoints(first:ParallelEndpoint,second:ParallelEndpoint){
  const a=canonicalEndpoint(first),b=canonicalEndpoint(second)
  return `${a.corpusId}\u0000${a.key}`<=`${b.corpusId}\u0000${b.key}`?[a,b] as const:[b,a] as const
}
export const parallelPairKey=(a:ParallelEndpoint,b:ParallelEndpoint)=>pairEndpoints(a,b).map(end=>`${end.corpusId}\u0000${end.key}`).join('\u0001')
export function endpointFromKey(corpus:CorpusId,key:string):ParallelEndpoint{
  const parsed=bible(corpus)?/^(.+):(\d+):(\d+)$/.exec(key):null
  const location:DocumentLocation={corpusId:corpus,contextUnitId:key,tokenId:0,tokenPosition:1,...(parsed?{book:parsed[1],chapter:Number(parsed[2]),verse:Number(parsed[3])}:{})}
  return canonicalEndpoint({corpusId:corpus,key,label:parsed?`${parsed[1]} ${parsed[2]}:${parsed[3]}`:key,location})
}
export function endpointsFromPairKey(key:string){
  const parts=key.split('\u0001');if(parts.length!==2)throw new Error('Invalid parallel pair key')
  return parts.map(part=>{const split=part.indexOf('\u0000');if(split<1)throw new Error('Invalid parallel endpoint');return endpointFromKey(part.slice(0,split) as CorpusId,part.slice(split+1))}) as [ParallelEndpoint,ParallelEndpoint]
}
function passageId(db:Database.Database,endpoint:ParallelEndpoint){
  if(!bible(endpoint.corpusId))return undefined
  const {book,chapter,verse}=canonicalEndpoint(endpoint).location
  return (db.prepare('SELECT p.id FROM passages p JOIN books b ON b.id=p.book_id WHERE b.corpus=? AND b.canonical_book=? AND p.chapter=? AND p.verse=?').get(endpoint.corpusId,book??'',chapter??0,verse??0) as {id:number}|undefined)?.id
}
function pairExists(db:Database.Database,a:ParallelEndpoint,b:ParallelEndpoint){
  if(db.prepare('SELECT 1 FROM endpoint_links WHERE (a_corpus=? AND a_key=? AND b_corpus=? AND b_key=?) OR (a_corpus=? AND a_key=? AND b_corpus=? AND b_key=?) LIMIT 1').get(a.corpusId,a.key,b.corpusId,b.key,b.corpusId,b.key,a.corpusId,a.key))return true
  const left=passageId(db,a),right=passageId(db,b)
  return left!==undefined&&right!==undefined&&Boolean(db.prepare('SELECT 1 FROM parallel_edges WHERE (source_id=? AND target_id=?) OR (source_id=? AND target_id=?) LIMIT 1').get(left,right,right,left))
}
export type ParallelMutation={source:ParallelEndpoint;target:ParallelEndpoint;createdAt?:string;basis?:{kind:'direct'|'indirect'|'topic';evidence:string}}
function mutationData(a:ParallelEndpoint,b:ParallelEndpoint,createdAt:string,basis?:ParallelMutation['basis']){return {a_corpus:a.corpusId,a_key:a.key,a_json:JSON.stringify(a),b_corpus:b.corpusId,b_key:b.key,b_json:JSON.stringify(b),created_at:createdAt,relation_kind:basis?.kind??'',evidence:basis?.evidence??''}}
/** `userEdit` stamps a new link with the current time; curated imports keep their own (or an empty) created_at. */
export function insertParallelPair(db:Database.Database,mutation:ParallelMutation,userEdit=true){
  const original=pairEndpoints(mutation.source,mutation.target)
  for(const end of original)saveEndpointTranslations(db,end)
  // Stored endpoints carry their translations so a link remains self-contained.
  const [a,b]=original.map(end=>hydrateEndpointTranslations(db,end))
  if(pairExists(db,a,b)){if(mutation.basis)db.prepare("UPDATE endpoint_links SET relation_kind=?,evidence=? WHERE relation_kind='' AND ((a_corpus=? AND a_key=? AND b_corpus=? AND b_key=?) OR (a_corpus=? AND a_key=? AND b_corpus=? AND b_key=?))").run(mutation.basis.kind,mutation.basis.evidence,a.corpusId,a.key,b.corpusId,b.key,b.corpusId,b.key,a.corpusId,a.key);return false}
  const at=mutation.createdAt??new Date().toISOString(),data=mutationData(a,b,userEdit?at:mutation.createdAt??'',mutation.basis)
  db.prepare('INSERT INTO endpoint_links(a_corpus,a_key,a_json,b_corpus,b_key,b_json,created_at,relation_kind,evidence) VALUES(?,?,?,?,?,?,?,?,?)').run(...Object.values(data))
  return true
}
export function removeParallelPair(db:Database.Database,first:ParallelEndpoint,second:ParallelEndpoint){
  const [a,b]=pairEndpoints(first,second)
  const stored=db.prepare('SELECT a_json,b_json,relation_kind,evidence FROM endpoint_links WHERE (a_corpus=? AND a_key=? AND b_corpus=? AND b_key=?) OR (a_corpus=? AND a_key=? AND b_corpus=? AND b_key=?) LIMIT 1').get(a.corpusId,a.key,b.corpusId,b.key,b.corpusId,b.key,a.corpusId,a.key) as {a_json:string;b_json:string;relation_kind:'direct'|'indirect'|'topic';evidence:string}|undefined
  for(const end of [a,b,...(stored?[JSON.parse(stored.a_json),JSON.parse(stored.b_json)]:[])])saveEndpointTranslations(db,end)
  let changes=db.prepare('DELETE FROM endpoint_links WHERE (a_corpus=? AND a_key=? AND b_corpus=? AND b_key=?) OR (a_corpus=? AND a_key=? AND b_corpus=? AND b_key=?)').run(a.corpusId,a.key,b.corpusId,b.key,b.corpusId,b.key,a.corpusId,a.key).changes
  const left=passageId(db,a),right=passageId(db,b)
  if(left!==undefined&&right!==undefined)changes+=db.prepare('DELETE FROM parallel_edges WHERE (source_id=? AND target_id=?) OR (source_id=? AND target_id=?)').run(left,right,right,left).changes
  return changes
}
export function createParallelLinks(file:string|undefined,source:ParallelEndpoint,targets:ParallelEndpoint[]):CreateUserParallelsResult{
  if(!file)throw new Error('Research folder is not set')
  const db=openParallelWriter(file)
  try{return db.transaction(()=>{const result:CreateUserParallelsResult={created:0,skipped:[]};for(const target of targets){
    const [a,b]=pairEndpoints(source,target)
    if(a.corpusId===b.corpusId&&a.key===b.key){result.skipped.push({label:target.label,reason:'same'});continue}
    if(userLinkForbidden(a.corpusId,b.corpusId)){result.skipped.push({label:target.label,reason:'forbidden'});continue}
    if(insertParallelPair(db,{source:a,target:b}))result.created++;else result.skipped.push({label:target.label,reason:'duplicate'})
  }return result})()}finally{db.close()}
}
export function deleteParallelPair(file:string|undefined,mutation:ParallelMutation){
  if(!file||!existsSync(file))throw new Error('Parallels database unavailable')
  const db=openParallelWriter(file);try{db.transaction(()=>removeParallelPair(db,mutation.source,mutation.target))()}finally{db.close()}
}
export function deleteParallelById(file:string|undefined,id:number){
  if(!file||!existsSync(file))return
  const db=openParallelWriter(file)
  try{db.transaction(()=>{const row=db.prepare('SELECT a_json,b_json FROM endpoint_links WHERE id=?').get(id) as {a_json:string;b_json:string}|undefined;if(row)removeParallelPair(db,JSON.parse(row.a_json),JSON.parse(row.b_json))})()}finally{db.close()}
}
function oraccParallelHeading(oraccPath?:string){
  const titles=new Map<number,{oracc_id:string;designation:string|null}|undefined>()
  return (endpoint:ParallelEndpoint):ParallelEndpoint=>{
    if(!oraccPath||endpoint.corpusId!=='oracc'||! /^[PQX]\d{6}(?=\s|$)/i.test(endpoint.label))return endpoint
    const id=Number(endpoint.location.documentId)
    if(!Number.isSafeInteger(id)||id<=0)return endpoint
    try{
      if(!titles.has(id))titles.set(id,openPooledReadonly(oraccPath).prepare('SELECT oracc_id, designation FROM texts WHERE id=?').get(id) as {oracc_id:string;designation:string|null}|undefined)
      const row=titles.get(id)
      if(!row||endpoint.label.slice(0,7).toUpperCase()!==row.oracc_id.toUpperCase())return endpoint
      const {title}=oraccDocumentTitle(row.oracc_id,row.designation??'')
      return {...endpoint,label:title+endpoint.label.slice(7)}
    }catch{return endpoint}
  }
}
export function parallelsForUnits(file:string|undefined,corpusId:CorpusId,keys:string[],locations?:DocumentLocation[],oraccPath?:string):UserParallelsForUnits{
  const result:UserParallelsForUnits={available:Boolean(file&&existsSync(file)),byKey:{},hidden:{}}
  if(!result.available||!keys.length)return result
  const db=openPooledReadonly(file!);if(!hasTable(db,'endpoint_links'))return result
  const canonical=keys.map((key,i)=>canonicalEndpoint({corpusId,key,label:key,location:locations?.[i]??endpointFromKey(corpusId,key).location}).key)
  const originals=new Map<string,string[]>();canonical.forEach((key,i)=>originals.set(key,[...(originals.get(key)??[]),keys[i]]))
  const marks=canonical.map(()=>'?').join(',')
  const rows=db.prepare(`SELECT * FROM endpoint_links WHERE (a_corpus=? AND a_key IN (${marks})) OR (b_corpus=? AND b_key IN (${marks})) ORDER BY id`).all(corpusId,...canonical,corpusId,...canonical) as Array<{id:number;a_corpus:string;a_key:string;a_json:string;b_corpus:string;b_key:string;b_json:string;relation_kind?:'direct'|'indirect'|'topic';evidence?:string}>
  const display=oraccParallelHeading(oraccPath)
  const add=(key:string,json:string,row:typeof rows[number])=>{for(const original of originals.get(key)??[]){const other=display(hydrateEndpointTranslations(db,JSON.parse(json) as ParallelEndpoint)),list=result.byKey[original]??=[];if(!list.some(link=>link.other.corpusId===other.corpusId&&link.other.key===other.key))list.push({id:row.id,other,...(row.relation_kind?{basis:{kind:row.relation_kind,evidence:row.evidence??''}}:{})})}}
  for(const row of rows){if(row.a_corpus===corpusId)add(row.a_key,row.b_json,row);if(row.b_corpus===corpusId)add(row.b_key,row.a_json,row)}
  return result
}
const pairRows=`WITH raw AS (
 SELECT id,0 priority,a_corpus,a_key,a_json,b_corpus,b_key,b_json,created_at,relation_kind,evidence FROM endpoint_links
 UNION ALL
 SELECT -(sp.id*1000000+tp.id),1,sb.corpus,sb.canonical_book||':'||sp.chapter||':'||sp.verse,NULL,tb.corpus,tb.canonical_book||':'||tp.chapter||':'||tp.verse,NULL,'','',''
 FROM parallel_edges e JOIN passages sp ON sp.id=e.source_id JOIN books sb ON sb.id=sp.book_id JOIN passages tp ON tp.id=e.target_id JOIN books tb ON tb.id=tp.book_id
 ), keyed AS (SELECT *,CASE WHEN a_corpus||char(0)||a_key<b_corpus||char(0)||b_key THEN a_corpus||char(0)||a_key||char(1)||b_corpus||char(0)||b_key ELSE b_corpus||char(0)||b_key||char(1)||a_corpus||char(0)||a_key END pair_key FROM raw), ranked AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY pair_key ORDER BY priority,id) rank FROM keyed)
 SELECT * FROM ranked WHERE rank=1`
type ListRow={id:number;a_corpus:CorpusId;a_key:string;a_json:string|null;b_corpus:CorpusId;b_key:string;b_json:string|null;created_at:string}
type ListEntry={row:ListRow;forward:boolean;corpusId:CorpusId;key:string;book:string;rank:number;chapter:number;verse:number}
const listCollator=new Intl.Collator(undefined,{numeric:true})
const listBookRanks=new Map(CANONICAL_BIBLE_BOOK_CODES.map(code=>[code,biblicalBookOrder(biblicalBookNameFromCode(code)??code)]))
const listEntry=(row:ListRow,forward:boolean):ListEntry=>{const corpusId=forward?row.a_corpus:row.b_corpus,key=forward?row.a_key:row.b_key,parts=key.split(':'),rank=['bhs','nt'].includes(corpusId)?listBookRanks.get(parts[0]):undefined;return {row,forward,corpusId:corpusId==='cdli'?'oracc':corpusId,key,book:rank!==undefined?parts[0]:'',rank:rank??999999,chapter:rank!==undefined?Number(parts[1])||0:0,verse:rank!==undefined?Number(parts[2])||0:0}}
const listOrder=(a:ListEntry,b:ListEntry)=>a.rank-b.rank||a.corpusId.localeCompare(b.corpusId)||a.chapter-b.chapter||a.verse-b.verse||listCollator.compare(a.key,b.key)||a.row.id-b.row.id
export function listParallelPage(file:string|undefined,request:ParallelListRequest={},oraccPath?:string):ParallelListResult{
  const page=Math.max(1,Math.trunc(request.page??1)),pageSize=Math.max(1,Math.min(200,Math.trunc(request.pageSize??50)))
  if(!file||!existsSync(file))return {records:[],total:0,page,pageSize}
  const db=openPooledReadonly(file);if(!hasTable(db,'endpoint_links'))return {records:[],total:0,page,pageSize}
  // Scan/deduplicate the graph once per file revision, not on every folder/page click.
  const index=memoForFile(file,'parallel-list-index-v3',()=>{
    const rows=db.prepare(pairRows).all() as ListRow[],all:ListEntry[]=[],groups=new Map<string,ListEntry[]>()
    for(const row of rows){const a=listEntry(row,true),b=listEntry(row,false);all.push(listOrder(a,b)<=0?a:b);const seen=new Set<string>();for(const entry of [a,b]){const key=entry.corpusId+':'+entry.book;if(seen.has(key))continue;seen.add(key);let list=groups.get(key);if(!list){list=[];groups.set(key,list)}list.push(entry)}}
    all.sort(listOrder);for(const list of groups.values())list.sort(listOrder);return {all,groups}
  })
  const rawQuery=request.query?.trim(),parsed=rawQuery?/^(.+?)(?:\s+(\d+)(?::(\d+))?)?$/.exec(rawQuery):null,book=parsed?resolveBiblicalBookCode('bhs',parsed[1])??resolveBiblicalBookCode('nt',parsed[1]):undefined
  const needle=(book?book+(parsed?.[2]?':'+parsed[2]:'')+(parsed?.[3]?':'+parsed[3]:''):rawQuery)?.toLowerCase()
  const matches=(entry:ListEntry)=>{const r=entry.row,scope=request.corpusId;return (!scope||(scope==='oracc'?[r.a_corpus,r.b_corpus].some(c=>c==='oracc'||c==='cdli'):r.a_corpus===scope||r.b_corpus===scope))&&(!needle||(r.a_key+' '+r.b_key+' '+(r.a_json??'')+' '+(r.b_json??'')).toLowerCase().includes(needle))}
  const all=request.corpusId||needle?index.all.filter(matches):index.all
  const groups=request.includeGroups?[...index.groups.entries()].map(([key,list])=>{const first=list[0];return {key,corpusId:first.corpusId,book:first.book,total:(!request.corpusId||first.corpusId===(request.corpusId==='cdli'?'oracc':request.corpusId))?(needle||request.corpusId?list.filter(matches).length:list.length):0,rank:first.rank}}).filter(group=>group.total).sort((a,b)=>a.rank-b.rank||a.corpusId.localeCompare(b.corpusId)).map(({rank,...group})=>group):undefined
  let entries=request.groupKey?index.groups.get(request.groupKey)??[]:all
  if(request.groupKey&&(request.corpusId||needle))entries=entries.filter(matches)
  const display=oraccParallelHeading(oraccPath)
  const records=entries.slice((page-1)*pageSize,page*pageSize).map(({row,forward})=>{const a=hydrateEndpointTranslations(db,row.a_json?JSON.parse(row.a_json):endpointFromKey(row.a_corpus,row.a_key)),b=hydrateEndpointTranslations(db,row.b_json?JSON.parse(row.b_json):endpointFromKey(row.b_corpus,row.b_key));return {id:row.id,source:display(forward?a:b),target:display(forward?b:a),createdAt:row.created_at}})
  return {records,total:entries.length,page,pageSize,...(groups?{groups,collectionTotal:all.length}:{})}
}
export function legacyHiddenEndpoints(request:{sourceCorpus:CorpusId;sourceKey:string;targetKey:string},db:Database.Database){
  const source=endpointFromKey(request.sourceCorpus,request.sourceKey),target=request.targetKey
  if(target.startsWith('e:')){const split=target.indexOf(':',2);return {source,target:endpointFromKey(target.slice(2,split) as CorpusId,target.slice(split+1))}}
  if(target.startsWith('p:')){const split=target.indexOf(':',2);return {source,target:endpointFromKey(target.slice(2,split) as CorpusId,target.slice(split+1))}}
  if(target.startsWith('b:'))return {source,target:endpointFromKey('bhs',target.slice(2))}
  if(target.startsWith('m:')){const key=target.slice(2).split(':')[0],row=db.prepare('SELECT a_json,b_json FROM endpoint_links WHERE (a_corpus=\'mishnah\' AND a_key=?) OR (b_corpus=\'mishnah\' AND b_key=?) LIMIT 1').get(key,key) as {a_json:string;b_json:string}|undefined
    if(row){const a=JSON.parse(row.a_json),b=JSON.parse(row.b_json);return {source,target:a.corpusId==='mishnah'?a:b}}
    return {source,target:endpointFromKey('mishnah',key)}
  }
  throw new Error('Unrecognized legacy parallel reference: '+target)
}
/** One-time migration: normalize endpoint identities, bring native Mishnah relations into the same DB, apply old hides as real deletes. */
export function migrateParallelStore(file:string,legacyFile?:string,mishnahFile?:string,ntFile?:string){
  const db=openParallelWriter(file),nt=ntFile&&existsSync(ntFile)?new Database(ntFile,{readonly:true}):undefined
  const resolve=(end:ParallelEndpoint)=>{if(end.corpusId==='nt'&&!end.location.book&&/^\d+$/.test(end.key)&&nt){const row=nt.prepare('SELECT b.code book,v.chapter,v.verse FROM verses v JOIN books b ON b.id=v.book_id WHERE v.id=?').get(Number(end.key)) as {book:string;chapter:number;verse:number}|undefined;if(row)end={...end,location:{...end.location,...row}}}return canonicalEndpoint(end)}
  const hasFlag=(key:string)=>Boolean(db.prepare('SELECT 1 FROM metadata WHERE key=?').get(key))
  const report={normalized:0,mishnahImported:0,userImported:0,hiddenDeleted:0,legacyRemoved:false}
  try{db.transaction(()=>{
    if(!hasFlag('unified_parallel_store')){
      const rows=db.prepare('SELECT * FROM endpoint_links ORDER BY id').all() as Array<{id:number;a_json:string;b_json:string;created_at:string;relation_kind:string;evidence:string}>
      db.exec('DELETE FROM endpoint_links')
      for(const row of rows){const [a,b]=pairEndpoints(resolve(JSON.parse(row.a_json)),resolve(JSON.parse(row.b_json)));db.prepare('INSERT OR IGNORE INTO endpoint_links(id,a_corpus,a_key,a_json,b_corpus,b_key,b_json,created_at,relation_kind,evidence) VALUES(?,?,?,?,?,?,?,?,?,?)').run(row.id,a.corpusId,a.key,JSON.stringify(a),b.corpusId,b.key,JSON.stringify(b),row.created_at,row.relation_kind,row.evidence);report.normalized++}
      db.prepare('INSERT INTO metadata VALUES(?,?)').run('unified_parallel_store','1')
    }
    if(mishnahFile&&existsSync(mishnahFile)&&!hasFlag('mishnah_basis_integrated')){
      const m=new Database(mishnahFile,{readonly:true})
      try{if(hasTable(m,'mishnah_bhs_links')){
        const evidence=hasTable(m,'mishnah_bhs_link_evidence')
        const rows=m.prepare(`SELECT l.*,c.chapter_number,t.name_en tractate,s.chapter_id,${evidence?"COALESCE(e.raw_category,CASE l.evidence_type WHEN 'curated_indirect' THEN 'indirect' WHEN 'curated_topic' THEN 'topic' ELSE 'direct' END) kind,COALESCE(e.resolution_note,'') evidence":"'direct' kind,'' evidence"} FROM mishnah_bhs_links l JOIN segments s ON s.id=l.segment_id JOIN chapters c ON c.id=s.chapter_id JOIN tractates t ON t.id=c.tractate_id ${evidence?'LEFT JOIN mishnah_bhs_link_evidence e ON e.id=l.evidence_id':''}`).all() as Array<{bhs_book:string;bhs_chapter:number;bhs_verse:number;segment_id:number;chapter_id:number;chapter_number:number;tractate:string;mishnah_number:number;kind:string;evidence:string}>
        for(const row of rows){const source=endpointFromKey('bhs',`${row.bhs_book}:${row.bhs_chapter}:${row.bhs_verse}`),target:ParallelEndpoint={corpusId:'mishnah',key:String(row.segment_id),label:`${row.tractate} ${row.chapter_number}:${row.mishnah_number}`,location:{corpusId:'mishnah',documentId:row.chapter_id,chapter:row.chapter_number,contextUnitId:row.segment_id,tokenId:0,tokenPosition:1}}
          if(insertParallelPair(db,{source,target,basis:{kind:['indirect','curated_indirect'].includes(row.kind)?'indirect':['topic','curated_topic'].includes(row.kind)?'topic':'direct',evidence:row.evidence}},false))report.mishnahImported++
        }
        db.prepare('INSERT OR REPLACE INTO metadata VALUES(?,?)').run('mishnah_relations_integrated','1');db.prepare('INSERT OR REPLACE INTO metadata VALUES(?,?)').run('mishnah_basis_integrated','1')
      }}finally{m.close()}
    }
    if(legacyFile&&legacyFile!==file&&existsSync(legacyFile)){
      const last=(db.prepare("SELECT value FROM metadata WHERE key='legacy_user_parallels_integrated'").get() as {value:string}|undefined)?.value
      const old=new Database(legacyFile,{readonly:true})
      try{
        if(hasTable(old,'links'))for(const row of old.prepare('SELECT * FROM links').all() as Array<{a_json:string;b_json:string;created_at:string}>){if(last&&last!=='1'&&row.created_at<last)continue;if(insertParallelPair(db,{source:resolve(JSON.parse(row.a_json)),target:resolve(JSON.parse(row.b_json)),createdAt:row.created_at}))report.userImported++}
        if(hasTable(old,'hidden'))for(const row of old.prepare('SELECT * FROM hidden').all() as Array<{source_corpus:CorpusId;source_key:string;target_key:string;hidden_at:string}>){if(last&&last!=='1'&&row.hidden_at<last)continue;const mutation=legacyHiddenEndpoints({sourceCorpus:row.source_corpus,sourceKey:row.source_key,targetKey:row.target_key},db);report.hiddenDeleted+=removeParallelPair(db,resolve(mutation.source),resolve(mutation.target))}
        db.prepare('INSERT OR REPLACE INTO metadata VALUES(?,?)').run('legacy_user_parallels_integrated',new Date().toISOString())
      }finally{old.close()}
    }
  })()
  if(legacyFile&&legacyFile!==file&&existsSync(legacyFile)){unlinkSync(legacyFile);report.legacyRemoved=true}
  return report
  }finally{nt?.close();db.close()}
}
export function nativeMishnahIntegrated(file:string|undefined){return Boolean(file&&existsSync(file)&&openPooledReadonly(file).prepare("SELECT 1 FROM metadata WHERE key='mishnah_relations_integrated'").get())}
