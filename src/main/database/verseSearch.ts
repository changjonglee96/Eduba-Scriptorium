import {oraccTextsInUgaritCatalog,compareUgariticCatalog} from './ugariticOracc'
import {collectionCatalogLanguageMatches} from '../../shared/collectionCatalog'
import {collectionGenreInventory} from './collectionGenreCatalog'
import {existsSync} from 'node:fs'
import {openPooledReadonly,memoForFile} from './readonlyPool'
import {bibleTranslationText} from './translationLayer'
import {compatibleUgariticTranslations} from './ugariticTranslation'
import type {DocumentLocation} from '../../shared/types'
import type {VerseSearchHit,VerseSearchRequest,VerseSearchResult} from '../../shared/verseSearch'
import {collectionFolderName,DSS_SECTARIAN_SQL} from '../../shared/collectionPresentation'
import {egyptianScopeOccurrenceIds} from './libraryBrowser'
import classicalCatalogMetadata from './classicalCatalogMetadata.json'

// Library [구절 검색]: searches available translations (never the source text).
// BHS/NT: KRV + WEB (translations.sqlite, through verse_alignment); Mishnah: Kulp English + Korean;
// DSS: Open Dead Sea English + Korean draft. Spaces are ignored so Korean words match across spacing.
export interface VerseSearchPaths{egyptian?:string;egyptianTranslations?:string;classicalGreek?:string;classicalGreekTranslations?:string;oracc?:string;oraccTranslations?:string;translations?:string;bhs?:string;nt?:string;mishnah?:string;dss?:string;dssTranslation?:string;ugaritic?:string;ugariticTranslations?:string[];iip?:string;extra?:string;extraTranslations?:string}

const like=(query:string)=>`%${query.replace(/\s+/g,'').replace(/[\\%_]/g,'\\$&')}%`
// Match the same Unicode whitespace ignored by the query and result highlighting.
const searchWhitespace=[9,10,11,12,13,32,160,5760,8192,8193,8194,8195,8196,8197,8198,8199,8200,8201,8202,8232,8233,8239,8287,12288,65279]
const squash=(column:string)=>searchWhitespace.reduce((sql,code)=>`replace(${sql},char(${code}),'')`,column)

export function searchVerseTranslations(paths:VerseSearchPaths,request:VerseSearchRequest):VerseSearchResult{
  const query=request.query.trim(),size=Math.min(100,Math.max(10,request.pageSize||50)),offset=Math.max(0,(request.page||1)-1)*size
  if(!query)return {hits:[],total:0}
  try{
    if(request.corpusId==='oracc')return oracc(paths,request,query,size,offset)
    if(request.corpusId==='egyptian')return egyptian(paths,request,query,size,offset)
    if(request.corpusId==='classical_greek')return classicalGreek(paths,request,query,size,offset)
    if(request.corpusId==='bhs'||request.corpusId==='nt')return biblical(paths,request,query,size,offset)
    if(request.corpusId==='mishnah')return mishnah(paths,request,query,size,offset)
    if(request.corpusId==='dss')return dss(paths,request,query,size,offset)
    if(request.corpusId==='ugaritic')return ugaritic(paths,request,query,size,offset)
    if(request.corpusId==='extra_biblical')return extraBiblical(paths,request,query,size,offset)
    return {hits:[],total:0,error:'unsupported'}
  }catch(error){return {hits:[],total:0,error:String(error)}}
}

/** Only the small external translation sidecar is searched. Source metadata is
 * memoized for explicit folder/language scopes; reader positions use keyed lookups. */
