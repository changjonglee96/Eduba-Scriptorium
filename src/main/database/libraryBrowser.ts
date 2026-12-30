import {createHash,randomUUID} from 'node:crypto'
import {statSync,readFileSync,writeFileSync,renameSync,mkdirSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {oraccDocumentTitle} from './oraccDocumentTitle'
import {oraccTextLocation,oraccTextsInUgaritCatalog,type OraccUgaritic} from './ugariticOracc'
import {registerAleppoEditorialComparison} from './aleppoEditorial'
import {oraccTranslatedTextIds} from './oraccTranslation'
import {aleppoManuscriptReading,hasManuscriptTetragrammatonHolam} from '../../shared/aleppoEditorial'
import {oraccProjectLabel,oraccPackageLabel,oraccProjectCodesForName} from '../../shared/oraccProjectNames'
import {DSS_SECTARIAN_SQL,dssDesignationCompare,isDssSectarianDuplicate} from '../../shared/collectionPresentation'
import Database from 'better-sqlite3'
import {browseCollection} from './documentCollections'
import { browseSefariaTargum } from './sefariaTargum'
import { memoForFile, openPooledReadonly } from './readonlyPool'
import { browseBdb } from './bdb'
import {browseGreekLexicon} from './greekLexicon'
import {hasSupplementaryBhsPassage,psalm151Location,type BhsSupplementaryResources} from './bhsSupplementary'
import type { DocumentLocation, LibraryBrowseRequest, LibraryBrowseResult, LibraryEntry } from '../../shared/types'
import { biblicalBookOrder, biblicalBookDisplayName, biblicalBookSearchValues, normalizeBookAlias, parseBiblicalReference,resolveBibleBookName } from '../../shared/biblicalBooks'
import classicalCatalogMetadata from './classicalCatalogMetadata.json'

type Row=Record<string,any>
const n=(value:unknown)=>Number(value)||0
const text=(value:unknown)=>value==null?'':String(value)
const pageOf=(request:LibraryBrowseRequest)=>({page:Math.max(1,request.page??1),pageSize:Math.min(100,Math.max(10,request.pageSize??50))})
let activeDatabasePath=''
const child=(request:LibraryBrowseRequest,level:string,parent:Record<string,string|number>):LibraryBrowseRequest=>({corpusId:request.corpusId,level,parent,page:1,pageSize:request.pageSize??50})
const result=(started:number,request:LibraryBrowseRequest,entries:LibraryEntry[],total=entries.length,hierarchy:string[]=[]):LibraryBrowseResult=>{
  // When an adapter returns the complete logical list, expose that same unit
  // as pageSize so the renderer cannot infer phantom pages from a requested
  // page size that the SQL did not actually apply.
  const paging=total===entries.length?{page:1,pageSize:Math.max(1,entries.length)}:pageOf(request)
  return {...paging,entries,total,hierarchy,queryMs:Date.now()-started}
}
const first=(db:Database.Database,sql:string,...params:any[])=>db.prepare(sql).get(...params) as Row|undefined
const all=(db:Database.Database,sql:string,...params:any[])=>db.prepare(sql).all(...params) as Row[]
const paged=(request:LibraryBrowseRequest)=>{const {page,pageSize}=pageOf(request);return {page,pageSize,offset:(page-1)*pageSize}}
const escPrefix=(value:string)=>value.replace(/[\\%_]/g,'\\$&')+'%'
const upperBound=(prefix:string)=>`${prefix}\uffff`
const docLocation=(corpusId:DocumentLocation['corpusId'],row:Row,extra:Partial<DocumentLocation>={}):DocumentLocation=>({corpusId,contextUnitId:row.context_id,tokenId:row.token_id,tokenPosition:n(row.token_position)||1,...extra})

function lineTargets(db:Database.Database,rows:Row[],kind:'ugaritic'|'dss'|'hittite'){
  const targets=new Map<number,Row>()
  if(!rows.length)return targets
  const parent=kind==='ugaritic'?'l.tablet_id':'w.document_occurrence_id',position=kind==='hittite'?'w.source_word_position':'w.word_position',lineOrder=kind==='ugaritic'?'l.position':'l.line_position'
  // One statement for the bounded inventory page, using existing occurrence/line indexes.
  const found=all(db,`SELECT j.value parent_id,(SELECT json_object('context_id',l.id,'token_id',w.id,'token_position',${position}) FROM lines l JOIN words w ON w.line_id=l.id WHERE ${parent}=j.value ORDER BY ${lineOrder},${position} LIMIT 1) target FROM json_each(?) j`,JSON.stringify(rows.map(row=>row.id)))
  for(const row of found)if(row.target)targets.set(n(row.parent_id),JSON.parse(row.target))
  return targets
}

function biblical(db:Database.Database,request:LibraryBrowseRequest,kind:'bhs'|'lxx'|'nt',started:number,supplementary:BhsSupplementaryResources={}){
  const level=request.level??'root',p=request.parent??{},query=request.query?.trim(),entries:LibraryEntry[]=[]
  const books=kind==='bhs'?memoForFile(activeDatabasePath,'bhs-books',()=>all(db,'SELECT book AS code,MIN(id) AS ord FROM words GROUP BY book ORDER BY ord')):kind==='lxx'?all(db,'SELECT code,book_order AS ord FROM books ORDER BY book_order'):all(db,'SELECT code,name,book_number AS ord FROM books ORDER BY book_number')
  const label=(r:Row)=>biblicalBookDisplayName(kind,text(r.code),text(r.name)||undefined)
  const resolveBook=(raw:string)=>{
    const cleaned=normalizeBookAlias(raw), exact=books.find(row=>biblicalBookSearchValues(kind,text(row.code),text(row.name)||undefined).some(value=>normalizeBookAlias(value)===cleaned))
    if(exact)return text(exact.code)
    const matches=books.filter(row=>biblicalBookSearchValues(kind,text(row.code),text(row.name)||undefined).some(value=>normalizeBookAlias(value).startsWith(cleaned)))
    return matches.length===1?text(matches[0].code):undefined
  }
  if(query){
    const parsed=parseBiblicalReference(query,request.currentLocation?.book),book=parsed?resolveBook(parsed.book):undefined
    if(!parsed||!book)return result(started,request,[],0,['book','chapter','verse'])
    const row=books.find(item=>text(item.code)===book)
    if(!row)return result(started,request,[],0,['book','chapter','verse'])
    if(parsed.chapter!==undefined){
      const params:unknown[]=[book,kind==='bhs'?parsed.chapter:String(parsed.chapter)],verseSql=parsed.verse!==undefined?' AND verse=?':''
      if(parsed.verse!==undefined)params.push(parsed.verse)
      const target=first(db,`SELECT ${kind==='bhs'?"book||':'||chapter||':'||verse":"verse_id"} AS context_id,id AS token_id,${kind==='bhs'?'word_number':'word_position'} AS token_position,book,chapter,verse FROM words WHERE book=? AND chapter=?${verseSql} ORDER BY CAST(verse AS INTEGER),${kind==='bhs'?'word_number':'word_position'},id LIMIT 1`,...params)
      if(target)entries.push({key:`${book}:${parsed.chapter}:${parsed.verse??''}`,label:`${label(row)} ${parsed.chapter}${parsed.verse?`:${parsed.verse}`:''}`,kind:'chapter',location:docLocation(kind,target,{book:text(target.book),chapter:target.chapter,verse:kind==='bhs'&&parsed.verse!==undefined?parsed.verse:target.verse})})
      else if(kind==='bhs'&&hasSupplementaryBhsPassage(supplementary,book,parsed.chapter,parsed.verse)){
        const location=book==='Psalmi'?psalm151Location(parsed.verse??'1',supplementary.lxx?'ps151_lxx':'ps151a_dss'):{corpusId:'bhs' as const,book,chapter:5,verse:'0',contextUnitId:'Josua:5:0',tokenId:'supplementary:dss:Josua:5:0',tokenPosition:1}
        entries.push({key:`${book}:${parsed.chapter}:${parsed.verse??''}`,label:`${label(row)} ${parsed.chapter}${parsed.verse!==undefined?`:${parsed.verse}`:''}`,kind:'chapter',location})
      }
    }else entries.push({key:book,label:label(row),subtitle:kind!=='bhs'&&book!==label(row)?book:undefined,kind:'book',child:child(request,'chapters',{book,bookLabel:label(row)})})
    return result(started,request,entries,entries.length,['book','chapter'])
  }
  if(level==='root')for(const row of books)entries.push({key:text(row.code),label:label(row),subtitle:kind!=='bhs'&&text(row.code)!==label(row)?text(row.code):undefined,kind:'book',child:child(request,'chapters',{book:row.code,bookLabel:label(row)})})
  else for(const row of all(db,'SELECT chapter,MIN(id) AS token_id,MIN(verse) AS verse FROM words WHERE book=? GROUP BY chapter ORDER BY CAST(chapter AS INTEGER)',p.book)){
    const contextId=kind==='bhs'?`${p.book}:${row.chapter}:${row.verse}`:first(db,'SELECT verse_id AS id FROM words WHERE id=?',row.token_id)?.id
    entries.push({key:text(row.chapter),label:`Chapter ${row.chapter}`,kind:'chapter',location:{corpusId:kind,book:text(p.book),chapter:row.chapter,verse:row.verse,contextUnitId:contextId,tokenId:row.token_id,tokenPosition:1}})
  }
  if(level!=='root'&&kind==='bhs'&&p.book==='Psalmi'&&hasSupplementaryBhsPassage(supplementary,'Psalmi',151)){
    entries.push({key:'151',label:'Chapter 151',subtitle:'LXX / DSS',kind:'chapter',location:psalm151Location('1',supplementary.lxx?'ps151_lxx':'ps151a_dss')})
  }
  return result(started,request,entries,entries.length,['book','chapter'])
}

// Ugaritic tablets that only ORACC has (KTU3 4.x administrative texts, 6.x inscriptions, a few letters) join the Ugarit catalog in
// KTU order, labelled without the edition mark, and open in the ORACC Reader. ORACC Ugaritic texts without a KTU number get a folder.
const OTHER_GROUP='other'
const ktuOrder=(ktu:string)=>{const [group,number]=ktu.replace(/^KTU\s*/,'').split('.');return [Number(group),parseFloat(number??'0'),ktu] as const}
const byKtu=(a:string,b:string)=>{const x=ktuOrder(a),y=ktuOrder(b);return x[0]-y[0]||x[1]-y[1]||x[2].localeCompare(y[2])}
function oraccOnlyUgaritic(db:Database.Database,oraccPath?:string){
  if(!oraccPath)return []
  try{return oraccTextsInUgaritCatalog(db.name,oraccPath)}catch(error){console.error('ORACC Ugaritic texts unavailable',error);return []}
}
function oraccUgariticEntry(oraccPath:string,item:OraccUgaritic):LibraryEntry{
  return {key:`oracc:${item.oraccId}`,label:item.ktu??item.designation,subtitle:item.ktu?`ORACC ${item.oraccId}`:`ORACC ${item.oraccId} · no KTU number`,kind:'document',location:(()=>{const target=oraccTextLocation(oraccPath,item.textId);return target?{...target,catalogCorpus:'ugaritic' as const}:undefined})()}
}
function ugaritic(db:Database.Database,request:LibraryBrowseRequest,started:number,oraccPath?:string){
  const extra=oraccOnlyUgaritic(db,oraccPath),groupOf=(ktu:string)=>ktu.replace(/^KTU\s*/,'').split('.')[0]
  const level=request.level??'root',p=request.parent??{},q=request.query?.trim().replace(/^KTU\s*/i,'')
  // "1.2:IV 1", "1.2:IV.1", "1.2 IV 1", "1.2:IV", "1.2 IV" (a bare column opens at its first line); "IV 1" uses the open tablet.
  const full=q?.match(/^(\d+\.\d+)(?:\s*:\s*|\s+)([ivxlcdm]+)(?:\s*[.:\s]\s*(\d+))?$/i),short=q?.match(/^([ivxlcdm]+)[\s:]+(\d+)$/i)
  if(full||short){
    const tablet=full?`KTU ${full[1]}`:request.currentLocation?.tablet,column=(full?.[2]??short?.[1])!.toUpperCase(),line=full?full[3]:short?.[2]
    if(!tablet)return result(started,request,[])
    const rows=all(db,`SELECT t.id,t.ktu,l.id context_id,tc.column_label,l.line_number,w.id token_id,w.word_position token_position
      FROM tablets t JOIN lines l ON l.tablet_id=t.id JOIN tablet_columns tc ON tc.id=l.tablet_column_id
      JOIN words w ON w.line_id=l.id WHERE t.ktu=? AND upper(tc.column_label)=? AND ${line===undefined?'1':'l.line_number=?'}
      AND w.id=(SELECT id FROM words WHERE line_id=l.id ORDER BY word_position,id LIMIT 1) ORDER BY l.position LIMIT ${line===undefined?1:50}`,...(line===undefined?[tablet,column]:[tablet,column,line]))
    return result(started,request,rows.map(row=>({key:String(row.context_id),label:line===undefined?`${row.ktu}:${row.column_label}`:`${row.ktu}:${row.column_label}.${row.line_number}`,kind:'document',location:docLocation('ugaritic',row,{documentId:row.id,tablet:row.ktu,column:row.column_label,line:String(row.line_number)})})),rows.length,['KTU group','tablet','column','line'])
  }
  if(q&&oraccPath){
    const canonical=`KTU ${q}`,matches=extra.filter(item=>item.ktu&&(item.ktu===canonical||item.ktu.startsWith(canonical)))
    if(matches.length){
      const rows=all(db,"SELECT id,ktu,tablet_info FROM tablets WHERE ktu=? OR ktu LIKE ? ESCAPE '\\' LIMIT 50",canonical,escPrefix(canonical)),targets=lineTargets(db,rows,'ugaritic')
      const entries=[...rows.map(row=>({ktu:text(row.ktu),entry:tabletEntry(row,targets.get(n(row.id)))})),...matches.map(item=>({ktu:item.ktu!,entry:oraccUgariticEntry(oraccPath,item)}))]
        .sort((x,y)=>(x.ktu===canonical?0:1)-(y.ktu===canonical?0:1)||byKtu(x.ktu,y.ktu)).slice(0,50).map(item=>item.entry)
      return result(started,request,entries,entries.length,['KTU group','tablet'])
    }
  }
  if(q){const canonical=`KTU ${q}`,rows=all(db,"SELECT id,ktu,tablet_info FROM tablets WHERE ktu=? OR ktu LIKE ? ESCAPE '\\' ORDER BY CASE WHEN ktu=? THEN 0 ELSE 1 END,CAST(substr(replace(ktu,'KTU ',''),instr(replace(ktu,'KTU ',''),'.')+1) AS REAL),ktu LIMIT 50",canonical,escPrefix(canonical),canonical),targets=lineTargets(db,rows,'ugaritic');return result(started,request,rows.map(row=>tabletEntry(row,targets.get(n(row.id)))),rows.length,['KTU group','tablet'])}
  if(level==='root'){
    const totals=new Map<string,number>()
    for(const row of all(db,"SELECT substr(replace(ktu,'KTU ',''),1,instr(replace(ktu,'KTU ','')||'.','.')-1) AS grp,COUNT(*) AS total FROM tablets GROUP BY grp"))totals.set(text(row.grp),n(row.total))
    for(const item of extra){const group=item.ktu?groupOf(item.ktu):OTHER_GROUP;totals.set(group,(totals.get(group)??0)+1)}
    const groups=[...totals.keys()].sort((a,b)=>(a===OTHER_GROUP?1:0)-(b===OTHER_GROUP?1:0)||Number(a)-Number(b))
    return result(started,request,groups.map(group=>({key:group,label:group===OTHER_GROUP?'Other (no KTU number)':`KTU ${group}`,subtitle:`${totals.get(group)} tablets`,kind:'group' as const,child:child(request,'tablets',{group})})),groups.length,['KTU group','tablet'])
  }
  const {pageSize,offset}=paged(request),prefix=`KTU ${p.group}.%`
  const groupExtra=oraccPath?extra.filter(item=>p.group===OTHER_GROUP?!item.ktu:item.ktu&&groupOf(item.ktu)===String(p.group)):[]
  if(!groupExtra.length){
    const total=n(first(db,'SELECT COUNT(*) total FROM tablets WHERE ktu LIKE ?',prefix)?.total)
    const rows=all(db,"SELECT id,ktu,tablet_info FROM tablets WHERE ktu LIKE ? ORDER BY CAST(substr(ktu,instr(ktu,'.')+1) AS REAL),ktu LIMIT ? OFFSET ?",prefix,pageSize,offset),targets=lineTargets(db,rows,'ugaritic')
    return result(started,request,rows.map(row=>tabletEntry(row,targets.get(n(row.id)))),total,['KTU group','tablet'])
  }
  // Ugarit tablets and ORACC-only texts, merged in KTU order (the "other" folder by designation), then paged.
  const tablets=p.group===OTHER_GROUP?[]:all(db,'SELECT id,ktu FROM tablets WHERE ktu LIKE ?',prefix)
  const merged=[...tablets.map(row=>({sort:text(row.ktu),id:n(row.id)})),...groupExtra.map(item=>({sort:item.ktu??item.designation,item}))]
    .sort((a,b)=>p.group===OTHER_GROUP?a.sort.localeCompare(b.sort):byKtu(a.sort,b.sort)),page=merged.slice(offset,offset+pageSize)
  const ids=page.flatMap(item=>'id' in item&&item.id!==undefined?[item.id]:[])
  const rows=ids.length?all(db,`SELECT id,ktu,tablet_info FROM tablets WHERE id IN (${ids.map(()=>'?').join(',')})`,...ids):[],byId=new Map(rows.map(row=>[n(row.id),row])),targets=lineTargets(db,rows,'ugaritic')
  const entries=page.map(item=>'item' in item&&item.item?oraccUgariticEntry(oraccPath!,item.item):tabletEntry(byId.get((item as {id:number}).id)!,targets.get((item as {id:number}).id)))
  return result(started,request,entries,merged.length,['KTU group','tablet'])
}
function tabletEntry(row:Row,target:Row|undefined):LibraryEntry{return {key:text(row.id),label:text(row.ktu).startsWith('KTU ')?row.ktu:`KTU ${row.ktu}`,subtitle:text(row.tablet_info)||undefined,kind:'document',metadata:{source:'CUC'},location:target?docLocation('ugaritic',target,{documentId:row.id,tablet:row.ktu}):undefined}}

export const DSS_BIBLICAL_CODES=new Set(['Gen','Ex','Lev','Num','Deut','Josh','Judg','Ruth','1Sam','2Sam','1Kgs','2Kgs','1Chr','2Chr','Ezra','Neh','Esth','Job','Ps','Prov','Eccl','Song','Lam','Jer','Ezek','Dan','Hos','Joel','Amos','Obad','Jonah','Mic','Nah','Hab','Zeph','Hag','Zech','Mal','Is','Isa'])
export function dssNonbiblicalTopic(designation:string){
  const id=designation.replace(/\s/g,'')
  if(/^1QS[ab]?$/i.test(id)||/^4Q25[5-9]$/.test(id)||/^4Q26[0-4]$/.test(id))return 'Community Rule and Related Texts'
  if(/^1QM$/i.test(id)||/^4Q49[1-6]$/.test(id))return 'War Scroll and Related Texts'
  if(/^1QHa$/i.test(id)||/^4Q42[7-9]$/.test(id)||/^4Q43[0-2]$/.test(id))return 'Thanksgiving Hymns'
  if(/^CD(?:[A-Z0-9]*)$/i.test(id)||/^4Q26[6-9]$/.test(id)||/^4Q27[0-3]$/.test(id)||/^5Q12$|^6Q15$/i.test(id))return 'Damascus Document'
  if(/^11Q(?:19|20|21)$/i.test(id)||/^4Q524$/i.test(id))return 'Temple Scroll'
  if(/^(?:\d+Q|[A-Z])p/i.test(id)||/^4Q16[1-5]$/.test(id)||/^4Q169$|^4Q17[45]$/.test(id))return 'Pesharim and Biblical Interpretation'
  if(/^4QMMT$/i.test(id)||/^4Q(?:159|251|394|395|396|397|398|399|477)$/.test(id))return 'Legal and Halakhic Texts'
  if(/^4Q(?:208|209|210|211|318|319|32\d|330)$/.test(id))return 'Calendrical and Astronomical Texts'
  if(/^1Q20$/.test(id)||/^4Q(?:19[6-9]|2[0-4]\d|551)$/.test(id))return 'Apocrypha and Pseudepigrapha'
  if(/^1Q26$/.test(id)||/^4Q(?:185|41[2-8]|42[4-6]|525)$/.test(id))return 'Wisdom and Instruction'
  if(/^4Q(?:40[0-7]|50[3-9])$/.test(id))return 'Prayer, Songs, and Liturgy'
  return 'Other Non-biblical Texts and Fragments'
}
/** DSS TF documents in Library reading order: Biblical Corpus (books in canonical order, then unassigned), then Sectarian
 * (topics alphabetically); inside a folder designations compare numbers as numbers. A biblical document belongs to the book
 * with most of its words (the same folder the breadcrumb shows). Previous/Next walk this sequence, so they stay in a folder
 * and only then continue into the next one. */
export function dssFolderSequence(databasePath:string){
  return memoForFile(databasePath,'dss-folder-sequence',()=>{
    const db=openPooledReadonly(databasePath),codes=[...DSS_BIBLICAL_CODES]
    const books=new Map<number,{book:string;n:number}>()
    for(const row of all(db,`SELECT w.document_occurrence_id occ,br.book,COUNT(*) n FROM biblical_references br JOIN words w ON w.id=br.word_id WHERE br.book IN (${codes.map(()=>'?').join(',')}) GROUP BY occ,br.book`,...codes)){const occ=n(row.occ),current=books.get(occ);if(!current||n(row.n)>current.n)books.set(occ,{book:text(row.book),n:n(row.n)})}
    const rows=all(db,"SELECT o.id,d.canonical_designation name,d.biblical_status status FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE o.corpus_id=1")
    const bookRank=(code:string)=>code==='__unassigned__'?1e6:biblicalBookOrder(resolveBibleBookName(code)??code)
    const items=rows.map(row=>{const id=n(row.id),name=text(row.name);if(row.status==='nonbiblical')return {id,name,scope:'nonbiblical' as const,folder:dssNonbiblicalTopic(name),rank:0};const book=books.get(id)?.book??'__unassigned__';return {id,name,scope:'biblical' as const,folder:book,rank:bookRank(book)}})
    return items.sort((a,b)=>(a.scope===b.scope?0:a.scope==='biblical'?-1:1)||(a.scope==='biblical'?a.rank-b.rank:a.folder.localeCompare(b.folder))||dssDesignationCompare(a.name,b.name)||a.id-b.id)
  })
}

// Occurrences that contain a word of the given book(s): one pass over biblical_references. A correlated EXISTS per occurrence
// re-joined words for every document (Library › DSS › Isaiah: 2.1 s in the app, 11.5 s in sqlite3; this form: ~10 ms).
const occurrencesWithBook=(marks:string)=>`SELECT DISTINCT w.document_occurrence_id FROM biblical_references br JOIN words w ON w.id=br.word_id WHERE br.book IN (${marks})`
function dss(db:Database.Database,request:LibraryBrowseRequest,started:number,extraDb?:Database.Database){
  const {pageSize,offset}=paged(request),level=request.level??'root',p=request.parent??{},q=request.query?.trim(),isExtra=request.corpusId==='dss_extrabiblical'
  // "CD 15:1" / "CD 15" / "1QS f1ii:3": a line (or the first line of a column / fragment) of one document, labelled like BHS chapter:verse.
  const lineQuery=q?.match(/^(.+?)\s+([^\s:]+)(?::([^\s:]+))?$/)
  if(lineQuery){
    const [,designation,unit,line]=lineQuery,duplicate=!isExtra&&/-2$/.test(designation)
    const source=duplicate?extraDb:db,name=duplicate?designation.slice(0,-2):designation
    // The main DSS DB stores unit and line separately (physical_units + line_label).
    // The three ETCBC editions in ExtraBiblical TF have no physical_units rows;
    // their complete column:line address is already stored in lines.line_label.
    const flattenedAddress=isExtra||duplicate,address=flattenedAddress?`${unit}${line?`:${line}`:''}`:undefined
    const rows=source?all(source,`SELECT o.id occurrence_id,d.id document_id,d.canonical_designation,pu.label unit_label,l.line_label,CASE WHEN pu.label IS NOT NULL THEN pu.label||':'||COALESCE(l.line_label,'') ELSE COALESCE(l.line_label,pu.label,'') END line_reference,l.id context_id,(SELECT w.id FROM words w WHERE w.line_id=l.id ORDER BY w.word_position LIMIT 1) token_id FROM document_occurrences o JOIN documents d ON d.id=o.document_id JOIN corpora c ON c.id=o.corpus_id JOIN lines l ON l.document_occurrence_id=o.id LEFT JOIN physical_units pu ON pu.id=l.physical_unit_id WHERE d.canonical_designation=? COLLATE NOCASE AND c.corpus_name=? AND ${flattenedAddress?'l.line_label=? COLLATE NOCASE':`pu.label=? COLLATE NOCASE ${line?'AND l.line_label=? COLLATE NOCASE':''}`} ORDER BY o.id,l.line_position LIMIT 1`,name,isExtra||duplicate?'ExtraBiblical TF':'DSS TF',...(flattenedAddress?[address]:[unit,...(line?[line]:[])])):[ ]
    if(rows.length){
      const r=rows[0],corpusId=isExtra||duplicate?'dss_extrabiblical' as const:'dss' as const,label=`${text(r.canonical_designation)}${duplicate?'-2':''} ${text(r.line_reference)}`
      const entries:LibraryEntry[]=[{key:`line:${r.context_id}`,label,kind:'document',location:docLocation(corpusId,{...r,token_position:1},{documentOccurrenceId:n(r.occurrence_id),...(corpusId==='dss_extrabiblical'?{documentId:n(r.document_id)}:{})})}]
      return result(started,request,entries,1,['DSS line','line'])
    }
  }
  // ETCBC duplicates of the three sectarian scrolls: only the Sectarian count, topics and document pages use them
  const needsDuplicates=!isExtra&&!q&&(level==='root'||level==='nonbiblical-topics'||(level==='documents'&&p.scope==='nonbiblical'))
  const duplicateRows=extraDb&&needsDuplicates?all(extraDb,`SELECT o.id,d.id document_id,d.canonical_designation,d.cave,d.biblical_status,d.primary_language,c.corpus_name FROM document_occurrences o JOIN documents d ON d.id=o.document_id JOIN corpora c ON c.id=o.corpus_id WHERE c.corpus_name='ExtraBiblical TF' AND d.canonical_designation IN ${DSS_SECTARIAN_SQL} ORDER BY d.canonical_designation,o.id`):[]
  // The three ETCBC parallel editions stay under Sectarian with -2 labels,
  // while their full source corpus remains available in the separate volume.
  if(level==='root'&&!q&&!isExtra){
    const biblicalCount=n(first(db,"SELECT COUNT(*) total FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE o.corpus_id=1 AND d.biblical_status IN ('biblical','mixed')")?.total)
    const nonbiblicalCount=n(first(db,"SELECT COUNT(*) total FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE o.corpus_id=1 AND d.biblical_status='nonbiblical'")?.total)+duplicateRows.length
    const entries:LibraryEntry[]=[
      {key:'biblical',label:'Biblical Corpus',subtitle:`${biblicalCount} documents`,kind:'group',child:child(request,'biblical-books',{scope:'biblical'})},
      {key:'nonbiblical',label:'Sectarian',subtitle:`${nonbiblicalCount} documents`,kind:'group',child:child(request,'nonbiblical-topics',{scope:'nonbiblical'})}
    ]
    return result(started,request,entries,entries.length,['Biblical corpus','Sectarian','Book / topic','document'])
  }
  if(level==='biblical-books'){
    // Aggregates every biblical word reference (~0.2 s); the per-book counts only change with the file.
    const rows=memoForFile(db.name,'dss-biblical-book-counts',()=>all(db,"SELECT br.book,COUNT(DISTINCT o.id) documents FROM document_occurrences o JOIN documents d ON d.id=o.document_id JOIN words w ON w.document_occurrence_id=o.id JOIN biblical_references br ON br.word_id=w.id WHERE o.corpus_id=1 AND d.biblical_status IN ('biblical','mixed') GROUP BY br.book"))
      .filter(row=>DSS_BIBLICAL_CODES.has(text(row.book)))
      .sort((a,b)=>biblicalBookOrder(resolveBibleBookName(text(a.book))??text(a.book))-biblicalBookOrder(resolveBibleBookName(text(b.book))??text(b.book)))
    const entries:LibraryEntry[]=rows.map(row=>{const book=text(row.book),label=resolveBibleBookName(book)??biblicalBookDisplayName('bhs',book);return {key:book,label,subtitle:`${row.documents} documents`,kind:'book',child:child(request,'documents',{scope:'biblical',bookCode:book})}})
    const bibleCodes=[...DSS_BIBLICAL_CODES],marks=bibleCodes.map(()=>'?').join(','),unassigned=n(first(db,`SELECT COUNT(*) total FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE o.corpus_id=1 AND d.biblical_status IN ('biblical','mixed') AND o.id NOT IN (${occurrencesWithBook(marks)})`,...bibleCodes)?.total)
    if(unassigned)entries.push({key:'__unassigned__',label:'Unassigned / Multi-book Fragments',subtitle:`${unassigned} documents`,kind:'book',child:child(request,'documents',{scope:'biblical',bookCode:'__unassigned__'})})
    return result(started,request,entries,entries.length,['Biblical corpus','book','document'])
  }
  if(level==='nonbiblical-topics'){
    const rows=[...all(db,"SELECT d.canonical_designation FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE o.corpus_id=1 AND d.biblical_status='nonbiblical'"),...duplicateRows.map(row=>({canonical_designation:row.canonical_designation}))]
    const counts=new Map<string,number>();for(const row of rows){const topic=dssNonbiblicalTopic(text(row.canonical_designation));counts.set(topic,(counts.get(topic)??0)+1)}
    const entries=[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([topic,count])=>({key:topic,label:topic,subtitle:`${count} documents`,kind:'group' as const,child:child(request,'documents',{scope:'nonbiblical',topic})}))
    return result(started,request,entries,entries.length,['Sectarian','topic','document'])
  }
  const where:string[]=[],params:any[]=[]
  if(isExtra){where.push("c.corpus_name='ExtraBiblical TF'");where.push(`d.canonical_designation NOT IN ${DSS_SECTARIAN_SQL}`)}
  else if(level==='documents'){
    if(p.scope==='biblical')where.push("c.corpus_name='DSS TF' AND d.biblical_status IN ('biblical','mixed')")
    else if(p.scope==='nonbiblical')where.push(`((c.corpus_name='DSS TF' AND d.biblical_status='nonbiblical') OR (c.corpus_name='ExtraBiblical TF' AND d.canonical_designation IN ${DSS_SECTARIAN_SQL}))`)
    else if(p.scope) {where.push('c.corpus_name=?');params.push(p.scope)}
    if(p.bookCode==='__unassigned__'){
      const bibleCodes=[...DSS_BIBLICAL_CODES]
      where.push(`o.id NOT IN (${occurrencesWithBook(bibleCodes.map(()=>'?').join(','))})`);params.push(...bibleCodes)
    }else if(p.bookCode){where.push(`o.id IN (${occurrencesWithBook('?')})`);params.push(p.bookCode)}
  }else if(p.scope){where.push('c.corpus_name=?');params.push(p.scope)}
  if(q){where.push('(d.canonical_designation=? OR d.canonical_designation LIKE ? ESCAPE \'\\\')');params.push(q,escPrefix(q))}
  const base=`SELECT o.id,d.id document_id,d.canonical_designation,d.cave,d.biblical_status,d.primary_language,c.corpus_name FROM document_occurrences o JOIN documents d ON d.id=o.document_id JOIN corpora c ON c.id=o.corpus_id WHERE ${where.length?where.join(' AND '):'1=1'} ORDER BY d.canonical_designation,o.id`
  let rows=all(db,base,...params).sort((a,b)=>dssDesignationCompare(text(a.canonical_designation),text(b.canonical_designation))||n(a.id)-n(b.id))
  let extraRows:Row[]=[]
  if(!isExtra&&extraDb&&level==='documents'&&p.scope==='nonbiblical')extraRows=duplicateRows
  extraRows=[...extraRows].sort((a,b)=>dssDesignationCompare(text(a.canonical_designation),text(b.canonical_designation))||n(a.id)-n(b.id))
  if(p.topic)rows=rows.filter(row=>dssNonbiblicalTopic(text(row.canonical_designation))===p.topic)
  if(p.topic)extraRows=extraRows.filter(row=>dssNonbiblicalTopic(text(row.canonical_designation))===p.topic)
  const total=rows.length+extraRows.length
  const pageRows=rows.slice(offset,offset+pageSize),extraStart=Math.max(0,offset-rows.length),extraPage=offset+pageSize<=rows.length?[]:extraRows.slice(extraStart,extraStart+Math.max(0,offset+pageSize-Math.max(offset,rows.length)))
  const targets=lineTargets(db,pageRows,'dss'),extraTargets=extraDb?lineTargets(extraDb,extraPage,'dss'):new Map<number,Row>()
  const entries=pageRows.map(r=>{const target=targets.get(n(r.id)),baseLabel=text(r.canonical_designation),label=r.corpus_name==='ExtraBiblical TF'&&isDssSectarianDuplicate(baseLabel)?`${baseLabel}-2`:baseLabel;return {key:text(r.id),label,subtitle:[r.cave,r.primary_language].filter(Boolean).join(' · ')||undefined,kind:'document' as const,metadata:{cave:r.cave,scope:r.corpus_name,biblicalStatus:r.biblical_status},location:target?docLocation(isExtra?'dss_extrabiblical':'dss',target,{documentOccurrenceId:r.id,...(isExtra?{documentId:r.document_id}:{})}):undefined}})
  entries.push(...extraPage.map(r=>{const target=extraTargets.get(n(r.id)),baseLabel=text(r.canonical_designation);return {key:`extra:${r.id}`,label:`${baseLabel}-2`,subtitle:[r.cave,r.primary_language].filter(Boolean).join(' · ')||undefined,kind:'document' as const,metadata:{cave:r.cave,scope:r.corpus_name,biblicalStatus:r.biblical_status},location:target?docLocation('dss_extrabiblical',target,{documentId:r.document_id,documentOccurrenceId:r.id}):undefined}}))
  return result(started,request,entries,total,isExtra?['Inscriptions of Israel','document']:q?['DSS document search','document']:['corpus','book / topic','document'])
}

function oraccSearchDocumentEntries(db:Database.Database,rows:Row[]):LibraryEntry[]{const targets=oraccTargets(db,rows.map(row=>row.id)),groups=new Map<string,Row[]>();for(const row of rows)groups.set(row.oracc_id,[...(groups.get(row.oracc_id)??[]),row]);const translated=oraccTranslatedTextIds(db.name,[...groups.values()].filter(group=>group.length>1).flatMap(group=>group.map(row=>n(row.id))));const entries=[...groups.values()].slice(0,20).map(group=>{const chosen=chooseOraccRepresentative(group,targets,translated),entry=oraccEntry(chosen,targets.get(n(chosen.id))),available=[...new Set(group.map(r=>[r.project,r.subproject].filter(Boolean).join(' / ')))];entry.subtitle=[oraccDocumentTitle(text(chosen.oracc_id),text(chosen.designation)).subtitle,`Available in: ${available.join(', ')}`,chosen.period,chosen.language].filter(Boolean).join(' · ');entry.metadata={...entry.metadata,occurrences:available};return entry});return entries}

/** Folder counts describe unique openable documents, not package rows or
 * editions. Cache the indexed inventory counts until the external DB changes. */
function oraccDocumentCounts(db:Database.Database){
  return memoForFile(db.name,'oracc-document-counts-v1',()=>{
    const readable='EXISTS(SELECT 1 FROM words w INDEXED BY idx_words_text_id WHERE w.text_id=t.id)'
    const projectIds=new Map<string,Set<string>>(),packages=new Map<number,number>(),allIds=new Set<string>()
    // One indexed inventory pass supplies all three levels, rather than
    // rescanning texts once each for package, project and global counts.
    for(const row of db.prepare(`SELECT p.id,p.project,json_group_array(DISTINCT t.oracc_id) documents FROM texts t JOIN projects p ON p.id=t.project_id WHERE ${readable} GROUP BY p.id`).iterate() as Iterable<Row>){
      const ids=JSON.parse(text(row.documents)) as string[],set=projectIds.get(text(row.project))??new Set<string>()
      packages.set(n(row.id),ids.length);projectIds.set(text(row.project),set)
      for(const id of ids){set.add(id);allIds.add(id)}
    }
    if(first(db,"SELECT 1 FROM sqlite_master WHERE type='table' AND name='atf_occurrences'")){
      const cdli=projectIds.get('cdli')??new Set<string>();projectIds.set('cdli',cdli)
      for(const row of db.prepare('SELECT DISTINCT p_id FROM atf_occurrences WHERE has_transliteration_content=1').iterate() as Iterable<Row>){cdli.add(text(row.p_id));allIds.add(text(row.p_id))}
    }
    const project=new Map([...projectIds].map(([key,ids])=>[key,ids.size])),total=allIds.size
    return {project,packages,total}
  })
}

function oracc(db:Database.Database,request:LibraryBrowseRequest,started:number){
  const {pageSize,offset}=paged(request),level=request.level??'root',p=request.parent??{},q=request.query?.trim(),f=request.filters??{}
  if(q){
    const idLike=/^[PQX]\d*$/i.test(q),normalized=q.toUpperCase(),fullId=/^[PQX]\d{6}$/.test(normalized)
    let rows:Row[]=[]
    if(idLike){
      if(normalized.length<2)return result(started,request,[],0,['project','package','document'])
      const candidates=fullId?all(db,'SELECT oracc_id FROM texts INDEXED BY idx_texts_oracc_id WHERE oracc_id=? GROUP BY oracc_id LIMIT 20',normalized):all(db,'SELECT oracc_id FROM texts INDEXED BY idx_texts_oracc_id WHERE oracc_id>=? AND oracc_id<? GROUP BY oracc_id ORDER BY oracc_id LIMIT 20',normalized,upperBound(normalized))
      const ids=candidates.map(row=>row.oracc_id)
      if(ids.length)rows=all(db,`SELECT t.id,t.oracc_id,t.designation,t.period,t.language,p.project,p.subproject FROM texts t INDEXED BY idx_texts_oracc_id JOIN projects p ON p.id=t.project_id WHERE t.oracc_id IN (${ids.map(()=>'?').join(',')}) ORDER BY t.oracc_id,CASE WHEN p.project='rinap' AND p.subproject='rinap4' THEN 0 WHEN p.project='rinap' THEN 1 ELSE 2 END,t.id LIMIT 200`,...ids)
    }else{
      const lower=q.toLocaleLowerCase(),upper=upperBound(lower),namedProjects=oraccProjectCodesForName(q)
      const projects=all(db,`SELECT DISTINCT p.id,p.project,p.subproject,p.project_path,p.project_name,
        (SELECT COUNT(*) FROM texts t INDEXED BY idx_texts_project_id WHERE t.project_id=p.id) AS document_count
        FROM projects p
        WHERE p.id IN (
          SELECT id FROM projects INDEXED BY idx_projects_project WHERE project>=? AND project<?
          UNION SELECT id FROM projects WHERE subproject>=? AND subproject<?
          UNION SELECT id FROM projects WHERE project_name LIKE ? ESCAPE '\\'
          ${namedProjects.length?`UNION SELECT id FROM projects WHERE project IN (${namedProjects.map(()=>'?').join(',')})`:''}
        )
        ORDER BY CASE WHEN lower(p.project)=? OR lower(COALESCE(p.subproject,''))=? THEN 0 ELSE 1 END,p.project,p.subproject
        LIMIT 30`,lower,upper,lower,upper,`%${q.replace(/[\\%_]/g,'\\$&')}%`,...namedProjects,lower,lower)
      const entries=projects.map(row=>({
        key:`project:${row.id}`,
        label:oraccPackageLabel(row.project,row.subproject,row.project_name),
        subtitle:[row.project_name,row.project_path,`${row.document_count} documents`].filter(Boolean).join(' · '),
        kind:'group' as const,
        metadata:{project:row.project,package:row.subproject,queryMode:'project_package'},
        child:row.subproject?child(request,'documents',{project:row.project,subproject:row.subproject,projectId:row.id}):child(request,'packages',{project:row.project})
      }))
      // ORACC names Ugaritic tablets "KTU3 2.15" (KTU, 3rd edition); "KTU 2.15" finds them too. Only the edition mark before a space is
      // dropped, so "KTU 3.15" (volume 3) is not confused with it.
      const designation=q.replace(/^ktu3(?=\s)/i,'ktu').replace(/[\s.]+/g,'').toLowerCase(),key="replace(replace(replace(lower(t.designation),'ktu3 ','ktu '),' ',''),'.','')"
      const documents=designation.length<2?[]:oraccSearchDocumentEntries(db,all(db,`SELECT t.id,t.oracc_id,t.designation,t.period,t.language,p.project,p.subproject FROM texts t JOIN projects p ON p.id=t.project_id WHERE ${key} LIKE ? ESCAPE '\\' ORDER BY CASE WHEN ${key}=? THEN 0 ELSE 1 END,t.oracc_id,t.id LIMIT 200`,`${designation.replace(/[\\%_]/g,'\\$&')}%`,designation))
      return result(started,request,[...entries,...documents],entries.length+documents.length,['project','package','document'])
    }
    const entries=oraccSearchDocumentEntries(db,rows);return result(started,request,entries,entries.length,['project','package','document'])
  }
  const hasCdli=Boolean(first(db,"SELECT 1 present FROM sqlite_master WHERE type='table' AND name='atf_occurrences'"))
  if(level==='cdli-documents'||((level==='packages'||level==='documents')&&p.project==='cdli')){
    const count=n(first(db,"SELECT COUNT(*) total FROM texts t JOIN projects p ON p.id=t.project_id WHERE p.project='cdli'")?.total),rows=all(db,"SELECT t.id,t.oracc_id,t.designation,t.period,t.language,p.project,p.subproject FROM texts t JOIN projects p ON p.id=t.project_id WHERE p.project='cdli' ORDER BY t.oracc_id,t.id LIMIT ? OFFSET ?",pageSize,offset),targets=oraccTargets(db,rows.map(r=>r.id)),entries=rows.map(r=>oraccEntry(r,targets.get(n(r.id))))
    const extra=hasCdli?flatCdli(db,request,started,Math.max(0,offset-count),pageSize-entries.length):undefined
    return {...result(started,request,[...entries,...(extra?.entries??[])],count+(extra?.total??0),['project','document']),documentCount:oraccDocumentCounts(db).project.get('cdli')??0}
  }
  if(level==='root'){const counts=oraccDocumentCounts(db),rows=all(db,"SELECT project,COUNT(*) packages,MIN(id) projectId,MIN(COALESCE(subproject,'')) subproject FROM projects GROUP BY project ORDER BY project"),entries:LibraryEntry[]=rows.map(r=>({key:r.project,label:oraccProjectLabel(r.project),subtitle:`${counts.project.get(text(r.project))??0} documents`,kind:'group',child:child(request,r.project==='cdli'?'cdli-documents':n(r.packages)===1?'documents':'packages',{project:r.project,...(n(r.packages)===1?{projectId:r.projectId,subproject:r.subproject}: {})})}));if(hasCdli&&!rows.some(r=>r.project==='cdli'))entries.push({key:'cdli',label:oraccProjectLabel('cdli'),subtitle:`${counts.project.get('cdli')??0} documents`,kind:'group',child:child(request,'cdli-documents',{project:'cdli'})});return {...result(started,request,entries,entries.length,['project','document']),documentCount:counts.total}}
  if(level==='packages'){const rows=all(db,'SELECT id,project,subproject,project_name FROM projects WHERE project=? ORDER BY COALESCE(subproject,project)',p.project);if(rows.length===1)return oracc(db,{...request,level:'documents',parent:{...p,projectId:rows[0].id,subproject:rows[0].subproject||''}},started);return {...result(started,request,rows.map(r=>({key:text(r.id),label:oraccPackageLabel(r.project,r.subproject,r.project_name),subtitle:`${oraccDocumentCounts(db).packages.get(n(r.id))??0} documents`,kind:'group',child:child(request,'documents',{project:r.project,subproject:r.subproject||'',projectId:r.id})})),rows.length,['project','package','document']),documentCount:oraccDocumentCounts(db).project.get(text(p.project))??0}}
  const where=['t.project_id=?'],params:any[]=[p.projectId];if(f.language){where.push('t.language=?');params.push(f.language)}if(f.period){where.push('t.period=?');params.push(f.period)}
  const total=n(first(db,`SELECT COUNT(*) total FROM texts t WHERE ${where.join(' AND ')}`,...params)?.total),rows=all(db,`SELECT t.id,t.oracc_id,t.designation,t.period,t.language,p.project,p.subproject FROM texts t JOIN projects p ON p.id=t.project_id WHERE ${where.join(' AND ')} ORDER BY t.oracc_id LIMIT ? OFFSET ?`,...params,pageSize,offset)
  const documentCount=f.language||f.period?n(first(db,`SELECT COUNT(DISTINCT t.oracc_id) total FROM texts t WHERE ${where.join(' AND ')} AND EXISTS(SELECT 1 FROM words w INDEXED BY idx_words_text_id WHERE w.text_id=t.id)`,...params)?.total):oraccDocumentCounts(db).packages.get(n(p.projectId))??0
  const targets=oraccTargets(db,rows.map(row=>row.id));return {...result(started,request,rows.map(r=>oraccEntry(r,targets.get(n(r.id)))),total,['project','package','document']),documentCount}
}
function oraccTargets(db:Database.Database,textIds:number[]){const targets=new Map<number,Row>();if(!textIds.length)return targets;const marks=textIds.map(()=>'?').join(','),rows=all(db,`WITH ranked AS (SELECT w.text_id,w.line_id AS context_id,w.id AS token_id,w.line_token_order AS token_position,ROW_NUMBER() OVER(PARTITION BY w.text_id ORDER BY l.line_order,w.line_token_order,w.id) AS rank FROM words w INDEXED BY idx_words_text_id JOIN lines l ON l.id=w.line_id WHERE w.text_id IN (${marks})) SELECT text_id,context_id,token_id,token_position FROM ranked WHERE rank=1`,...textIds);for(const row of rows)targets.set(n(row.text_id),row);return targets}
export function chooseOraccRepresentative(group:Row[],targets:Map<number,Row>,translated:Set<number>=new Set()):Row{const chosen=group.find(row=>targets.has(n(row.id))&&translated.has(n(row.id)))??group.find(row=>targets.has(n(row.id)))??group[0];if(!chosen)throw new Error('ORACC representative group is empty');return chosen}
function oraccEntry(row:Row,target?:Row):LibraryEntry{const heading=oraccDocumentTitle(text(row.oracc_id),text(row.designation));return {key:text(row.id),label:heading.title,subtitle:[heading.subtitle,oraccProjectLabel(row.project),row.subproject,row.period,row.language].filter(Boolean).join(' · '),kind:'document',metadata:{designation:row.designation,project:row.project,package:row.subproject,period:row.period,language:row.language},location:target?docLocation('oracc',target,{documentId:row.id}):undefined}}

function cdliTargets(db:Database.Database,occurrenceIds:number[]){const targets=new Map<number,Row>();if(!occurrenceIds.length)return targets;const marks=occurrenceIds.map(()=>'?').join(',');for(const row of all(db,`WITH ranked AS (SELECT l.occurrence_id,l.line_id context_id,COALESCE(su.search_unit_id,l.line_id) token_id,COALESCE(su.unit_order,1) token_position,ROW_NUMBER() OVER(PARTITION BY l.occurrence_id ORDER BY l.line_order,su.unit_order) rank FROM transliteration_lines l LEFT JOIN search_units su ON su.line_id=l.line_id WHERE l.has_text=1 AND l.occurrence_id IN (${marks})) SELECT occurrence_id,context_id,token_id,token_position FROM ranked WHERE rank=1`,...occurrenceIds))targets.set(n(row.occurrence_id),row);return targets}
function cdliEntry(row:Row,target?:Row):LibraryEntry{return {key:row.occurrence_id?`occ:${row.occurrence_id}`:`cat:${row.catalogue_id}`,label:row.p_id||row.designation||row.museum_no||`Catalogue ${row.catalogue_id}`,subtitle:[row.header_designation||row.designation,row.museum_no,row.period,row.provenience,row.genre,row.occurrence_id?`occurrence ${row.p_occurrence_ordinal??1}`:'catalogue only',!target&&'No transliteration available'].filter(Boolean).join(' · '),kind:'document',metadata:{occurrenceId:row.occurrence_id,period:row.period,provenience:row.provenience,genre:row.genre,language:row.language,collection:row.collection,contentStatus:row.content_status},location:target?docLocation('cdli',target,{documentId:row.p_id,documentOccurrenceId:n(row.occurrence_id)}):undefined}}
function flatCdli(db:Database.Database,request:LibraryBrowseRequest,started:number,offset=paged(request).offset,limit=paged(request).pageSize){
  const total=n(first(db,'SELECT COUNT(*) total FROM catalogue c LEFT JOIN atf_occurrences o ON o.catalogue_id=c.catalogue_id')?.total)
  const rows=limit>0?all(db,'SELECT o.occurrence_id,o.p_id,o.p_occurrence_ordinal,o.header_designation,o.content_status,c.catalogue_id,c.p_id,c.designation,c.museum_no,c.period,c.provenience,c.genre,c.language,c.collection FROM catalogue c LEFT JOIN atf_occurrences o ON o.catalogue_id=c.catalogue_id ORDER BY c.p_id,o.p_occurrence_ordinal LIMIT ? OFFSET ?',limit,offset):[]
  const targets=cdliTargets(db,rows.filter(r=>r.occurrence_id).map(r=>n(r.occurrence_id)));return result(started,request,rows.map(r=>cdliEntry(r,targets.get(n(r.occurrence_id)))),total,['document'])
}
function cdli(db:Database.Database,request:LibraryBrowseRequest,started:number){
  const q=request.query?.trim(),hierarchy=['document']
  if(q){const value=q.normalize('NFC'),upper=upperBound(value),isPid=/^P\d*$/i.test(value);let rows:Row[]
    if(isPid){rows=all(db,`SELECT o.occurrence_id,o.p_id,o.p_occurrence_ordinal,o.header_designation,o.content_status,c.catalogue_id,c.designation,c.museum_no,c.period,c.provenience,c.genre,c.language,c.collection FROM atf_occurrences o INDEXED BY idx_occurrence_pid LEFT JOIN catalogue c ON c.catalogue_id=o.catalogue_id WHERE o.p_id>=? AND o.p_id<? ORDER BY o.p_id,o.p_occurrence_ordinal LIMIT 30`,value.toUpperCase(),upper.toUpperCase());if(rows.length<30){const present=new Set(rows.map(row=>text(row.p_id)));for(const catalogue of all(db,'SELECT catalogue_id,p_id,designation,museum_no,period,provenience,genre,language,collection FROM catalogue WHERE p_id>=? AND p_id<? ORDER BY p_id LIMIT 30',value.toUpperCase(),upper.toUpperCase()))if(!present.has(text(catalogue.p_id)))rows.push(catalogue)}}
    else {const search=value.toLocaleLowerCase(),searchUpper=upperBound(search);rows=all(db,`SELECT o.occurrence_id,o.p_id,o.p_occurrence_ordinal,o.header_designation,o.content_status,c.catalogue_id,c.designation,c.museum_no,c.period,c.provenience,c.genre,c.language,c.collection FROM catalogue c JOIN atf_occurrences o ON o.catalogue_id=c.catalogue_id WHERE c.catalogue_id IN (SELECT catalogue_id FROM catalogue INDEXED BY idx_catalogue_designation_search WHERE designation_search>=? AND designation_search<? UNION SELECT catalogue_id FROM catalogue INDEXED BY idx_catalogue_museum_search WHERE museum_no_search>=? AND museum_no_search<?) ORDER BY o.p_id,o.p_occurrence_ordinal LIMIT 30`,search,searchUpper,search,searchUpper)}
    const targets=cdliTargets(db,rows.map(r=>n(r.occurrence_id)));return result(started,request,rows.map(r=>cdliEntry(r,targets.get(n(r.occurrence_id)))),rows.length,hierarchy)}
  return flatCdli(db,request,started)
}

// CTH numbers and tablet signatures sort numerically (CTH 2 before CTH 10; KUB 9.4 before KUB 9.31).
const naturalOrder=new Intl.Collator('en',{numeric:true,sensitivity:'base'}).compare
function hittite(db:Database.Database,request:LibraryBrowseRequest,started:number){
  const {pageSize,offset}=paged(request),level=request.level??'root',p=request.parent??{},q=request.query?.trim()
  if(level==='root'&&!q){
    const groups=memoForFile(db.name,'hittite-cth-groups-natural',()=>all(db,"SELECT COALESCE(NULLIF(cth_number,''),'Unclassified') cth,COUNT(*) total FROM document_occurrences GROUP BY cth").sort((a,b)=>(a.cth==='Unclassified'?1:0)-(b.cth==='Unclassified'?1:0)||naturalOrder(text(a.cth),text(b.cth))))
    return result(started,request,groups.slice(offset,offset+pageSize).map(r=>({key:r.cth,label:r.cth==='Unclassified'?r.cth:`CTH ${r.cth}`,subtitle:`${r.total} documents`,kind:'group',child:child(request,'documents',{cth:r.cth})})),groups.length,['CTH','document'])
  }
  const where=q?"(o.cth_number=? OR o.cth_number LIKE ? ESCAPE '\\' OR d.canonical_document_id=? OR d.canonical_document_id LIKE ? ESCAPE '\\')":p.cth==='Unclassified'?"COALESCE(o.cth_number,'')=''":'o.cth_number=?',params=q?[q.replace(/^CTH\s*/i,''),escPrefix(q.replace(/^CTH\s*/i,'')),q,escPrefix(q)]:p.cth==='Unclassified'?[]:[p.cth]
  const ordered=all(db,`SELECT o.id,o.cth_number,o.document_language,d.canonical_document_id FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE ${where}`,...params).sort((a,b)=>naturalOrder(text(a.canonical_document_id),text(b.canonical_document_id))||n(a.id)-n(b.id))
  const rows=ordered.slice(offset,offset+pageSize),targets=lineTargets(db,rows,'hittite')
  return result(started,request,rows.map(r=>{const target=targets.get(n(r.id));return {key:text(r.id),label:r.canonical_document_id,subtitle:[r.cth_number&&`CTH ${r.cth_number}`,r.document_language].filter(Boolean).join(' · '),kind:'document',location:target?docLocation('hittite',target,{documentOccurrenceId:r.id}):undefined}}),ordered.length,['CTH','document'])
}

type EgyptianCatalogueDocument={id:number;canonical_document_id:string;title:string;primary_language:string|null;corpus_name:string;source_corpus:string|null;date_label:string|null;not_before:number|null;not_after:number|null;era:string;genre:string}
const EGYPTIAN_ERAS=[
  {key:'early',label:'Predynastic & Early Dynastic',before:-2686},
  {key:'old-kingdom',label:'Old Kingdom & First Intermediate Period',before:-2055},
  {key:'middle-kingdom',label:'Middle Kingdom & Second Intermediate Period',before:-1550},
  {key:'new-kingdom',label:'New Kingdom',before:-1069},
  {key:'third-intermediate',label:'Third Intermediate Period',before:-664},
  {key:'late-period',label:'Late Period',before:-332},
  {key:'ptolemaic',label:'Ptolemaic Period',before:-30},
  {key:'roman',label:'Roman Period',before:396},
  {key:'undated',label:'Undated / uncertain',before:Number.POSITIVE_INFINITY}
] as const
const EGYPTIAN_GENRES:Record<string,{key:string;label:string}>={
  bbawpyramidentexte:{key:'funerary',label:'Funerary & mortuary texts'},tb:{key:'funerary',label:'Funerary & mortuary texts'},bbawtotenlit:{key:'funerary',label:'Funerary & mortuary texts'},bbawgraeberspzt:{key:'funerary',label:'Funerary & mortuary texts'},
  bbawgrabinschriften:{key:'inscriptions',label:'Inscriptions & monuments'},bbawfelsinschriften:{key:'inscriptions',label:'Inscriptions & monuments'},tuebingerstelen:{key:'inscriptions',label:'Inscriptions & monuments'},bbawhistbiospzt:{key:'inscriptions',label:'Inscriptions & monuments'},bbawramessiden:{key:'inscriptions',label:'Inscriptions & monuments'},
  bbawarchive:{key:'administrative',label:'Administrative & archival texts'},
  bbawbriefe:{key:'letters',label:'Letters & correspondence'},bbawamarna:{key:'letters',label:'Letters & correspondence'},
  sawlit:{key:'literary',label:'Literature & instruction'},sawmedizin:{key:'medical',label:'Medical texts'},bbawtempelbib:{key:'temple',label:'Temple & ritual texts'},
  smaek:{key:'other',label:'Other / source collection'},'UD Egyptian-PC':{key:'funerary',label:'Funerary & mortuary texts'}
}
function egyptianEra(year:number|undefined){if(year===undefined)return EGYPTIAN_ERAS.at(-1)!;return EGYPTIAN_ERAS.find(era=>year<era.before)??EGYPTIAN_ERAS.at(-1)!}
function egyptianGenre(sourceCorpus:string|null,corpusName:string){return EGYPTIAN_GENRES[sourceCorpus??'']??EGYPTIAN_GENRES[corpusName]??{key:'other',label:'Genre not classified'}}
let egyptianCacheDirectory: string | undefined
export function setEgyptianCacheDirectory(directory:string) {
  egyptianCacheDirectory = directory
}

function catalogueStamp(file:string) {
  const stat = statSync(file, {bigint:true})
  return [file, stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':')
}

function egyptianCatalogue(db:Database.Database){
  const version='egyptian-library-period-genre-v2'
  return memoForFile(db.name,version,()=>{
    const directory=egyptianCacheDirectory
    if (!directory) return buildEgyptianCatalogue(db)
    const file=join(directory,'egyptian.json')
    const stamp=version+catalogueStamp(db.name)
    const digest=(body:string)=>createHash('sha256').update(stamp).update(body).digest('hex')
    try {
      const data=readFileSync(file,'utf8')
      const body=data.slice(65)
      if (data.slice(0,64)===digest(body)) return JSON.parse(body) as ReturnType<typeof buildEgyptianCatalogue>
    } catch {
      // Missing or damaged cache. Rebuild from the read-only corpus.
    }
    const rows=buildEgyptianCatalogue(db)
    const temporary=file+'.'+randomUUID()
    try {
      if (version+catalogueStamp(db.name)!==stamp) return rows
      mkdirSync(directory,{recursive:true})
      const body=JSON.stringify(rows)
      writeFileSync(temporary,digest(body)+'\n'+body,{mode:0o600})
      renameSync(temporary,file)
    } catch {
      try { unlinkSync(temporary) } catch { /* no temporary file */ }
    }
    return rows
  })
}

function buildEgyptianCatalogue(db:Database.Database){
    const rows=all(db,`WITH dates AS (
        SELECT document_occurrence_id,MIN(not_before) not_before,MAX(not_after) not_after,
          MIN(date_label) date_label
        FROM document_dates GROUP BY document_occurrence_id
      )
      -- Every document's sentences share one AES source collection, so its first tagged sentence names it
      -- (an indexed lookup per document instead of reading the JSON of all 105k sentences: 1.5 s → 0.3 s on first open).
      SELECT o.id,d.canonical_document_id,d.title,d.primary_language,c.corpus_name,
        (SELECT json_extract(s.raw_data_json,'$.corpus') FROM sentence_occurrences s WHERE s.document_occurrence_id=o.id AND s.raw_data_json IS NOT NULL AND json_valid(s.raw_data_json) AND json_type(s.raw_data_json,'$.corpus')='text' LIMIT 1) source_corpus,
        dt.date_label,dt.not_before,dt.not_after
      FROM document_occurrences o JOIN documents d ON d.id=o.document_id JOIN corpora c ON c.id=o.corpus_id
      LEFT JOIN dates dt ON dt.document_occurrence_id=o.id
      ORDER BY d.canonical_document_id`)
    return rows.map(row=>{
      const lo=row.not_before==null?undefined:Number(row.not_before),hi=row.not_after==null?undefined:Number(row.not_after)
      const midpoint=lo!==undefined&&hi!==undefined?(lo+hi)/2:lo??hi
      const era=egyptianEra(midpoint),genre=egyptianGenre(row.source_corpus==null?null:text(row.source_corpus),text(row.corpus_name))
      return {...row,id:n(row.id),canonical_document_id:text(row.canonical_document_id),title:text(row.title),corpus_name:text(row.corpus_name),source_corpus:row.source_corpus==null?null:text(row.source_corpus),date_label:row.date_label==null?null:text(row.date_label),not_before:lo??null,not_after:hi??null,era:era.key,genre:genre.key,genreLabel:genre.label} as EgyptianCatalogueDocument&{genreLabel:string}
    })
}
/** Document occurrences of an Egyptian catalog period (and genre): the scope of Library [구절 검색]. */
export function egyptianScopeOccurrenceIds(path:string,era:string,genre?:string):number[]{
  return egyptianCatalogue(openPooledReadonly(path)).filter(doc=>doc.era===era&&(!genre||doc.genre===genre)).map(doc=>doc.id)
}
function egyptian(db:Database.Database,request:LibraryBrowseRequest,started:number){
  const {pageSize,offset}=paged(request),level=request.level??'root',p=request.parent??{},q=request.query?.trim()
  // Search remains corpus-wide. Browsing uses a cached in-memory projection of the source's date and AES subcorpus metadata.
  if(q){const where="(d.canonical_document_id=? OR d.canonical_document_id LIKE ? ESCAPE '\\' OR d.title=? OR d.title LIKE ? ESCAPE '\\')",params=[q,escPrefix(q),q,escPrefix(q)],total=n(first(db,`SELECT COUNT(*) total FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE ${where}`,...params)?.total),rows=all(db,`SELECT o.id,d.canonical_document_id,d.title,d.primary_language,c.corpus_name FROM document_occurrences o JOIN documents d ON d.id=o.document_id JOIN corpora c ON c.id=o.corpus_id WHERE ${where} ORDER BY d.canonical_document_id LIMIT ? OFFSET ?`,...params,pageSize,offset),targets=egyptianTargets(db,rows)
    return result(started,request,rows.map(r=>egyptianDocumentEntry(r,targets.get(n(r.id)))),total,['period','genre','document'])
  }
  const catalogue=egyptianCatalogue(db)
  if(level==='root'){
    const groups=EGYPTIAN_ERAS.map(era=>({era,total:catalogue.filter(doc=>doc.era===era.key).length})).filter(row=>row.total>0)
    return {...result(started,request,groups.map(({era,total})=>({key:era.key,label:era.label,subtitle:`${total.toLocaleString()} documents`,kind:'group',child:child(request,'egyptian-genres',{era:era.key})})),groups.length,['period','genre','document']),documentCount:catalogue.length}
  }
  if(level==='egyptian-genres'){
    const group=catalogue.filter(doc=>doc.era===String(p.era)),genres=new Map<string,{label:string;total:number}>()
    for(const doc of group){const known=egyptianGenre(doc.source_corpus,doc.corpus_name),item=genres.get(known.key)??{label:known.label,total:0};item.total++;genres.set(known.key,item)}
    return {...result(started,request,[...genres].sort((a,b)=>a[1].label.localeCompare(b[1].label)).map(([key,item])=>({key,label:item.label,subtitle:`${item.total.toLocaleString()} documents`,kind:'group',child:child(request,'egyptian-documents',{era:String(p.era),genre:key})})),genres.size,['period','genre','document']),documentCount:group.length}
  }
  if(level==='egyptian-documents'){
    const group=catalogue.filter(doc=>doc.era===String(p.era)&&doc.genre===String(p.genre)),total=group.length,rows=group.slice(offset,offset+pageSize),targets=egyptianTargets(db,rows)
    return {...result(started,request,rows.map(row=>egyptianDocumentEntry(row,targets.get(row.id))),total,['period','genre','document']),documentCount:total}
  }
  return result(started,request,[],0,['period','genre','document'])
}
function egyptianTargets(db:Database.Database,rows:Row[]){
  const targets=new Map<number,Row>(),ids=rows.map(row=>n(row.id))
  if(ids.length){
    const marks=ids.map(()=>'?').join(',')
    for(const target of all(db,`WITH ranked AS (
      SELECT so.document_occurrence_id,so.id context_id,wo.id token_id,wo.word_position token_position,
        ROW_NUMBER() OVER(PARTITION BY so.document_occurrence_id ORDER BY so.sentence_position,wo.word_position,wo.id) rank
      FROM sentence_occurrences so JOIN word_occurrences wo ON wo.sentence_occurrence_id=so.id
      WHERE so.document_occurrence_id IN (${marks})
    ) SELECT document_occurrence_id,context_id,token_id,token_position FROM ranked WHERE rank=1`,...ids))targets.set(n(target.document_occurrence_id),target)
  }
  return targets
}
function egyptianDocumentEntry(row:Row,target:Row|undefined):LibraryEntry{
  const sourceCorpus=row.source_corpus??row.corpus_name,genre=egyptianGenre(sourceCorpus==null?null:text(sourceCorpus),text(row.corpus_name))
  return {key:text(row.id),label:row.title||row.canonical_document_id,subtitle:[row.canonical_document_id,row.date_label,row.corpus_name,row.primary_language].filter(Boolean).join(' · '),kind:'document',metadata:{sourceCorpus:row.corpus_name,sourceCollection:row.source_corpus??undefined,genre:genre.label},location:target?docLocation('egyptian',target,{documentOccurrenceId:row.id}):undefined}
}

function classical(db:Database.Database,request:LibraryBrowseRequest,started:number){
  const {pageSize,offset}=paged(request),level=request.level??'root',p=request.parent??{},q=request.query?.trim(),catalogView=p.catalogView==='era'?'era':'author'
  if(q){const rows=all(db,"SELECT DISTINCT a.id author_id,a.canonical_name,a.name,w.id work_id,w.title FROM authors a LEFT JOIN works w ON w.author_id=a.id WHERE a.canonical_name LIKE ? ESCAPE '\\' OR a.name LIKE ? ESCAPE '\\' OR w.title LIKE ? ESCAPE '\\' ORDER BY a.canonical_name,w.title LIMIT 50",escPrefix(q),escPrefix(q),escPrefix(q));return result(started,request,rows.map(r=>({key:`${r.author_id}:${r.work_id??''}`,label:r.canonical_name||r.name,subtitle:r.title||undefined,kind:r.work_id?'work':'author',child:child(request,r.work_id?'editions':'works',r.work_id?{authorId:r.author_id,author:r.canonical_name||r.name,workId:r.work_id,work:r.title}:{authorId:r.author_id,author:r.canonical_name||r.name})})),rows.length,['author','work','edition'])}
  const metadata=classicalCatalogMetadata as Record<string,{era:string;dateLabel:string|null;dateStatus:string;genre:string;subgenre?:string|null}>
  const works=()=>memoForFile(activeDatabasePath,'classical-catalog-work-inventory',()=>all(db,'SELECT w.id,w.title,w.work_id,w.cts_work_urn,a.id author_id,a.canonical_name,a.name author_name FROM works w JOIN authors a ON a.id=w.author_id ORDER BY a.canonical_name,w.title'))
  const meta=(row:Row)=>metadata[text(row.cts_work_urn).split(':').at(-1)??'']??{era:'unknown',dateLabel:null,dateStatus:'unavailable',genre:'Unclassified'}
  const eraLabels:Record<string,string>={archaic:'Archaic period',classical:'Classical period',hellenistic:'Hellenistic period',roman:'Roman period',late_antique:'Late Antiquity',byzantine:'Byzantine period',unknown:'Date unknown'}
  const eraOrder=['archaic','classical','hellenistic','roman','late_antique','byzantine','unknown']
  const hierarchy=catalogView==='era'?['period','genre','author','work','edition']:['author','work','edition']
  if(level==='root'&&catalogView==='era'){
    const grouped=new Map<string,Row[]>();for(const row of works()){const key=meta(row).era;grouped.set(key,[...(grouped.get(key)??[]),row])}
    const rows=eraOrder.filter(key=>grouped.has(key)).map(key=>({key,rows:grouped.get(key)!}))
    return result(started,request,rows.map(({key,rows})=>({key,label:eraLabels[key],subtitle:`${rows.length} works`,kind:'group' as const,child:child(request,'period-genres',{catalogView,era:key,eraLabel:eraLabels[key]})})),rows.length,hierarchy)
  }
  if(level==='period-genres'){
    const grouped=new Map<string,Row[]>();for(const row of works().filter(row=>meta(row).era===p.era)){const key=meta(row).genre||'Unclassified';grouped.set(key,[...(grouped.get(key)??[]),row])}
    const rows=[...grouped.entries()].sort(([a],[b])=>a.localeCompare(b,'en'))
    return result(started,request,rows.map(([genre,items])=>({key:genre,label:genre,subtitle:`${items.length} works`,kind:'group' as const,child:child(request,'period-authors',{...p,genre})})),rows.length,hierarchy)
  }
  if(level==='period-authors'){
    const grouped=new Map<number,{name:string;rows:Row[]}>();for(const row of works().filter(row=>meta(row).era===p.era&&meta(row).genre===p.genre)){const id=n(row.author_id),item=grouped.get(id)??{name:text(row.canonical_name||row.author_name),rows:[]};item.rows.push(row);grouped.set(id,item)}
    const rows=[...grouped.entries()].sort((a,b)=>a[1].name.localeCompare(b[1].name,'en'))
    return result(started,request,rows.map(([authorId,item])=>({key:String(authorId),label:item.name,subtitle:`${item.rows.length} works`,kind:'author' as const,child:child(request,'period-works',{...p,authorId,author:item.name})})),rows.length,hierarchy)
  }
  if(level==='period-works'){
    const rows=works().filter(row=>n(row.author_id)===n(p.authorId)&&meta(row).era===p.era&&meta(row).genre===p.genre)
    return result(started,request,rows.map(row=>({key:text(row.id),label:row.title,subtitle:[row.work_id,meta(row).dateLabel,meta(row).subgenre].filter(Boolean).join(' · '),kind:'work' as const,metadata:{era:p.era,genre:p.genre,dateStatus:meta(row).dateStatus,subgenre:meta(row).subgenre??undefined},child:child(request,'editions',{...p,workId:row.id,work:row.title})})),rows.length,hierarchy)
  }
  if(level==='root'){const total=n(first(db,'SELECT COUNT(*) total FROM authors')?.total),rows=all(db,'SELECT id,canonical_name,name FROM authors ORDER BY canonical_name LIMIT ? OFFSET ?',pageSize,offset);return result(started,request,rows.map(r=>({key:text(r.id),label:r.canonical_name||r.name,kind:'author',child:child(request,'works',{catalogView,authorId:r.id,author:r.canonical_name||r.name})})),total,hierarchy)}
  if(level==='works'){const rows=all(db,'SELECT id,title,work_id FROM works WHERE author_id=? ORDER BY title',p.authorId);return result(started,request,rows.map(r=>({key:text(r.id),label:r.title,subtitle:r.work_id,kind:'work',child:child(request,'editions',{...p,workId:r.id,work:r.title})})),rows.length,hierarchy)}
  const rows=all(db,'SELECT id,urn,title,source_corpus FROM editions WHERE work_id=? ORDER BY urn',p.workId)
  return result(started,request,rows.map(r=>{const target=first(db,"SELECT id context_id,id token_id,1 token_position FROM passages WHERE edition_id=? ORDER BY passage_order LIMIT 1",r.id);return {key:text(r.id),label:r.title||r.urn,subtitle:[r.urn,r.source_corpus].filter(Boolean).join(' · '),kind:'document',location:target?docLocation('classical_greek',target,{editionId:r.id,workId:p.workId}):undefined}}),rows.length,hierarchy)
}

const numberFrom=(value:string)=>/^\d+$/.test(value)?Number(value):[...value].reduce((sum,letter)=>sum+({'א':1,'ב':2,'ג':3,'ד':4,'ה':5,'ו':6,'ז':7,'ח':8,'ט':9,'י':10,'כ':20,'ל':30,'מ':40,'נ':50} as Record<string,number>)[letter]!,0)||undefined
// Hebrew numerals for mishnah markers: 1→א, 15→טו, 16→טז, 21→כא.
function hebrewNumeral(value:number){const ones=['','א','ב','ג','ד','ה','ו','ז','ח','ט'],tens=['','י','כ','ל','מ','נ'];if(value===15)return 'טו';if(value===16)return 'טז';return (tens[Math.floor(value/10)]??'')+ones[value%10]}

function mishnah(db:Database.Database,request:LibraryBrowseRequest,started:number){
  const level=request.level??'root',p=request.parent??{},q=request.query?.trim(),hierarchy=['Seder','tractate','chapter','segment']
  if(q){
    // "Berakhot", "berakhot 2", "Berakhot 2:3", "m. Ber 2:3", "Mishnah Berakhot", "ברכות", "מסכת ברכות ב".
    const cleaned=q.normalize('NFC').replace(/^(?:mishnah|mishna|m\.)\s+/i,'').replace(/^(?:משנה|מסכת)\s+/,'').trim()
    const ref=cleaned.match(/^(.*?)\s+(\d+|[א-ת]{1,2})(?:\s*[:.]\s*(\d+|[א-ת]{1,2}))?$/),name=(ref?ref[1]:cleaned).trim(),chapterNumber=ref?numberFrom(ref[2]):undefined,mishnahNumber=ref?.[3]?numberFrom(ref[3]):undefined
    if(!name)return result(started,request,[],0,hierarchy)
    const lower=name.toLocaleLowerCase('en'),prefix=upperBound(lower),he=name.startsWith('מסכת ')?name:'מסכת '+name,hePrefix=upperBound(he)
    const tractates=all(db,`SELECT t.id,t.name_en,t.name_he,s.name_en seder_en FROM tractates t JOIN sedarim s ON s.id=t.seder_id WHERE lower(t.name_en)=? OR t.name_he=? OR t.name_he=? OR lower(t.slug)=? OR (lower(t.name_en)>=? AND lower(t.name_en)<?) OR (t.name_he>=? AND t.name_he<?) ORDER BY lower(t.name_en)<>?,t.id LIMIT 30`,lower,name,he,lower,lower,prefix,he,hePrefix,lower)
    if(chapterNumber===undefined)return result(started,request,tractates.map(r=>({key:text(r.id),label:r.name_en,subtitle:[r.name_he,r.seder_en].filter(Boolean).join(' · '),kind:'document',child:child(request,'chapters',{tractateId:r.id,tractate:r.name_en})})),tractates.length,hierarchy)
    // A chapter (or one mishnah in it): open the Reader at its first segment; a mishnah starts at the segment carrying its "(ב)" marker.
    const entries=tractates.flatMap(r=>{
      const chapter=first(db,'SELECT id,chapter_number FROM chapters WHERE tractate_id=? AND chapter_number=?',r.id,chapterNumber);if(!chapter)return []
      const segments=all(db,'SELECT s.id,s.text,s.row_number,MIN(w.id) token_id,MIN(w.word_position) token_position FROM segments s LEFT JOIN words w ON w.segment_id=s.id WHERE s.chapter_id=? GROUP BY s.id ORDER BY s.row_number,s.column_number',chapter.id)
      const markerOf=(n:number)=>segments.findIndex(row=>text(row.text).includes(`(${hebrewNumeral(n)})`))
      let segment=mishnahNumber===undefined?segments.find(row=>row.token_id):segments[markerOf(mishnahNumber)]
      // Some source chapters omit a marker (Berakhot 2:3): start at the first row after the previous mishnah's row.
      if(!segment&&mishnahNumber!==undefined&&mishnahNumber>1){const previous=markerOf(mishnahNumber-1);if(previous>=0){const row=n(segments[previous].row_number),following=markerOf(mishnahNumber+1);segment=segments.find((item,index)=>index>previous&&n(item.row_number)>row&&(following<0||index<following))}}
      if(!segment?.token_id)return []
      const label=`${r.name_en} ${chapterNumber}${mishnahNumber===undefined?'':':'+mishnahNumber}`
      return [{key:`${r.id}:${chapterNumber}:${mishnahNumber??''}`,label,subtitle:[r.name_he,r.seder_en].filter(Boolean).join(' · '),kind:'document' as const,location:docLocation('mishnah',{context_id:segment.id,token_id:segment.token_id,token_position:segment.token_position},{documentId:chapter.id,chapter:chapterNumber})}]
    })
    return result(started,request,entries,entries.length,hierarchy)
  }
  if(level==='root'){const rows=all(db,'SELECT id,name_en,name_he FROM sedarim ORDER BY position');return result(started,request,rows.map(r=>({key:text(r.id),label:r.name_en,subtitle:r.name_he,kind:'group',child:child(request,'tractates',{sederId:r.id,seder:r.name_en})})),rows.length,hierarchy)}
  if(level==='tractates'){const rows=all(db,'SELECT id,name_en,name_he FROM tractates WHERE seder_id=? ORDER BY position_in_seder',p.sederId);return result(started,request,rows.map(r=>({key:text(r.id),label:r.name_en,subtitle:r.name_he,kind:'document',child:child(request,'chapters',{tractateId:r.id,tractate:r.name_en})})),rows.length,hierarchy)}
  if(level==='chapters'){const rows=all(db,'SELECT id,chapter_number,chapter_he FROM chapters WHERE tractate_id=? ORDER BY chapter_number',p.tractateId);return result(started,request,rows.map(r=>({key:text(r.id),label:`Chapter ${r.chapter_number}`,subtitle:r.chapter_he,kind:'chapter',child:child(request,'segments',{...p,chapterId:r.id,chapter:r.chapter_number})})),rows.length,hierarchy)}
  const rows=all(db,'SELECT s.id,s.label,s.text,MIN(w.id) token_id,MIN(w.word_position) token_position FROM segments s LEFT JOIN words w ON w.segment_id=s.id WHERE s.chapter_id=? GROUP BY s.id ORDER BY s.row_number,s.column_number',p.chapterId)
  return result(started,request,rows.map(r=>({key:text(r.id),label:r.label||`Segment ${r.id}`,subtitle:text(r.text).slice(0,100),kind:'document',location:r.token_id?docLocation('mishnah',{context_id:r.id,token_id:r.token_id,token_position:r.token_position},{documentId:p.chapterId,chapter:p.chapter}):undefined})),rows.length,hierarchy)
}

const ALEPPO_TYPE_LABEL:Record<string,string>={consonantal:'consonantal',orthographic:'orthographic',vocalization:'vocalization',accent:'accent',dagesh:'dagesh',maqaf:'maqaf',paseq:'paseq',word_division:'word division',ketiv_qere:'ketiv/qere',layout:'layout',meteg:'ge\'ya/meteg',paragraph:'paragraph division',other:'other'}
/**
 * Aleppo Codex (aleppo.sqlite): the surviving text as books → chapters → verses, plus a "Differences from BHS" chapter that
 * collects every apparatus note whose Aleppo reading differs from Leningrad/BHS (differs_from_leningrad='true'), in book/chapter/verse order.
 */
// BHS-style book lookup (Korean/English/Latin names and abbreviations, prefix match) over the Aleppo/BHS book codes.
function matchingBhsBooks(codes:string[],raw:string):string[]{
  const cleaned=normalizeBookAlias(raw)
  if(!cleaned)return []
  const values=(code:string)=>biblicalBookSearchValues('bhs',code).map(normalizeBookAlias)
  const exact=codes.filter(code=>values(code).includes(cleaned))
  return exact.length?exact:codes.filter(code=>values(code).some(value=>value.startsWith(cleaned)))
}
// "Differences from BHS" = MAM apparatus notes whose Aleppo reading differs from Leningrad, plus the direct pointing comparison
// (bhs_word_differences: consonants, vowels, accents, ge'ya) for words MAM does not note. One row per reading.
function aleppoDifferences(db:Database.Database){
  registerAleppoEditorialComparison(db)
  const compared=Boolean(first(db,"SELECT 1 found FROM sqlite_master WHERE type='table' AND name='bhs_word_differences'"))
  const noted=`SELECT 'a'||a.id id,a.word_id,a.verse_id,a.aleppo_reading,a.stated_reading,a.leningrad_reading,a.variant_type,a.reading_status,a.siglum,a.apparatus_original FROM apparatus a WHERE a.differs_from_leningrad='true' AND NOT eduba_aleppo_holam_only(a.aleppo_reading,a.leningrad_reading,a.apparatus_original)`
  // Paragraph divisions (פ/ס) that differ from BHS: aleppo_reading = word the break follows, stated/leningrad = the two markers.
  const paragraphs=Boolean(first(db,"SELECT 1 found FROM sqlite_master WHERE type='table' AND name='paragraph_differences'"))?` UNION ALL SELECT 'p'||d.word_id,d.word_id,w.verse_id,w.surface,d.aleppo_marker,d.bhs_marker,'paragraph','compared','','Aleppo/Leningrad paragraph division' FROM paragraph_differences d JOIN words w ON w.id=d.word_id`:''
  const maqqef=Boolean(first(db,"SELECT 1 found FROM sqlite_master WHERE type='table' AND name='bhs_maqqef_differences'"))?` UNION ALL SELECT 'm'||d.word_id,d.word_id,w.verse_id,d.aleppo_reading,NULL,d.leningrad_reading,'maqaf','compared','','Aleppo/Leningrad maqqef boundary comparison' FROM bhs_maqqef_differences d JOIN words w ON w.id=d.word_id`:''
  const paseq=Boolean(first(db,"SELECT 1 found FROM sqlite_master WHERE type='table' AND name='bhs_paseq_differences'"))?` UNION ALL SELECT 'q'||d.word_id,d.word_id,w.verse_id,d.aleppo_reading,NULL,d.leningrad_reading,'paseq','compared','','Aleppo/Leningrad paseq comparison' FROM bhs_paseq_differences d JOIN words w ON w.id=d.word_id`:''
  if(!compared)return `(${noted}${paragraphs}${maqqef}${paseq})`
  return `(${noted}${paragraphs}${maqqef}${paseq} UNION ALL SELECT 'c'||d.word_id,d.word_id,w.verse_id,w.surface,NULL,d.leningrad_reading,CASE d.kind WHEN 'consonant' THEN 'orthographic' WHEN 'vowel' THEN 'vocalization' WHEN 'accent' THEN 'accent' ELSE 'meteg' END,'compared','','Aleppo/Leningrad pointing comparison'
    FROM bhs_word_differences d JOIN words w ON w.id=d.word_id WHERE NOT eduba_aleppo_holam_only(w.surface,d.leningrad_reading,'') OR eduba_aleppo_attested_holam(w.id))` // the table holds only words MAM does not note
}
function aleppoLibrary(db:Database.Database,request:LibraryBrowseRequest,started:number){
  const level=request.level??'root',query=request.query?.trim(),diffs=aleppoDifferences(db)
  if(level==='differences'&&query){
    // Find inside "Differences from BHS": keep only the matching books.
    const rows=all(db,`SELECT v.book,v.document_id,COUNT(*) total FROM ${diffs} a JOIN verses v ON v.id=a.verse_id GROUP BY v.document_id,v.book ORDER BY v.document_id`)
    const keep=new Set(matchingBhsBooks(rows.map(r=>text(r.book)),parseBiblicalReference(query)?.book??query))
    const hits=rows.filter(r=>keep.has(text(r.book)))
    return result(started,request,hits.map(r=>({key:text(r.document_id),label:biblicalBookDisplayName('bhs',text(r.book)),subtitle:`${r.total} readings`,kind:'group',child:child(request,'difference-readings',{book:text(r.book)})})),hits.length,['Differences from BHS','book','reading'])
  }
  if(query&&(level==='root'||!request.parent)){
    const parsed=parseBiblicalReference(query,request.currentLocation?.book),docs=all(db,'SELECT id,name,book FROM documents ORDER BY id')
    const codes=matchingBhsBooks(docs.map(r=>text(r.book)),parsed?.book??query)
    if(parsed?.chapter!==undefined&&codes.length===1){
      const doc=docs.find(r=>text(r.book)===codes[0])!,chapter=String(parsed.chapter),verse=parsed.verse
      const target=first(db,`SELECT v.id context_id,w.id token_id,w.word_position token_position,v.verse FROM verses v JOIN words w ON w.verse_id=v.id WHERE v.document_id=? AND v.chapter=? ${verse!==undefined?'AND v.verse=?':''} ORDER BY v.id,w.word_position LIMIT 1`,...[doc.id,chapter,...(verse!==undefined?[String(verse)]:[])])
      const label=`${biblicalBookDisplayName('bhs',codes[0])} ${chapter}${verse!==undefined?':'+verse:''}`
      return result(started,request,target?[{key:`${doc.id}:${chapter}:${verse??''}`,label,kind:'chapter',location:docLocation('aleppo',target,{documentId:doc.id,book:codes[0],chapter,verse:verse??target.verse})}]:[],target?1:0,['book','chapter','verse'])
    }
    const hits=docs.filter(r=>codes.includes(text(r.book)))
    return result(started,request,hits.map(r=>({key:text(r.id),label:biblicalBookDisplayName('bhs',text(r.book)),kind:'book',child:child(request,'chapters',{documentId:r.id,book:r.book,document:r.name})})),hits.length,['book','chapter','verse'])
  }
  if(level==='root'&&!request.query?.trim()){
    // The difference union calls JS functions per row (~20 ms): count it once per file version.
    const total=memoForFile(db.name,'aleppo-differences-total',()=>n(first(db,`SELECT COUNT(*) total FROM ${diffs}`)?.total))
    const books=tfBiblical(db,request,started,'aleppo')
    const differences:LibraryEntry={key:'differences',label:'Differences from BHS',subtitle:`Compared against the Leningrad Codex text underlying BHS · ${total} readings`,kind:'group',child:child(request,'differences',{})}
    return {...books,entries:[differences,...books.entries.map(entry=>({...entry,label:biblicalBookDisplayName('bhs',entry.label)}))]}
  }
  if(level==='differences'){
    const type=request.parent?.variantType,where="1"+(type?' AND a.variant_type=?':''),args=type?[type]:[]
    const rows=memoForFile(db.name,`aleppo-differences-books:${type??''}`,()=>all(db,`SELECT v.book,v.document_id,COUNT(*) total FROM ${diffs} a JOIN verses v ON v.id=a.verse_id WHERE ${where} GROUP BY v.document_id,v.book ORDER BY v.document_id`,...args))
    const differenceTypes=memoForFile(db.name,'aleppo-differences-types',()=>all(db,`SELECT variant_type value,COUNT(*) count FROM ${diffs} GROUP BY variant_type ORDER BY variant_type`) as Array<{value:string;count:number}>)
    return {...result(started,request,rows.map(r=>({key:text(r.document_id),label:biblicalBookDisplayName('bhs',text(r.book)),subtitle:`${r.total} readings`,kind:'group',child:child(request,'difference-readings',{book:text(r.book),...(type?{variantType:type}:{})})})),rows.length,['Differences from BHS','book','reading']),differenceTypes}
  }
  if(level==='difference-readings'){
    const {pageSize,offset}=paged(request),type=request.parent?.variantType,book=request.parent?.book
    const where="v.book=?"+(type?' AND a.variant_type=?':''),args=[book??'',...(type?[type]:[])]
    // The difference relation runs JS comparisons on every row: build one book/type list per file and page it in memory.
    const ordered=memoForFile(db.name,`aleppo-difference-readings:${book??''}:${type??''}`,()=>all(db,`SELECT a.id,a.word_id,a.aleppo_reading,a.stated_reading,a.leningrad_reading,a.variant_type,a.reading_status,a.siglum,a.apparatus_original,v.id verse_id,v.document_id,v.book,v.chapter,v.verse,w.word_position,w.bhs_word_ids,eduba_aleppo_attested_holam(a.word_id) attested_holam
      FROM ${diffs} a JOIN verses v ON v.id=a.verse_id LEFT JOIN words w ON w.id=a.word_id WHERE ${where}
      ORDER BY v.document_id,CAST(v.chapter AS INTEGER),CAST(v.verse AS INTEGER),COALESCE(w.word_position,0),a.id`,...args))
    const total=ordered.length,rows=ordered.slice(offset,offset+pageSize)
    return {...result(started,request,rows.map(r=>({key:text(r.id),label:`${biblicalBookDisplayName('bhs',text(r.book))} ${r.chapter}:${r.verse} · ${aleppoManuscriptReading(text(r.aleppo_reading??r.stated_reading),Boolean(r.attested_holam)||hasManuscriptTetragrammatonHolam(text(r.apparatus_original)))}`,
      subtitle:(r.variant_type==='paragraph'?[`Aleppo ${text(r.stated_reading)||'—'}`,`BHS ${text(r.leningrad_reading)||'—'}`,ALEPPO_TYPE_LABEL.paragraph]:[...(r.reading_status==='compared'?[]:[`BHS ${text(r.leningrad_reading)||'—'}`]),ALEPPO_TYPE_LABEL[text(r.variant_type)]??'other',...(r.reading_status==='compared'?['pointing comparison']:[`${text(r.reading_status)} (${text(r.siglum)})`,text(r.apparatus_original)])]).join(' · '),kind:'document',
      // Opens (and opens in Split) in the BHS Reader at the aligned BHS word, where the Aleppo toggle shows the reading in context.
      location:docLocation('bhs',{context_id:`${text(r.book)}:${n(r.chapter)}:${n(r.verse)}`,token_id:n(text(r.bhs_word_ids).split(',')[0])||undefined,token_position:1},{book:text(r.book),chapter:n(r.chapter),verse:n(r.verse)})})),total,['Differences from BHS','book','reading']),differenceTypes:memoForFile(db.name,'aleppo-differences-types',()=>all(db,`SELECT variant_type value,COUNT(*) count FROM ${diffs} GROUP BY variant_type ORDER BY variant_type`) as Array<{value:string;count:number}>)}
  }
  return tfBiblical(db,request,started,'aleppo')
}

function tfBiblical(db:Database.Database,request:LibraryBrowseRequest,started:number,corpusId:'sp'|'targum'|'syriac'|'aleppo',includeSefaria=true):LibraryBrowseResult{
  const level=request.level??'root',p=request.parent??{},q=request.query?.trim(),hierarchy=corpusId==='targum'?['witness','book','chapter','verse']:['book','chapter','verse']
  if(corpusId==='targum'&&includeSefaria){
    const extra=browseSefariaTargum(db,request)
    if(extra!==undefined&&!q)return result(started,request,extra,extra.length,hierarchy)
    if(q&&String(request.currentLocation?.documentId).startsWith('sefaria:'))return result(started,request,extra??[],extra?.length??0,hierarchy)
    if(q&&extra?.length){const legacy=tfBiblical(db,request,started,corpusId,false);return result(started,request,[...legacy.entries,...extra],legacy.entries.length+extra.length,hierarchy)}
  }
  if(q){const parsed=parseBiblicalReference(q,request.currentLocation?.book),term=resolveBibleBookName(parsed?.book??q)??(parsed?.book??q),chapter=parsed?.chapter===undefined?undefined:String(parsed.chapter),verse=parsed?.verse,rows=all(db,'SELECT id,name,book,source_metadata_json FROM documents WHERE name=? OR book=? OR name>=? AND name<? OR book>=? AND book<? ORDER BY id LIMIT 30',term,term,term,upperBound(term),term,upperBound(term)).filter(r=>!/^\d+(?::\d+)?$/.test(q)||request.currentLocation?.documentId==null||String(r.id)===String(request.currentLocation.documentId));return result(started,request,rows.map(r=>{if(chapter){const target=first(db,`SELECT v.id context_id,w.id token_id,w.word_position token_position,v.verse FROM verses v JOIN words w ON w.verse_id=v.id WHERE v.document_id=? AND v.chapter=? ${verse?'AND v.verse=?':''} ORDER BY CAST(v.verse AS INTEGER),v.id,w.word_position LIMIT 1`,...[r.id,chapter,...(verse?[verse]:[])]);if(target)return{key:`${r.id}:${chapter}:${verse??''}`,label:`${r.book} ${chapter}${verse?`:${verse}`:''}`,subtitle:r.name,kind:'chapter',location:docLocation(corpusId,target,{documentId:r.id,book:r.book,chapter,verse:verse??target.verse})}}return{key:text(r.id),label:r.book||r.name,subtitle:r.name,kind:'book',child:child(request,'chapters',{documentId:r.id,book:r.book,document:r.name})}}),rows.length,hierarchy)}
  if(level==='root'&&corpusId==='targum'){const rows=all(db,"SELECT DISTINCT json_extract(source_metadata_json,'$.witness') witness FROM documents ORDER BY witness");return result(started,request,rows.map(r=>({key:r.witness,label:r.witness,kind:'group',child:child(request,'books',{witness:r.witness})})),rows.length,hierarchy)}
  if(level==='root'){const rows=all(db,'SELECT id,name,book FROM documents ORDER BY id');return result(started,request,rows.map(r=>({key:text(r.id),label:r.book||r.name,subtitle:r.name!==r.book?r.name:undefined,kind:'book',child:child(request,'chapters',{documentId:r.id,book:r.book,document:r.name})})),rows.length,hierarchy)}
  if(level==='books'){const rows=all(db,`SELECT id,name,book FROM documents WHERE json_extract(source_metadata_json,'$.witness')=? ORDER BY id`,p.witness);if(corpusId==='targum')rows.sort((a,b)=>biblicalBookOrder(resolveBibleBookName(text(a.book))??text(a.book))-biblicalBookOrder(resolveBibleBookName(text(b.book))??text(b.book))||n(a.id)-n(b.id));return result(started,request,rows.map(r=>({key:text(r.id),label:r.book,subtitle:r.name,kind:'book',child:child(request,'chapters',{documentId:r.id,book:r.book,document:r.name,witness:p.witness})})),rows.length,hierarchy)}
  // A source chapter can be split across multiple TF nodes (Neofiti base
  // Genesis18/full Genesis3). Catalog the chapter once without deleting IDs.
  // Like BHS, a chapter opens the Reader directly at its first verse (no separate verse list).
  if(level==='chapters'){const rows=all(db,'SELECT MIN(id) id,chapter FROM chapters WHERE document_id=? GROUP BY chapter ORDER BY CAST(chapter AS INTEGER),id',p.documentId),firstVerse=db.prepare('SELECT v.id context_id,v.verse,MIN(w.id) token_id,MIN(w.word_position) token_position FROM verses v JOIN words w ON w.verse_id=v.id WHERE v.document_id=? AND v.chapter=? GROUP BY v.id ORDER BY CAST(v.verse AS INTEGER),v.id LIMIT 1')
    return result(started,request,rows.map(r=>{const target=firstVerse.get(p.documentId,r.chapter) as Row|undefined;return target?{key:text(r.id),label:`Chapter ${r.chapter}`,kind:'chapter' as const,location:docLocation(corpusId,target,{documentId:p.documentId,book:text(p.book),chapter:r.chapter,verse:target.verse})}:{key:text(r.id),label:`Chapter ${r.chapter}`,kind:'chapter' as const,child:child(request,'verses',{...p,chapterId:r.id,chapter:r.chapter})}}),rows.length,hierarchy)}
  const chapter=p.documentId!=null&&p.chapter!=null?{document_id:p.documentId,chapter:p.chapter}:first(db,'SELECT document_id,chapter FROM chapters WHERE id=?',p.chapterId)
  const rows=chapter?all(db,'SELECT v.id,v.verse,MIN(w.id) token_id,MIN(w.word_position) token_position FROM verses v JOIN words w ON w.verse_id=v.id WHERE v.document_id=? AND v.chapter=? GROUP BY v.id ORDER BY CAST(v.verse AS INTEGER),v.id',chapter.document_id,chapter.chapter):[];return result(started,request,rows.map(r=>({key:text(r.id),label:`Verse ${r.verse}`,kind:'document',location:docLocation(corpusId,{context_id:r.id,token_id:r.token_id,token_position:r.token_position},{documentId:chapter!.document_id,book:text(p.book),chapter:chapter!.chapter,verse:r.verse})})),rows.length,hierarchy)
}

export function browseLibrary(databasePath:string,request:LibraryBrowseRequest,supplementary:BhsSupplementaryResources={},dssExtraPath?:string,oraccPath?:string):LibraryBrowseResult{
  if(request.corpusId==='cairo_geniza'||request.corpusId==='extra_biblical')return browseCollection(databasePath,request,dssExtraPath)
  if(request.corpusId==='bdb')return browseBdb(databasePath,request)
  if(request.corpusId==='lsj')return browseGreekLexicon(databasePath,request)
  const started=Date.now(),db=openPooledReadonly(databasePath)
  activeDatabasePath=databasePath
  {
    if(request.corpusId==='bhs'||request.corpusId==='lxx'||request.corpusId==='nt')return biblical(db,request,request.corpusId,started,supplementary)
    if(request.corpusId==='ugaritic')return ugaritic(db,request,started,oraccPath)
    if(request.corpusId==='dss'||request.corpusId==='dss_extrabiblical'){
      const extraPath=request.corpusId==='dss'?dssExtraPath:undefined
      const extraDb=extraPath?openPooledReadonly(extraPath):undefined
      return dss(db,request,started,extraDb)
    }
    if(request.corpusId==='oracc')return oracc(db,request,started)
    if(request.corpusId==='cdli')return cdli(db,request,started)
    if(request.corpusId==='hittite')return hittite(db,request,started)
    if(request.corpusId==='egyptian')return egyptian(db,request,started)
    if(request.corpusId==='mishnah')return mishnah(db,request,started)
    if(request.corpusId==='aleppo')return aleppoLibrary(db,request,started)
    if(request.corpusId==='sp'||request.corpusId==='targum'||request.corpusId==='syriac')return tfBiblical(db,request,started,request.corpusId)
    return classical(db,request,started)
  }
}