function extraBiblical(paths:VerseSearchPaths,request:VerseSearchRequest,query:string,size:number,offset:number):VerseSearchResult{
  if(!paths.extraTranslations||!existsSync(paths.extraTranslations))return {hits:[],total:0,error:'Inscriptions of Israel translation unavailable'}
  const db=openPooledReadonly(paths.extraTranslations),parts:string[]=[],params:unknown[]=[]
  if(request.collectionSource!=='etcbc'&&paths.iip&&existsSync(paths.iip)){
    const where:string[]=[],scopeParams:unknown[]=[]
    if(request.extraDocument){where.push('iip_id=?');scopeParams.push(request.extraDocument)}
    if(request.collectionGenre||request.collectionLanguage==='other'){
      const ids=collectionGenreInventory(paths.iip,'iip').filter(doc=>(!request.collectionGenre||doc.genres.includes(request.collectionGenre))&&collectionCatalogLanguageMatches(doc.languages,request.collectionLanguage)).map(doc=>doc.id)
      where.push('iip_id IN (SELECT value FROM json_each(?))');scopeParams.push(JSON.stringify(ids))
    }
    if((request.collectionLanguage&&request.collectionLanguage!=='other')||request.collectionGroup){
      const documents=memoForFile(paths.iip,'extra-verse-search-iip-scopes',()=>openPooledReadonly(paths.iip!).prepare('SELECT iip_id,text_languages_json FROM inscriptions').all() as Array<{iip_id:string;text_languages_json:string}>)
      const ids=documents.filter(row=>{
        let languages:string[]=[];try{languages=JSON.parse(row.text_languages_json)}catch{/* optional source language metadata */}
        return (!request.collectionGroup||collectionFolderName(row.iip_id)===request.collectionGroup)&&(!request.collectionLanguage||languages.includes(request.collectionLanguage))
      }).map(row=>row.iip_id)
      where.push('iip_id IN (SELECT value FROM json_each(?))');scopeParams.push(JSON.stringify(ids))
    }
    for(const language of ['ko','en'] as const){parts.push(`SELECT 'iip' kind,iip_id document,NULL reference,NULL line_id,'${language}' language,translation_${language} text FROM iip_inscription_translations WHERE ${squash('translation_'+language)} LIKE ? ESCAPE '\\'${where.length?' AND '+where.join(' AND '):''}`);params.push(like(query),...scopeParams)}
  }
  if(request.collectionSource!=='iip'&&paths.extra&&existsSync(paths.extra)){
    const where:string[]=[],scopeParams:unknown[]=[]
    if(request.collectionGenre){
      const names=collectionGenreInventory(paths.extra,'etcbc').filter(doc=>doc.genres.includes(request.collectionGenre!)).map(doc=>doc.name==='Pirqe'?'Pirqe Avot':doc.name)
      where.push('document IN (SELECT value FROM json_each(?))');scopeParams.push(JSON.stringify(names))
    }
    if(request.collectionLanguage&&request.collectionLanguage!=='he')where.push('0')
    if(request.extraDocument){where.push('document IN (?,?)');scopeParams.push(request.extraDocument,request.extraDocument==='Pirqe'?'Pirqe Avot':request.extraDocument)}
    if(request.collectionGroup){
      const documents=memoForFile(paths.extra,'extra-verse-search-etcbc-scopes',()=>openPooledReadonly(paths.extra!).prepare(`SELECT canonical_designation FROM documents WHERE canonical_designation NOT IN ${DSS_SECTARIAN_SQL}`).all() as Array<{canonical_designation:string}>)
      const names=documents.filter(row=>collectionFolderName(row.canonical_designation)===request.collectionGroup).map(row=>row.canonical_designation==='Pirqe'?'Pirqe Avot':row.canonical_designation)
      where.push('document IN (SELECT value FROM json_each(?))');scopeParams.push(JSON.stringify(names))
    }
    for(const language of ['ko','en'] as const){parts.push(`SELECT 'etcbc' kind,document,reference,line_id,'${language}' language,translation_${language} text FROM etcbc_line_translations WHERE ${squash('translation_'+language)} LIKE ? ESCAPE '\\'${where.length?' AND '+where.join(' AND '):''}`);params.push(like(query),...scopeParams)}
  }
  if(!parts.length)return {hits:[],total:0,error:'Inscriptions of Israel source unavailable'}
  const sql=parts.join(' UNION ALL ')
  const rows=db.prepare(`SELECT *,COUNT(*) OVER () total FROM (${sql}) ORDER BY kind,document,line_id,language DESC LIMIT ? OFFSET ?`).all(...params,size,offset) as Array<{kind:'iip'|'etcbc';document:string;reference:string|null;line_id:number|null;language:'ko'|'en';text:string;total:number}>
  const total=rows.length?rows[0].total:offset?Number((db.prepare(`SELECT count(*) n FROM (${sql})`).get(...params) as {n:number}).n):0
  const first=paths.extra&&existsSync(paths.extra)?openPooledReadonly(paths.extra).prepare('SELECT l.document_occurrence_id,o.document_id,w.id,w.word_position FROM lines l JOIN document_occurrences o ON o.id=l.document_occurrence_id LEFT JOIN words w ON w.line_id=l.id WHERE l.id=? ORDER BY w.word_position LIMIT 1'):undefined
  const hits:VerseSearchHit[]=rows.flatMap(row=>{
    const token=row.kind==='etcbc'?first?.get(row.line_id) as {document_occurrence_id:number;document_id:number;id:number|null;word_position:number|null}|undefined:undefined
    if(row.kind==='etcbc'&&!token)return []
    const location:DocumentLocation=row.kind==='iip'?{corpusId:'extra_biblical',documentId:row.document,contextUnitId:`iip:${row.document}:translation:curated`,tokenId:0,tokenPosition:0}:{corpusId:'dss_extrabiblical',documentId:token!.document_id,documentOccurrenceId:token!.document_occurrence_id,contextUnitId:row.line_id!,tokenId:token!.id??row.line_id!,tokenPosition:token!.word_position??1}
    if(request.collectionCatalogView==='genre'){location.collectionCatalogView='genre';location.collectionSource=row.kind;location.collectionGenre=request.collectionGenre;location.collectionLanguage=request.collectionLanguage as DocumentLocation['collectionLanguage']}
    return [{key:`${row.kind}:${row.line_id??row.document}:${row.language}`,title:row.kind==='iip'?row.document:`${row.document} ${row.reference??''}`,edition:row.language==='ko'?'한국어':'English',language:row.language,text:row.text,location}]
  })
  return {hits,total}
}

function ugaritic(paths:VerseSearchPaths,request:VerseSearchRequest,query:string,size:number,offset:number):VerseSearchResult{
  if(!paths.ugaritic||!existsSync(paths.ugaritic))return {hits:[],total:0,error:'Ugaritic source unavailable'}
  const source=openPooledReadonly(paths.ugaritic),file=paths.ugariticTranslations?.find(file=>existsSync(file)&&compatibleUgariticTranslations(file))
  const group=Number.isSafeInteger(request.ktuGroup)&&Number(request.ktuGroup)>0?request.ktuGroup:undefined
  type Hit={source:'ugaritic'|'oracc';line_id:number;ktu?:string;label:string;language:'ko'|'en';column_label?:string;line_number?:string;text_id?:number}
  const hits:Hit[]=[]
  if(file){
    const db=openPooledReadonly(file),scope=group!==undefined?' AND ktu LIKE ?':request.document?' AND ktu=?':''
    const scopeParams=group!==undefined?[`KTU ${group}.%`]:request.document?[request.document]:[]
    const sql=`SELECT line_id,ktu,column_label,line_number,'ko' language FROM line_translations WHERE ${squash('translation_ko')} LIKE ? ESCAPE '\\'${scope}
      UNION ALL SELECT line_id,ktu,column_label,line_number,'en' FROM line_translations WHERE ${squash('translation_en')} LIKE ? ESCAPE '\\'${scope}`
    const own=db.prepare(sql).all(like(query),...scopeParams,like(query),...scopeParams) as Array<Omit<Hit,'source'|'label'>>
    hits.push(...own.map(row=>({...row,source:'ugaritic' as const,label:row.ktu??''})))
  }
  const oraccFile=paths.oracc&&existsSync(paths.oracc)?paths.oracc:undefined
  const translations=paths.oraccTranslations&&existsSync(paths.oraccTranslations)?paths.oraccTranslations:undefined
  if(oraccFile&&translations){
    const docs=oraccTextsInUgaritCatalog(paths.ugaritic,oraccFile).filter(doc=>group!==undefined?doc.ktu?.startsWith(`KTU ${group}.`):request.document?doc.ktu===request.document||doc.designation===request.document:true)
    if(docs.length){
      const byId=new Map(docs.map(doc=>[doc.textId,doc]))
      const extra=openPooledReadonly(translations).prepare(`SELECT line_id,text_id FROM line_translations WHERE text_id IN (SELECT value FROM json_each(?)) AND ${squash('translation_en')} LIKE ? ESCAPE '\\'`).all(JSON.stringify(docs.map(doc=>doc.textId)),like(query)) as Array<{line_id:number;text_id:number}>
      for(const row of extra){const doc=byId.get(row.text_id)!;hits.push({...row,source:'oracc',ktu:doc.ktu,label:doc.ktu??doc.designation,language:'en'})}
    }
  }
  if(!file&&!(oraccFile&&translations))return {hits:[],total:0,error:'Ugaritic translation unavailable'}
  // Merge only hit coordinates; fetch translations and token locations for the requested page.
  hits.sort((a,b)=>compareUgariticCatalog(a,b)||a.line_id-b.line_id||b.language.localeCompare(a.language))
  const ownText=file?openPooledReadonly(file).prepare('SELECT translation_ko,translation_en FROM line_translations WHERE line_id=?'):undefined
  const ownToken=source.prepare('SELECT l.tablet_id,w.id,w.word_position FROM lines l LEFT JOIN words w ON w.line_id=l.id WHERE l.id=? ORDER BY w.word_position LIMIT 1')
  const extraText=translations?openPooledReadonly(translations).prepare('SELECT translation_en FROM line_translations WHERE line_id=?'):undefined
  const extraToken=oraccFile?openPooledReadonly(oraccFile).prepare('SELECT l.label,w.id,w.line_token_order FROM lines l LEFT JOIN words w ON w.line_id=l.id WHERE l.id=? ORDER BY w.line_token_order LIMIT 1'):undefined
  const result:VerseSearchHit[]=hits.slice(offset,offset+size).flatMap((row):VerseSearchHit[]=>{
    if(row.source==='oracc'){
      const token=extraToken?.get(row.line_id) as {label:string;id:number|null;line_token_order:number|null}|undefined
      const text=extraText?.get(row.line_id) as {translation_en:string}|undefined
      if(!token||!text)return []
      return [{key:`oracc:${row.line_id}:en`,title:`${row.label} ${token.label}`,language:'en',edition:'English',text:text.translation_en,location:{corpusId:'oracc',catalogCorpus:'ugaritic',documentId:row.text_id,contextUnitId:row.line_id,tokenId:token.id??0,tokenPosition:token.line_token_order??1}}]
    }
    const token=ownToken.get(row.line_id) as {tablet_id:number;id:number|null;word_position:number|null}|undefined
    const text=ownText?.get(row.line_id) as {translation_ko:string;translation_en:string}|undefined
    if(!token||!text)return []
    return [{key:`${row.line_id}:${row.language}`,title:`${row.ktu} ${row.column_label}:${row.line_number}`,language:row.language,edition:row.language==='ko'?'한국어':'English',text:row.language==='ko'?text.translation_ko:text.translation_en,location:{corpusId:'ugaritic',documentId:token.tablet_id,tablet:row.ktu,column:row.column_label,line:row.line_number,contextUnitId:row.line_id,tokenId:token.id??row.line_id,tokenPosition:token.word_position??1}}]
  })
  return {hits:result,total:hits.length}
}

function biblical(paths:VerseSearchPaths,request:VerseSearchRequest,query:string,size:number,offset:number):VerseSearchResult{
  if(!paths.translations||!existsSync(paths.translations))return {hits:[],total:0,error:'translations unavailable'}
  const db=openPooledReadonly(paths.translations),corpus=request.corpusId==='bhs'?'BHS':'NT'
  const where=[`va.corpus=?`,`${squash('t.text')} LIKE ? ESCAPE '\\'`],params:unknown[]=[corpus,like(query)]
  if(request.book){where.push('va.corpus_book=?');params.push(request.book)}
  if(request.book&&request.chapter!==undefined){where.push('va.corpus_chapter=?');params.push(Number(request.chapter))}
  // Filter the translation texts first, then map only the matching verses (CROSS JOIN keeps that order).
  const from=`FROM translations t CROSS JOIN verse_alignment va ON va.translation_code=t.translation_code AND va.target_book_key=t.book_key AND va.target_chapter=t.chapter AND va.target_verse=t.verse WHERE ${where.join(' AND ')}`
  const group='GROUP BY va.corpus_book,va.corpus_chapter,va.corpus_verse,t.translation_code'
  // canonical order: book (by its first alignment row), then chapter and verse; the total comes with the page
  const rows=db.prepare(`SELECT va.corpus_book book,va.corpus_chapter chapter,va.corpus_verse verse,t.translation_code code,group_concat(t.text,' ') text,(SELECT MIN(v2.id) FROM verse_alignment v2 WHERE v2.corpus=va.corpus AND v2.corpus_book=va.corpus_book) book_order,COUNT(*) OVER () total ${from} ${group} ORDER BY book_order,va.corpus_chapter,va.corpus_verse,t.translation_code LIMIT ? OFFSET ?`).all(...params,size,offset) as Array<{book:string;chapter:number;verse:number;code:'KRV'|'WEB';text:string;total:number}>
  const total=rows.length?Number(rows[0].total):offset?Number((db.prepare(`SELECT COUNT(*) n FROM (SELECT 1 ${from} ${group})`).get(...params) as {n:number}).n):0
  const source=request.corpusId==='bhs'?paths.bhs:paths.nt,words=source&&existsSync(source)?openPooledReadonly(source):undefined
  const first=words?.prepare(request.corpusId==='bhs'?'SELECT id,word_number position FROM words WHERE book=? AND chapter=? AND verse=? ORDER BY word_number LIMIT 1':'SELECT id,verse_id,word_position position FROM words WHERE book=? AND chapter=? AND verse=? ORDER BY word_position LIMIT 1')
  const hits:VerseSearchHit[]=rows.map(row=>{
    const token=first?.get(row.book,row.chapter,row.verse) as {id:number;position:number;verse_id?:number}|undefined
    const location:DocumentLocation={corpusId:request.corpusId,book:row.book,chapter:row.chapter,verse:row.verse,contextUnitId:request.corpusId==='bhs'?`${row.book}:${row.chapter}:${row.verse}`:token?.verse_id??`${row.book}:${row.chapter}:${row.verse}`,tokenId:token?.id??0,tokenPosition:token?.position??1}
    return {key:`${row.book}:${row.chapter}:${row.verse}:${row.code}`,book:row.book,chapter:row.chapter,verse:row.verse,language:row.code==='KRV'?'ko':'en',edition:row.code,text:bibleTranslationText(row.text),location}
  })
  return {hits,total}
}

function mishnah(paths:VerseSearchPaths,request:VerseSearchRequest,query:string,size:number,offset:number):VerseSearchResult{
  if(!paths.mishnah||!existsSync(paths.mishnah))return {hits:[],total:0,error:'mishnah unavailable'}
  const db=openPooledReadonly(paths.mishnah)
  const scope:string[]=[],scopeParams:unknown[]=[]
  if(request.chapterId!==undefined){scope.push('seg.chapter_id=?');scopeParams.push(Number(request.chapterId))}
  else if(request.tractateId!==undefined){scope.push('ch.tractate_id=?');scopeParams.push(Number(request.tractateId))}
  // one row per (unit, language); the unit opens at its first aligned Hebrew segment
  const base=`WITH hits AS (
      SELECT u.id unit_id,'en' language,u.plain_text text FROM sefaria_units u WHERE ${squash('u.plain_text')} LIKE ? ESCAPE '\\'
      UNION ALL SELECT k.unit_id,'ko',k.text FROM mishnah_ko_units k WHERE ${squash('k.text')} LIKE ? ESCAPE '\\'),
    placed AS (SELECT h.*,(SELECT a.segment_id FROM sefaria_segment_alignment a WHERE a.unit_id=h.unit_id ORDER BY a.segment_id LIMIT 1) segment_id FROM hits h)
    SELECT p.unit_id,p.language,p.text,p.segment_id,seg.chapter_id,ch.chapter_number,t.id tractate_id,t.name_en tractate,u.unit_number FROM placed p
    JOIN segments seg ON seg.id=p.segment_id JOIN chapters ch ON ch.id=seg.chapter_id JOIN tractates t ON t.id=ch.tractate_id JOIN sefaria_units u ON u.id=p.unit_id
    ${scope.length?'WHERE '+scope.join(' AND '):''}`
  const hasKorean=Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE name='mishnah_ko_units'").get())
  const sql=hasKorean?base:base.replace(/\s*UNION ALL SELECT k\.unit_id[^)]*\)/,')')
  const params=[like(query),...(hasKorean?[like(query)]:[]),...scopeParams]
  const total=Number((db.prepare(`SELECT COUNT(*) n FROM (${sql})`).get(...params) as {n:number}).n)
  const rows=db.prepare(`${sql} ORDER BY seg.chapter_id,seg.row_number,seg.column_number,p.language DESC LIMIT ? OFFSET ?`).all(...params,size,offset) as Array<{unit_id:number;language:'ko'|'en';text:string;segment_id:number;chapter_id:number;chapter_number:number;tractate:string;tractate_id:number;unit_number:number}>
  const token=db.prepare('SELECT id,word_position FROM words WHERE tractate_id=? AND chapter_id=? AND segment_id=? ORDER BY word_position LIMIT 1')
  return {total,hits:rows.map(row=>{const first=token.get(row.tractate_id,row.chapter_id,row.segment_id) as {id:number;word_position:number}|undefined;return {key:`${row.unit_id}:${row.language}`,title:`${row.tractate} ${row.chapter_number}:${row.unit_number}`,language:row.language,edition:row.language==='ko'?'한국어':'Kulp',text:row.text,location:{corpusId:'mishnah',documentId:row.chapter_id,contextUnitId:row.segment_id,tokenId:first?.id??row.segment_id,tokenPosition:first?.word_position??1}}})}
}

function dss(paths:VerseSearchPaths,request:VerseSearchRequest,query:string,size:number,offset:number):VerseSearchResult{
  if(!paths.dssTranslation||!existsSync(paths.dssTranslation)||!paths.dss)return {hits:[],total:0,error:'DSS translation unavailable'}
  const db=openPooledReadonly(paths.dssTranslation),words=openPooledReadonly(paths.dss)
  const scope=request.document?' AND document_designation=?':'',scopeParams=request.document?[request.document]:[]
  const sql=`SELECT dss_line_id,source_reference,'ko' language,translation_ko text FROM line_translations WHERE translation_ko IS NOT NULL AND ${squash('translation_ko')} LIKE ? ESCAPE '\\'${scope}
    UNION ALL SELECT dss_line_id,source_reference,'en',translation_en FROM line_translations WHERE ${squash('translation_en')} LIKE ? ESCAPE '\\'${scope}`
  const params=[like(query),...scopeParams,like(query),...scopeParams]
  const total=Number((db.prepare(`SELECT COUNT(*) n FROM (${sql})`).get(...params) as {n:number}).n)
  const rows=db.prepare(`${sql} ORDER BY dss_line_id,language DESC LIMIT ? OFFSET ?`).all(...params,size,offset) as Array<{dss_line_id:number;source_reference:string;language:'ko'|'en';text:string}>
  const first=words.prepare('SELECT w.id,w.word_position,l.document_occurrence_id FROM lines l LEFT JOIN words w ON w.line_id=l.id WHERE l.id=? ORDER BY w.word_position LIMIT 1')
  return {total,hits:rows.map(row=>{const token=first.get(row.dss_line_id) as {id:number|null;word_position:number|null;document_occurrence_id:number}|undefined;return {key:`${row.dss_line_id}:${row.language}`,title:row.source_reference,language:row.language,edition:row.language==='ko'?'한국어':'Open Dead Sea',text:row.text,location:{corpusId:'dss',documentOccurrenceId:token?.document_occurrence_id,contextUnitId:row.dss_line_id,tokenId:token?.id??row.dss_line_id,tokenPosition:token?.word_position??1}}})}
}

// SQLite LIKE only folds ASCII case. Use the same normalization as the result highlighter.
const translationConnections = new WeakSet<ReturnType<typeof openPooledReadonly>>()
const translationKey = (text: string) => text.replace(/\s+/g, '').toLocaleLowerCase()
function enableTranslationSearch(db: ReturnType<typeof openPooledReadonly>) {
  if (translationConnections.has(db)) return
  db.function('translation_key', {deterministic:true}, (text:unknown) =>
    typeof text === 'string' ? translationKey(text) : '')
  translationConnections.add(db)
}

function oracc(paths:VerseSearchPaths,request:VerseSearchRequest,query:string,size:number,offset:number):VerseSearchResult{
  if(!paths.oracc||!paths.oraccTranslations||!existsSync(paths.oraccTranslations))return {hits:[],total:0,error:'ORACC translation unavailable'}
  const source=openPooledReadonly(paths.oracc),db=openPooledReadonly(paths.oraccTranslations)
  enableTranslationSearch(db)
  const where=['instr(translation_key(translation_en), ?) > 0']
  const params:unknown[]=[translationKey(query)]
  if(request.oraccDocumentId!==undefined){where.unshift('text_id=?');params.unshift(request.oraccDocumentId)}
  else if(request.oraccProject){
    const ids=memoForFile(paths.oracc,`oracc-translation-scope:${request.oraccProject}:${JSON.stringify(request.oraccSubproject)}`,()=>source.prepare(`SELECT t.id FROM texts t JOIN projects p ON p.id=t.project_id WHERE p.project=?${request.oraccSubproject!==undefined?" AND COALESCE(p.subproject,'')=?":''}`).all(request.oraccProject,...(request.oraccSubproject!==undefined?[request.oraccSubproject]:[])) as Array<{id:number}>)
    where.unshift('text_id IN (SELECT value FROM json_each(?))');params.unshift(JSON.stringify(ids.map(r=>r.id)))
  }
  const filter=where.join(' AND ')
  const matches=db.prepare(`SELECT line_id,text_id,source_language FROM line_translations
    WHERE ${filter} ORDER BY line_id`).all(...params) as Array<{line_id:number;text_id:number;source_language:string}>
  const total=matches.length
  const rows=matches.slice(offset,offset+size)
  const translation=db.prepare('SELECT translation_en FROM line_translations WHERE line_id=?')
  const lookup=source.prepare('SELECT t.oracc_id,l.label FROM lines l JOIN texts t ON t.id=l.text_id WHERE l.id=? AND t.id=?')
  const hits:VerseSearchHit[]=rows.flatMap(r=>{
    const row=lookup.get(r.line_id,r.text_id) as {oracc_id:string;label:string}|undefined
    if(!row)return []
    const language=r.source_language==='de'?'de':'en'
    const {translation_en}=translation.get(r.line_id) as {translation_en:string}
    return [{key:`oracc:${r.line_id}`,title:`${row.oracc_id} ${row.label}`,language,
      edition:language==='de'?'Deutsch':'English',text:translation_en,
      location:{corpusId:'oracc',documentId:r.text_id,contextUnitId:r.line_id,tokenId:0,tokenPosition:0}}]
  })
  return {hits,total}
}

const EGYPTIAN_EDITIONS={en:'English',ko:'한국어',de:'Deutsch'} as const
/** Egyptian: the English/Korean sidecar plus the original (mostly German) sentence translations of the source DB. */
function egyptian(paths:VerseSearchPaths,request:VerseSearchRequest,query:string,size:number,offset:number):VerseSearchResult{
  if(!paths.egyptian||!existsSync(paths.egyptian))return {hits:[],total:0,error:'Egyptian corpus unavailable'}
  const source=openPooledReadonly(paths.egyptian),needle=translationKey(query)
  // The 105k source sentences (8 MB of German) are read once per file: a SQL scan would page through the 1.4 GB table each time.
  const sentences=memoForFile(paths.egyptian,'egyptian-verse-search-sentences-v1',()=>(source.prepare('SELECT id,document_occurrence_id doc,translation_de text FROM sentence_occurrences').all() as Array<{id:number;doc:number;text:string|null}>).map(row=>({sid:row.id,doc:row.doc,key:row.text?row.text.replace(/\s+/g,'').toLocaleLowerCase():''})))
  const documentOf=memoForFile(paths.egyptian,'egyptian-verse-search-documents-v1',()=>new Map(sentences.map(row=>[row.sid,row.doc])))
  const scope=request.egyptianEra?new Set(egyptianScopeOccurrenceIds(paths.egyptian,request.egyptianEra,request.egyptianGenre)):undefined
  // Collect only keys first (sentence id + language); texts and positions are read for the visible page.
  const keys:Array<{sid:number;language:'en'|'ko'|'de'}>=sentences.filter(row=>row.key.includes(needle)&&(!scope||scope.has(row.doc))).map(row=>({sid:row.sid,language:'de' as const}))
  const sidecar=paths.egyptianTranslations&&existsSync(paths.egyptianTranslations)?openPooledReadonly(paths.egyptianTranslations):undefined
  if(sidecar){
    enableTranslationSearch(sidecar)
    for(const language of ['en','ko'] as const)for(const row of sidecar.prepare(`SELECT sentence_occurrence_id sid FROM sentence_translations WHERE instr(translation_key(translation_${language}), ?) > 0`).all(needle) as Array<{sid:number}>){
      if(scope&&!scope.has(documentOf.get(row.sid)??-1))continue
      keys.push({sid:row.sid,language})
    }
  }
  const order={en:0,ko:1,de:2}
  keys.sort((a,b)=>a.sid-b.sid||order[a.language]-order[b.language])
  const page=keys.slice(offset,offset+size)
  const german=source.prepare('SELECT translation_de text FROM sentence_occurrences WHERE id=?'),translated=sidecar?.prepare('SELECT translation_en,translation_ko FROM sentence_translations WHERE sentence_occurrence_id=?')
  const position=source.prepare('SELECT so.document_occurrence_id,so.sentence_position,d.title,d.canonical_document_id,wo.id token_id,wo.word_position FROM sentence_occurrences so JOIN document_occurrences o ON o.id=so.document_occurrence_id JOIN documents d ON d.id=o.document_id LEFT JOIN word_occurrences wo ON wo.sentence_occurrence_id=so.id WHERE so.id=? ORDER BY wo.word_position LIMIT 1')
  const hits:VerseSearchHit[]=page.flatMap(({sid,language})=>{
    const at=position.get(sid) as {document_occurrence_id:number;sentence_position:number|null;title:string|null;canonical_document_id:string;token_id:number|null;word_position:number|null}|undefined
    if(!at)return []
    const row=language==='de'?german.get(sid) as {text:string}|undefined:translated?.get(sid) as {translation_en:string;translation_ko:string}|undefined
    const text=!row?'':'text' in row?row.text:language==='ko'?row.translation_ko:row.translation_en
    if(!text)return []
    return [{key:`egyptian:${sid}:${language}`,title:`${at.title||at.canonical_document_id} ${at.sentence_position??''}`.trim(),language,edition:EGYPTIAN_EDITIONS[language],text,location:{corpusId:'egyptian' as const,documentOccurrenceId:at.document_occurrence_id,contextUnitId:sid,tokenId:at.token_id??sid,tokenPosition:at.word_position??1}}]
  })
  return {hits,total:keys.length}
}

const CLASSICAL_METADATA=classicalCatalogMetadata as Record<string,{era?:string;genre?:string}>
const workKeyOf=(urn:unknown)=>String(urn??'').split(':').at(-1)??''
/** Classical Greek: the English translation sidecar, one (the Reader's preferred) translation per work. */
function classicalGreek(paths:VerseSearchPaths,request:VerseSearchRequest,query:string,size:number,offset:number):VerseSearchResult{
  const file=paths.classicalGreekTranslations
  if(!paths.classicalGreek||!existsSync(paths.classicalGreek)||!file||!existsSync(file))return {hits:[],total:0,error:'Classical Greek translation unavailable'}
  const db=openPooledReadonly(file),source=openPooledReadonly(paths.classicalGreek)
  const preferred=memoForFile(file,'classical-greek-preferred-translation-editions',()=>(db.prepare('SELECT te.id FROM translation_editions te WHERE te.id=(SELECT t2.id FROM translation_editions t2 WHERE t2.work_key=te.work_key ORDER BY t2.exact_citation_units DESC,t2.unit_count DESC,t2.id LIMIT 1)').all() as Array<{id:number}>).map(row=>row.id))
  const where=['translation_edition_id IN (SELECT value FROM json_each(?))',"work_citation<>''",`${squash('translation_en')} LIKE ? ESCAPE '\\'`],params:unknown[]=[JSON.stringify(preferred),like(query)]
  let keys:string[]|undefined
  if(request.classicalWorkId!==undefined)keys=(source.prepare('SELECT cts_work_urn FROM works WHERE id=?').all(request.classicalWorkId) as Array<{cts_work_urn:string}>).map(row=>workKeyOf(row.cts_work_urn))
  else if(request.classicalAuthorId!==undefined)keys=(source.prepare('SELECT cts_work_urn FROM works WHERE author_id=?').all(request.classicalAuthorId) as Array<{cts_work_urn:string}>).map(row=>workKeyOf(row.cts_work_urn))
  else if(request.classicalEra)keys=Object.entries(CLASSICAL_METADATA).filter(([,meta])=>(meta.era??'unknown')===request.classicalEra&&(!request.classicalGenre||(meta.genre||'Unclassified')===request.classicalGenre)).map(([key])=>key)
  if(keys){where.push('work_key IN (SELECT value FROM json_each(?))');params.push(JSON.stringify(keys))}
  const rows=db.prepare(`SELECT work_key,work_citation,translation_en,COUNT(*) OVER () total FROM passage_translations WHERE ${where.join(' AND ')} ORDER BY id LIMIT ? OFFSET ?`).all(...params,size,offset) as Array<{work_key:string;work_citation:string;translation_en:string;total:number}>
  const total=rows.length?Number(rows[0].total):offset?Number((db.prepare(`SELECT count(*) n FROM passage_translations WHERE ${where.join(' AND ')}`).get(...params) as {n:number}).n):0
  const passage=source.prepare('SELECT p.id passage_id,e.id edition_id,w.id work_id,w.title,a.canonical_name author FROM works w JOIN editions e ON e.work_id=w.id JOIN passages p ON p.edition_id=e.id AND p.citation=? JOIN authors a ON a.id=w.author_id WHERE w.cts_work_urn=? ORDER BY e.urn LIMIT 1')
  const hits:VerseSearchHit[]=rows.flatMap(row=>{
    const at=passage.get(row.work_citation,`urn:cts:greekLit:${row.work_key}`) as {passage_id:number;edition_id:number;work_id:number;title:string;author:string}|undefined
    if(!at)return []
    return [{key:`grc:${row.work_key}:${row.work_citation}`,title:`${at.author} · ${at.title} ${row.work_citation}`,language:'en' as const,edition:'English',text:row.translation_en,location:{corpusId:'classical_greek' as const,editionId:at.edition_id,workId:at.work_id,contextUnitId:at.passage_id,tokenId:at.passage_id,tokenPosition:1}}]
  })
  return {hits,total}
}
