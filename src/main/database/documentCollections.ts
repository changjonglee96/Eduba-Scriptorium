import {createHash} from "node:crypto"
import {browseCollectionGenres,collectionGenreEntries} from './collectionGenreCatalog'
import type Database from 'better-sqlite3'
import {sidecarPassageTranslations} from './passageTranslationStore'
import {randomUUID} from 'node:crypto'
import {iipDocumentTranslations} from './extraBiblicalTranslation'
import {memoForFile,openPooledReadonly} from './readonlyPool'
import type {ContextToken,CorpusContext,CorpusSearchResult,DocumentLocation,DocumentReaderData,DocumentReaderRequest,DocumentReaderUnit,LibraryBrowseRequest,LibraryBrowseResult,LibraryEntry,SearchCondition,TranslationPlacement} from '../../shared/types'
import {collectionSourceReferences,pgpLineText,projectCollectionXml,projectPgpLine} from './collectionText'
import {collectionFolderName,pgpFolderName,pgpSectionLabel,DSS_SECTARIAN_SQL} from '../../shared/collectionPresentation'

export type CollectionCorpus='cairo_geniza'|'extra_biblical'
type Row=Record<string,any>
type SourceBlock={document:string;title:string;id:string;label:string;text:string;language:string;/** Raw PGP line kept by the search index, whose tokens are projected only for shown results. */pgpLine?:string;translation?:string;translations?:Array<{id:number;languageCode:string;languageLabel:string;text:string;parallelPassage?:boolean}>;tokens?:ContextToken[];edition?:string;labelOnly?:boolean;sourceBlockId?:string;sourceXmlId?:string;sourceAna?:string[];translationPlacement?:TranslationPlacement}
const plain=(value:unknown)=>String(value??'').replace(/<br\s*\/?\s*>/gi,'\n').replace(/<\/(?:p|li|div)>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim()
export const collectionSearchKey=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').normalize('NFC').toLowerCase().replace(/ς/g,'σ')
// Source collection tokens have derived, namespaced IDs; database source IDs
// are kept in document/context identities and never remapped to other corpora.
// Stable synthetic ids for sidecar passage translations (block ids are strings such as 'pgp:153:l15').
function passageTranslationNumber(blockId:string,language:string){let hash=0;for(const char of blockId)hash=(hash*31+char.codePointAt(0)!)%1_000_000_007;return -(7_000_000_000+hash*2+(language==='en'?1:0))}
function unit(block:SourceBlock):DocumentReaderUnit{
  const words=[...block.text.matchAll(/\S+/gu)]
  return {id:block.id,label:block.label,labelOnly:block.labelOnly,translationPlacement:block.translationPlacement,groupLabel:block.edition,primaryText:block.text,tokens:block.tokens??words.map((match,index)=>({id:`${block.id}:w${index+1}`,position:index+1,surface:match[0],trailer:block.text.slice((match.index??0)+match[0].length,words[index+1]?.index??block.text.length),language:block.language})),...(block.translation?{sourceTranslations:[{id:0,languageCode:'en',languageLabel:'English',text:block.translation}]}:{}),...(block.translations?.length?{sourceTranslations:[...(block.translation?[{id:0,languageCode:'en',languageLabel:'English',text:block.translation}]:[]),...block.translations]}:{})}
}
function location(corpus:CollectionCorpus,block:SourceBlock):DocumentLocation{return {corpusId:corpus,documentId:block.document,contextUnitId:block.id,tokenId:`${block.id}:w1`,tokenPosition:1}}
function context(corpus:CollectionCorpus,block:SourceBlock):CorpusContext{
  const row=unit(block),loc=location(corpus,block)
  return {type:'line',primaryText:block.text,translation:block.translation,primaryLabel:'Text',translationLabel:block.translation?'English':undefined,reference:`${block.title} ${block.label}`,contextUnitId:block.id,source:corpus==='cairo_geniza'?'PGP':'IIP',targetTokenId:loc.tokenId,targetTokenPosition:1,tokens:row.tokens,location:loc}
}
const pgpToken=(token:ContextToken):ContextToken=>({...token,language:'he'})
function pgpBlocks(file:string,document?:string,lean=false):SourceBlock[]{
  const db=openPooledReadonly(file),where=document?' AND t.pgpid=?':'',rows=db.prepare(`SELECT t.text_id,t.pgpid,t.content,d.shelfmark FROM texts t JOIN documents d ON d.pgpid=t.pgpid WHERE t.format='txt' AND t.text_kind='transcription'${where} ORDER BY CAST(t.pgpid AS INTEGER),t.text_id`).all(...(document?[document]:[])) as Row[]
  return rows.flatMap(row=>{
    const lines=String(row.content??'').split(/\r?\n/),prefix=`pgp:${row.text_id}`
    let section='',lineNumber=0
    return lines.flatMap((text,index)=>{
      if(!text.trim())return []
      const heading=pgpSectionLabel(text)
      if(heading){section=heading;lineNumber=0}else lineNumber++
      const id=`${prefix}:l${index+1}`,label=heading??(section?`${section}:${lineNumber}`:String(index+1)),common={document:String(row.pgpid),title:row.shelfmark||`PGPID ${row.pgpid}`,id,label,labelOnly:Boolean(heading),language:'he',edition:`PGP transcription ${row.text_id}`}
      if(lean)return [{...common,text:heading?'':pgpLineText(text,id),...(heading?{}:{pgpLine:text})}]
      const projected=heading?undefined:projectPgpLine(text,id)
      return [{...common,text:heading?'':projected!.text,tokens:projected?.tokens.map(pgpToken)}]
    })
  })
}
function iipBlocks(file:string,document?:string):SourceBlock[]{
  const db=openPooledReadonly(file),rows=db.prepare(`SELECT b.iip_id,b.block_no,b.text_content,b.xml_lang,b.xml_id,b.ana,${document?'b.raw_xml,':''}i.main_language FROM text_blocks b JOIN inscriptions i ON i.iip_id=b.iip_id
    WHERE b.block_type='edition' AND NULLIF(TRIM(b.text_content),'') IS NOT NULL ${document?'AND b.iip_id=?':''}
    AND CASE b.subtype WHEN 'transcription' THEN 0 WHEN 'diplomatic' THEN 1 WHEN 'transcription_segmented' THEN 2 ELSE 3 END=(SELECT MIN(CASE b2.subtype WHEN 'transcription' THEN 0 WHEN 'diplomatic' THEN 1 WHEN 'transcription_segmented' THEN 2 ELSE 3 END) FROM text_blocks b2 WHERE b2.iip_id=b.iip_id AND b2.block_type='edition' AND NULLIF(TRIM(b2.text_content),'') IS NOT NULL)
    ORDER BY b.iip_id,b.block_no`).all(...(document?[document]:[])) as Row[]
  return rows.flatMap(row=>{
    const prefix=`iip:${row.iip_id}:b${row.block_no}`,language=row.xml_lang==='grc'||(!row.xml_lang&&row.main_language==='grc')?'grc':'he'
    const projected=document?projectCollectionXml(String(row.raw_xml),prefix):undefined
    const lines=projected??String(row.text_content).split(/\r?\n/).flatMap((text,index)=>text.trim()?[{label:String(index+1),text,tokens:undefined}]:[])
    return lines.map(line=>({document:row.iip_id,title:row.iip_id,id:`${prefix}:l${line.label}`,label:line.label,text:line.text,language,tokens:line.tokens?.map(token=>({...token,language})),sourceBlockId:String(row.block_no),sourceXmlId:String(row.xml_id??''),sourceAna:String(row.ana??'').split(/\s+/u).map((value:string)=>value.replace(/^#/u,'')).filter(Boolean)}))
  })
}
/** `lean` (search index): PGP lines keep their raw text instead of projected tokens (about 200 MB less for the whole Geniza). */
export function collectionBlocks(file:string,corpus:CollectionCorpus,document?:string,lean=false):SourceBlock[]{return corpus==='cairo_geniza'?pgpBlocks(file,document,lean):iipBlocks(file,document)}

function collectionFolders(file:string,corpus:CollectionCorpus,lang:string){
  return memoForFile(file,`collection-folders:${lang}`,()=>{
    const db=openPooledReadonly(file),pgp=corpus==='cairo_geniza'
    const where=lang?(pgp?"WHERE lower(COALESCE(languages_primary,'')||','||COALESCE(languages_secondary,'')) LIKE ?":'WHERE EXISTS(SELECT 1 FROM json_each(text_languages_json) WHERE value=?)'):''
    const rows=db.prepare(`SELECT ${pgp?'pgpid id,shelfmark name':'iip_id id,iip_id name'} FROM ${pgp?'documents':'inscriptions'} ${where}`).all(...(lang?[pgp?(lang==='arc'?'%aramaic%':'%hebrew%'):lang]:[])) as Array<{id:string|number;name:string}>
    // Geniza folders hold their documents in shelfmark order (natural numbers), whatever their PGPID.
    if(pgp)rows.sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}))
    const groups=new Map<string,Array<string|number>>()
    for(const row of rows){const name=pgp?pgpFolderName(row.name):collectionFolderName(row.name),ids=groups.get(name)??[];ids.push(row.id);groups.set(name,ids)}
    return groups
  })
}

/** Mirrors the language-folder catalog order, including the ETCBC→IIP
 * boundary. Navigation scope does not change the persisted source identity. */
/** Folder names of one language in Library catalog order (ETCBC folders first for IIP Hebrew, then numeric name order). */
function orderedCollectionFolders(file:string,corpus:CollectionCorpus,lang:string,extraPath?:string){
  const counts=new Map([...collectionFolders(file,corpus,lang)].map(([name,ids])=>[name,ids.length]))
  const etcbcFolders=new Set<string>()
  if(corpus==='extra_biblical'&&extraPath&&lang==='he')for(const row of openPooledReadonly(extraPath).prepare(`SELECT d.canonical_designation name FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE d.canonical_designation NOT IN ${DSS_SECTARIAN_SQL}`).all() as Array<{name:string}>){const name=collectionFolderName(row.name);etcbcFolders.add(name);counts.set(name,(counts.get(name)??0)+1)}
  return [...counts].sort(([a],[b])=>Number(etcbcFolders.has(b))-Number(etcbcFolders.has(a))||a.localeCompare(b,'en',{numeric:true}))
}

/** Mirrors the language-folder catalog order, including the ETCBC→IIP
 * boundary. Navigation scope does not change the persisted source identity.
 * At a folder's first/last document, Previous/Next continue into the neighbouring
 * folder of the same language (Moss. I,A.2 → Moss. Ia,4). */
export function collectionNeighbours(file:string,location:DocumentLocation,extraPath?:string):Pick<DocumentReaderData,'previous'|'next'>{
  if(location.collectionCatalogView==='genre'){
    const source=location.collectionSource??(location.corpusId==='cairo_geniza'?'pgp':'iip'),path=source==='etcbc'?extraPath:file
    if(!path)return {}
    const genreEntries=source==='pgp'?collectionGenreEntries(path,source,location.collectionGenre,location.collectionLanguage):[
      ...collectionGenreEntries(file,'iip',location.collectionGenre,location.collectionLanguage),
      ...(extraPath?collectionGenreEntries(extraPath,'etcbc',location.collectionGenre,location.collectionLanguage):[])
    ].sort((a,b)=>a.label.localeCompare(b.label,'en',{numeric:true}))
    const entries=genreEntries.flatMap(entry=>entry.location?[entry.location]:[])
    const at=entries.findIndex(entry=>entry.corpusId===location.corpusId&&(source==='etcbc'?entry.documentOccurrenceId===location.documentOccurrenceId:String(entry.documentId)===String(location.documentId)))
    return at<0?{}:{previous:entries[at-1],next:entries[at+1]}
  }
  const isPgp=location.corpusId==='cairo_geniza',lang=location.collectionLanguage,group=location.collectionGroup,corpus:CollectionCorpus=isPgp?'cairo_geniza':'extra_biblical'
  const listFor=(group:string|undefined):DocumentLocation[]=>{
    const entries=memoForFile(file,`collection-navigation:${lang??'all'}:${group??''}`,()=>{
      const db=openPooledReadonly(file),where=lang?(isPgp?"WHERE lower(COALESCE(languages_primary,'')||','||COALESCE(languages_secondary,'')) LIKE ?":'WHERE EXISTS(SELECT 1 FROM json_each(text_languages_json) WHERE value=?)'):''
      const params=lang?[isPgp?(lang==='arc'?'%aramaic%':'%hebrew%'):lang]:[]
      const groupWhere=group?`${where?'AND':'WHERE'} ${isPgp?'pgpid':'iip_id'} IN (SELECT value FROM json_each(?))`:''
      const rows=db.prepare(`SELECT ${isPgp?'pgpid':'iip_id'} id FROM ${isPgp?'documents':'inscriptions'} ${where} ${groupWhere} ORDER BY ${isPgp?'CAST(pgpid AS INTEGER)':'iip_id'}`).all(...params,...(group?[JSON.stringify(collectionFolders(file,corpus,lang??'').get(group)??[])]:[])) as Array<{id:string|number}>
      if(isPgp&&group){const order=new Map((collectionFolders(file,corpus,lang??'').get(group)??[]).map((id,index)=>[String(id),index]));rows.sort((a,b)=>(order.get(String(a.id))??0)-(order.get(String(b.id))??0))}
      return rows.map(row=>{const id=String(row.id);return {corpusId:corpus,documentId:id,contextUnitId:`document:${id}`,tokenId:`document:${id}`,tokenPosition:1,...(lang?{collectionLanguage:lang}:{}),...(group?{collectionGroup:group}:{})}})
    })
    const extra:DocumentLocation[]=!isPgp&&extraPath&&(!lang||lang==='he')?memoForFile(extraPath,`extra-navigation:${lang??'all'}:${group??''}`,()=>{
      const db=openPooledReadonly(extraPath)
      const rows=db.prepare(`SELECT o.id,d.id document_id,d.canonical_designation FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE d.canonical_designation NOT IN ${DSS_SECTARIAN_SQL} ORDER BY d.canonical_designation`).all() as Row[]
      return rows.filter(row=>!group||collectionFolderName(row.canonical_designation)===group).flatMap(row=>{const first=db.prepare('SELECT id,line_id,word_position FROM words WHERE document_occurrence_id=? ORDER BY id LIMIT 1').get(row.id) as Row|undefined;return first?[{corpusId:'dss_extrabiblical' as const,documentId:row.document_id,documentOccurrenceId:row.id,contextUnitId:first.line_id,tokenId:first.id,tokenPosition:first.word_position,...(lang?{collectionLanguage:lang}:{}),...(group?{collectionGroup:group}:{})}]:[]})
    }):[]
    return [...extra,...entries]
  }
  const all=listFor(group),index=all.findIndex(entry=>entry.corpusId===location.corpusId&&(entry.corpusId==='dss_extrabiblical'?entry.documentOccurrenceId===location.documentOccurrenceId:String(entry.documentId)===String(location.documentId)))
  if(index<0)return {}
  let previous:DocumentLocation|undefined=all[index-1],next:DocumentLocation|undefined=all[index+1]
  if(group&&lang&&(!previous||!next)){
    const folders=orderedCollectionFolders(file,corpus,lang,extraPath).map(([name])=>name),at=folders.indexOf(group)
    if(at>=0){
      for(let i=at+1;!next&&i<folders.length;i++)next=listFor(folders[i])[0]
      for(let i=at-1;!previous&&i>=0;i--)previous=listFor(folders[i]).at(-1)
    }
  }
  return {previous,next}
}

export function loadCollectionReader(file:string,request:DocumentReaderRequest,extraPath?:string,translationPath?:string):DocumentReaderData{
  const corpus=request.corpusId as CollectionCorpus,doc=String(request.location.documentId??''),db=openPooledReadonly(file)
  const record=db.prepare(corpus==='cairo_geniza'?'SELECT * FROM documents WHERE pgpid=?':'SELECT * FROM inscriptions WHERE iip_id=?').get(doc) as Row|undefined
  if(!record)throw Error(`${corpus==='cairo_geniza'?'PGP document':'IIP inscription'} not found: ${doc}`)
  const blocks=collectionBlocks(file,corpus,doc),notes:NonNullable<DocumentReaderData['sourceNotes']>=[]
  if(corpus==='cairo_geniza'){
    const translations=db.prepare("SELECT text_id,content FROM texts WHERE pgpid=? AND text_kind='translation' AND format='txt' AND NULLIF(TRIM(content),'') IS NOT NULL ORDER BY text_id").all(doc) as Row[]
    const hebrewFootnotes=db.prepare("SELECT footnote_id,content,source,url FROM footnotes WHERE document_id=? AND doc_relation='Digital Translation' AND NULLIF(TRIM(content),'') IS NOT NULL ORDER BY footnote_id").all(doc) as Row[]
    for(const note of hebrewFootnotes){
      const content=plain(note.content)
      if((content.match(/[א-ת]/gu)?.length??0)<=(content.match(/[A-Za-z]/gu)?.length??0))continue
      if(translations.some(row=>plain(row.content).replace(/\s+/gu,' ')===content.replace(/\s+/gu,' ')))continue
      translations.push({text_id:-Number(note.footnote_id),content:note.content,attribution:note.source,sourceUrl:note.url})
    }
    let bilingual:Row[]=[],documentKorean=new Map<number,string>(),hebrewDerived=new Map<number,{en:string;ko:string}>()
    const integrated=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='cairo_translations'").get()
    if(translationPath){
      try{
        const sidecar=openPooledReadonly(translationPath),hasTranslations=sidecar.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='translations'").get()
        if(hasTranslations)bilingual=sidecar.prepare('SELECT source_text_id,source_line_no,source_line,source_line_sha256,alignment_confidence,translation_text_id,translation_en,translation_ko FROM translations WHERE pgpid=? ORDER BY translation_text_id,source_text_id,source_line_no').all(doc) as Row[]
        const hasDocuments=sidecar.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='document_translations'").get()
        if(hasDocuments){
          const found=sidecar.prepare('SELECT translation_text_id,source_translation_sha256,translation_ko FROM document_translations WHERE pgpid=?').all(doc) as Row[]
          const sourceHashLookup=db.prepare('SELECT source_sha256 FROM texts WHERE text_id=?')
          const sourceHashes=new Map<number,string>(translations.map(row=>[Number(row.text_id),String((sourceHashLookup.get(row.text_id) as Row|undefined)?.source_sha256??'')]))
          for(const row of found)if(sourceHashes.get(Number(row.translation_text_id))===row.source_translation_sha256&&String(row.translation_ko??'').trim())documentKorean.set(Number(row.translation_text_id),String(row.translation_ko))
        }
        const hasHebrewDerived=sidecar.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='hebrew_derived_translations'").get()
        if(hasHebrewDerived){
          const found=sidecar.prepare('SELECT translation_text_id,source_translation_sha256,translation_en,translation_ko FROM hebrew_derived_translations WHERE pgpid=?').all(doc) as Row[]
          const sourceHashLookup=db.prepare('SELECT source_sha256 FROM texts WHERE text_id=? AND pgpid=? AND text_kind=\'translation\' AND format=\'txt\'')
          for(const row of found){
            const id=Number(row.translation_text_id)
            const note=id<0?hebrewFootnotes.find(item=>Number(item.footnote_id)===-id):undefined
            const source=note?{source_sha256:createHash('sha256').update(String(note.content)).digest('hex')}:sourceHashLookup.get(id,doc) as Row|undefined
            if(source?.source_sha256===row.source_translation_sha256&&String(row.translation_en??'').trim()&&String(row.translation_ko??'').trim())hebrewDerived.set(Number(row.translation_text_id),{en:String(row.translation_en),ko:String(row.translation_ko)})
          }
        }
      }catch{/* An unavailable optional translation sidecar leaves the PGP English text readable. */}
    }
    if(!bilingual.length&&integrated)bilingual=db.prepare('SELECT source_text_id,source_line_no,source_line,source_line_sha256,alignment_confidence,translation_text_id,translation_en,translation_ko FROM cairo_translations WHERE pgpid=? ORDER BY translation_text_id,source_text_id,source_line_no').all(doc) as Row[]
    const classifiedTranslations=translations.map(row=>{
      const text=plain(row.content),hebrew=(text.match(/[\u0590-\u05ff]/gu)??[]).length,arabic=(text.match(/[\u0600-\u06ff]/gu)??[]).length,latin=(text.match(/[A-Za-z]/gu)??[]).length
      return {row,text,languageCode:hebrew>latin?'he':arabic>latin?'ar':'en'}
    })
    classifiedTranslations.sort((a,b)=>Number(b.languageCode==='he')-Number(a.languageCode==='he'))
    for(const {row,text,languageCode} of classifiedTranslations){

      const derived=languageCode==='he'?hebrewDerived.get(Number(row.text_id)):undefined
      // PGP document translations retain their own identity and explicit
      // document scope; the Reader can put them beside the fragment without
      // claiming a line-by-line correspondence.
      const fullKorean=documentKorean.get(Number(row.text_id))
      const lineKorean=bilingual.filter(item=>Number(item.translation_text_id)===Number(row.text_id)).map(item=>String(item.translation_ko??'')).filter(Boolean).join('\n')
      blocks.push({document:doc,title:String(record.shelfmark??doc),id:`pgp:${doc}:translation:${row.text_id}`,translationPlacement:{kind:'document',startUnitId:blocks.find(b=>!b.labelOnly)?.id??''},label:'Trans.',text:'',language:languageCode,labelOnly:true,translations:[{id:Number(row.text_id),languageCode,languageLabel:'',text},...(derived?[{id:Number(row.text_id)+1000000,languageCode:'en',languageLabel:'',text:derived.en},{id:Number(row.text_id)+2000000,languageCode:'ko',languageLabel:'',text:derived.ko}]:[]),...((fullKorean||lineKorean)?[{id:-Number(row.text_id),languageCode:'ko',languageLabel:'',text:fullKorean??lineKorean}]:[])]})
    }
    // Directly translated rows have no native PGP English text_id, but many
    // were aligned to an exact numbered Hebrew line. Attach those translations
    // to that source unit instead of rendering them as one block at document end.
    const direct=bilingual.filter(item=>item.translation_text_id===null)
    const sourceLines=new Map<number,string[]>()
    for(const textId of new Set(direct.map(item=>Number(item.source_text_id)))){
      const source=db.prepare("SELECT content FROM texts WHERE text_id=? AND pgpid=? AND text_kind='transcription' AND format='txt'").get(textId,doc) as {content:string}|undefined
      if(source)sourceLines.set(textId,source.content.split(/\r?\n/))
    }
    const unplaced:Row[]=[]
    for(const item of direct){
      const textId=Number(item.source_text_id),lineNo=Number(item.source_line_no),expected=String(item.source_line??''),actual=sourceLines.get(textId)?.[lineNo]
      const target=blocks.find(block=>block.id===`pgp:${textId}:l${lineNo+1}`)
      if(!target||!expected||actual!==expected){unplaced.push(item);continue}
      target.translations??=[]
      target.translations.push({id:Number(item.source_text_id)*1_000_000+lineNo,languageCode:'en',languageLabel:'',text:String(item.translation_en??'')})
      if(String(item.translation_ko??'').trim())target.translations.push({id:-(Number(item.source_text_id)*1_000_000+lineNo),languageCode:'ko',languageLabel:'',text:String(item.translation_ko)})
    }
    if(unplaced.length)blocks.push({document:doc,title:String(record.shelfmark??doc),id:`pgp:${doc}:translation:curated`,translationPlacement:{kind:'document',startUnitId:blocks.find(block=>!block.labelOnly)?.id??''},label:'Trans.',text:'',language:'en',labelOnly:true,translations:[{id:0,languageCode:'en',languageLabel:'',text:unplaced.map(item=>String(item.translation_en??'')).join('\n')},{id:1,languageCode:'ko',languageLabel:'',text:unplaced.map(item=>String(item.translation_ko??'')).join('\n')}]})
  }
  const curated=corpus==='extra_biblical'?iipDocumentTranslations(file,translationPath,doc):[]
  if(curated.length&&!blocks.some(block=>!block.labelOnly&&block.text.trim()))notes.push({id:'translation-source-unavailable',title:'Translation source',text:'Readable source transcription is unavailable. These document-level translations are based on the existing English translation and require review. 원문 전사가 없어 기존 영어 번역을 바탕으로 작성한 문서 단위 번역이며 검토가 필요합니다.'})
  if(curated.length)blocks.push({document:doc,title:doc,id:`iip:${doc}:translation:curated`,translationPlacement:{kind:'document',startUnitId:blocks.find(b=>!b.labelOnly)?.id??''},label:'Trans.',text:'',language:'en',labelOnly:true,translations:curated})
  if(corpus==='extra_biblical'&&!curated.length){
    const translations=db.prepare("SELECT block_no,raw_xml,text_content FROM text_blocks WHERE iip_id=? AND block_type='translation' AND NULLIF(TRIM(text_content),'') IS NOT NULL ORDER BY block_no").all(doc) as Row[]
    const placed=new Set<number>()
    for(const row of translations){
      const references=collectionSourceReferences(String(row.raw_xml??''))
      let target=references.corresp.map(id=>blocks.find(block=>block.sourceXmlId===id)?.sourceBlockId).find(Boolean)
      if(!target&&references.ana.length){
        const candidates=new Set(blocks.filter(block=>block.sourceBlockId&&block.sourceAna?.some(key=>references.ana.includes(key))).map(block=>block.sourceBlockId!))
        if(candidates.size===1)target=[...candidates][0]
      }
      if(!target)continue
      let lastIndex=-1
      for(let index=blocks.length-1;index>=0;index--)if(blocks[index].sourceBlockId===target){lastIndex=index;break}
      if(lastIndex<0)continue
      const insertionIndex=lastIndex+1
      const existing=blocks[insertionIndex]?.labelOnly&&blocks[insertionIndex]?.sourceBlockId===`translation:${target}`?blocks[insertionIndex]:undefined
      const translationBlock=existing??{document:doc,title:doc,id:`iip:${doc}:translation:${row.block_no}`,translationPlacement:{kind:'block' as const,startUnitId:blocks.find(b=>b.sourceBlockId===target)?.id??''},label:'Trans.',text:'',language:'en',labelOnly:true,sourceBlockId:`translation:${target}`,translations:[]}
      if(!existing)blocks.splice(insertionIndex,0,translationBlock)
      translationBlock.translations??=[]
      translationBlock.translations.push({id:Number(row.block_no),languageCode:'en',languageLabel:'',text:plain(row.text_content)})
      placed.add(Number(row.block_no))
    }
    const unmatched=translations.filter(row=>!placed.has(Number(row.block_no))).map(row=>({id:Number(row.block_no),languageCode:'en',languageLabel:'',text:plain(row.text_content)}))
    if(unmatched.length)blocks.push({document:doc,title:doc,id:`iip:${doc}:translation:unmatched`,translationPlacement:{kind:'document',startUnitId:blocks.find(b=>!b.labelOnly)?.id??''},label:'Trans.',text:'',language:'en',labelOnly:true,translations:unmatched})
  }
  // 1.0.13: parallel-passage translations moved out of Parallels.sqlite into this corpus's sidecar.
  // They attach to their exact source line, after any line translation already present for that language.
  if(translationPath){
    const passages=sidecarPassageTranslations(corpus,translationPath)
    for(const block of blocks){
      const rows=block.labelOnly?undefined:passages.get(block.id)
      if(!rows?.length)continue
      block.translations??=[]
      for(const row of rows){
        if(block.translations.some(item=>item.languageCode===row.language_code&&item.text.trim()===row.text.trim()))continue
        block.translations.push({id:passageTranslationNumber(block.id,row.language_code),languageCode:row.language_code,languageLabel:'',text:row.text,parallelPassage:true})
      }
    }
  }
  const units=blocks.map(unit)
  if(corpus==='cairo_geniza'){
    for(const row of db.prepare("SELECT * FROM footnotes WHERE document_id=? AND COALESCE(doc_relation,'')<>'Digital Edition' AND (NULLIF(notes,'') IS NOT NULL OR NULLIF(emendations,'') IS NOT NULL OR NULLIF(content,'') IS NOT NULL)").all(doc) as Row[]){
      if(row.doc_relation==='Digital Translation'&&(String(row.content).match(/[א-ת]/gu)?.length??0)>(String(row.content).match(/[A-Za-z]/gu)?.length??0))continue
      notes.push({id:`footnote:${row.footnote_id}`,title:row.source||'Source edition',text:[row.content,row.notes,row.emendations].filter(Boolean).join('\n'),url:row.url||undefined})
    }
    if(record.description)notes.push({id:'description',title:'Description',text:plain(record.description)})
    for(const row of db.prepare('SELECT * FROM annotations WHERE pgpid=? ORDER BY annotation_file_id').all(doc) as Row[]){
      try{const data=JSON.parse(row.content_json);for(const [index,item] of (data.resources??[]).entries()){
        // IIIF transcription bodies are source text layers, not independent
        // commentary. Preserve genuinely commenting bodies without duplicates.
        const bodies=Array.isArray(item.body)?item.body:[item.body??item.resource]
        if(String(item.motivation??'').includes('comment'))for(const body of bodies)if(body?.value||body?.chars)notes.push({id:`iiif:${row.annotation_file_id}:${index}`,title:'Annotation',text:plain(body.value??body.chars),url:item.id??item['@id']})
      }}catch{/* malformed optional source annotation cannot prevent reading */}
    }
  }else{
    for(const row of db.prepare("SELECT * FROM text_blocks WHERE iip_id=? AND block_type='commentary' ORDER BY block_no").all(doc) as Row[]){
      if(!String(row.text_content??'').trim())continue
      notes.push({id:`iip:${row.block_no}`,title:'Commentary',text:plain(row.text_content)})
    }
    if(record.description)notes.push({id:'description',title:'Description',text:plain(record.description)})
  }
  const selected=units.find(row=>String(row.id)===String(request.location.contextUnitId))??units.find(unit=>!unit.labelOnly)??units[0]
  const language=corpus==='cairo_geniza'?'he':record.main_language==='grc'?'grc':'he'
  const token=selected?.tokens.find(token=>String(token.id)===String(request.location.tokenId))??selected?.tokens[0]
  return {corpusId:corpus,title:corpus==='cairo_geniza'?record.shelfmark||`PGPID ${doc}`:doc,subtitle:corpus==='cairo_geniza'?`PGPID ${doc}`:record.settlement||undefined,source:corpus==='cairo_geniza'?'PGP':'IIP',metadata:{language},units:units.length?units:[{id:`metadata:${doc}`,label:'',primaryText:'No transcription available',tokens:[]}],sourceNotes:notes,...collectionNeighbours(file,request.location,extraPath),location:{...request.location,corpusId:corpus,documentId:doc,...(selected?{contextUnitId:selected.id,tokenId:token?.id??selected.id,tokenPosition:token?.position??1}: {})}}
}

export function browseCollection(file:string,request:LibraryBrowseRequest,extraPath?:string):LibraryBrowseResult{
  if(request.parent?.catalogView==='genre'&&!request.query?.trim())return browseCollectionGenres(file,request,extraPath)
  const started=Date.now(),corpus=request.corpusId as CollectionCorpus,db=openPooledReadonly(file),isPgp=corpus==='cairo_geniza',lang=String(request.parent?.language??''),group=String(request.parent?.group??''),query=request.query?.trim(),page=Math.max(1,request.page??1),size=Math.min(100,Math.max(10,request.pageSize??50))
  const scalarCount=(database:Database.Database,sql:string,...params:unknown[])=>Number((database.prepare(sql).get(...params) as {total:number}|undefined)?.total??0)
  const countForLanguage=(language:string)=>{
    const sourceCount=scalarCount(db,isPgp
      ? "SELECT COUNT(*) total FROM documents WHERE lower(COALESCE(languages_primary,'')||','||COALESCE(languages_secondary,'')) LIKE ?"
      : 'SELECT COUNT(*) total FROM inscriptions WHERE EXISTS(SELECT 1 FROM json_each(text_languages_json) WHERE value=?)',isPgp?(language==='arc'?'%aramaic%':'%hebrew%'):language)
    if(isPgp||!extraPath||language!=='he')return sourceCount
    const extraDb=openPooledReadonly(extraPath),extraCount=scalarCount(extraDb,`SELECT COUNT(DISTINCT o.id) total FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE d.canonical_designation NOT IN ${DSS_SECTARIAN_SQL}`)
    return sourceCount+extraCount
  }
  const corpusCount=()=>isPgp?scalarCount(db,'SELECT COUNT(*) total FROM documents'):scalarCount(db,'SELECT COUNT(*) total FROM inscriptions')+(extraPath?scalarCount(openPooledReadonly(extraPath),`SELECT COUNT(DISTINCT o.id) total FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE d.canonical_designation NOT IN ${DSS_SECTARIAN_SQL}`):0)
  if(!query&&!lang){const languages=isPgp?[['he','Hebrew'],['arc','Aramaic']]:[['he','Hebrew'],['arc','Aramaic'],['grc','Greek']];return {entries:languages.map(([key,label])=>({key,label,subtitle:`${countForLanguage(key)} documents`,kind:'group',child:{...request,level:'collections',parent:{language:key},page:1}})),total:languages.length,page:1,pageSize:languages.length,documentCount:corpusCount(),hierarchy:['language','collection','document'],queryMs:Date.now()-started}}
  if(!query&&lang&&request.level==='collections'){
    const folders=orderedCollectionFolders(file,corpus,lang,extraPath),offset=(page-1)*size
    return {entries:folders.slice(offset,offset+size).map(([name,count])=>({key:name,label:name,subtitle:`${count} documents`,kind:'group',child:{...request,level:'documents',parent:{language:lang,group:name},page:1}})),total:folders.length,page,pageSize:size,documentCount:folders.reduce((sum,[,count])=>sum+count,0),hierarchy:['language','collection','document'],queryMs:Date.now()-started}
  }
  const params:unknown[]=[],clauses:string[]=[]
  if(lang){
    if(isPgp){clauses.push("lower(COALESCE(languages_primary,'')||','||COALESCE(languages_secondary,'')) LIKE ?");params.push(lang==='arc'?'%aramaic%':'%hebrew%')}
    else{clauses.push('EXISTS(SELECT 1 FROM json_each(text_languages_json) WHERE value=?)');params.push(lang)}
  }
  // % and _ in the typed text are literal characters, not LIKE wildcards.
  if(query){const pattern=`%${query.replace(/[\\%_]/g,'\\$&')}%`;clauses.push(isPgp?"(pgpid=? OR shelfmark LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')":"(iip_id=? OR settlement LIKE ? ESCAPE '\\' OR description LIKE ? ESCAPE '\\')");params.push(query,pattern,pattern)}
  if(group){clauses.push(`${isPgp?'pgpid':'iip_id'} IN (SELECT value FROM json_each(?))`);params.push(JSON.stringify(collectionFolders(file,corpus,lang).get(group)??[]))}
  const table=isPgp?'documents':'inscriptions',where=clauses.length?'WHERE '+clauses.join(' AND '):''
  const orderedIds=isPgp&&group&&!query?(collectionFolders(file,corpus,lang).get(group)??[]).map(String):undefined
  const sourceTotal=Number((db.prepare(`SELECT COUNT(*) total FROM ${table} ${where}`).get(...params) as {total:number}).total)
  const extraEntries:LibraryEntry[]=[]
  if(!isPgp&&extraPath&&(!lang||lang==='he')){
    const extra=openPooledReadonly(extraPath),textRows=extra.prepare(`SELECT o.id,d.id document_id,d.canonical_designation FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE d.canonical_designation NOT IN ${DSS_SECTARIAN_SQL} ORDER BY d.canonical_designation`).all() as Row[]
    for(const row of textRows){if(group&&collectionFolderName(row.canonical_designation)!==group)continue;if(query&&!String(row.canonical_designation).toLowerCase().includes(query.toLowerCase()))continue
      const token=extra.prepare('SELECT id,line_id,word_position FROM words WHERE document_occurrence_id=? ORDER BY id LIMIT 1').get(row.id) as Row|undefined
      if(token)extraEntries.push({key:`etcbc:${row.id}`,label:row.canonical_designation,subtitle:'ETCBC',kind:'document',location:{corpusId:'dss_extrabiblical',documentId:row.document_id,documentOccurrenceId:row.id,contextUnitId:token.line_id,tokenId:token.id,tokenPosition:token.word_position,...(lang?{collectionLanguage:lang as DocumentLocation['collectionLanguage']}:{}),...(group?{collectionGroup:group}:{})}})
    }
  }
  const offset=(page-1)*size,extraCount=extraEntries.length,entries=extraEntries.slice(offset,offset+size)
  // Paginate in SQLite so each Library page does not materialize every source
  // record (including its large provenance/description fields) in JavaScript.
  const limit=size-entries.length,sourceOffset=Math.max(0,offset-extraEntries.length)
  const rows=limit&&orderedIds?(()=>{const wanted=orderedIds.slice(sourceOffset,sourceOffset+limit),found=new Map((db.prepare(`SELECT pgpid,shelfmark FROM documents WHERE pgpid IN (SELECT value FROM json_each(?))`).all(JSON.stringify(wanted)) as Row[]).map(row=>[String(row.pgpid),row]));return wanted.flatMap(id=>found.get(id)?[found.get(id)!]:[])})():limit?db.prepare(`SELECT ${isPgp?'pgpid,shelfmark':'iip_id,settlement'} FROM ${table} ${where} ORDER BY ${isPgp?'CAST(pgpid AS INTEGER)':'iip_id'} LIMIT ? OFFSET ?`).all(...params,limit,sourceOffset) as Row[]:[]
  entries.push(...rows.map(row=>{const id=String(isPgp?row.pgpid:row.iip_id);return {key:`${corpus}:${id}`,label:isPgp?row.shelfmark||`PGPID ${id}`:id,subtitle:isPgp?`PGPID ${id}`:row.settlement||undefined,kind:'document' as const,location:{corpusId:corpus,documentId:id,contextUnitId:`document:${id}`,tokenId:`document:${id}`,tokenPosition:1,...(lang?{collectionLanguage:lang as DocumentLocation['collectionLanguage']}:{}),...(group?{collectionGroup:group}:{})}}}))
  return {entries,total:extraCount+sourceTotal,page,pageSize:size,documentCount:extraCount+sourceTotal,hierarchy:['language','document'],queryMs:Date.now()-started}
}

type SearchRecord=SourceBlock&{key:string}
function collectionIndex(file:string,corpus:CollectionCorpus){return memoForFile(file,`collection-search:${corpus}`,()=>{
  const rows:SearchRecord[]=[],postings=new Map<string,number[]>()
  for(const block of collectionBlocks(file,corpus,undefined,true)){
    if(block.labelOnly)continue
    const index=rows.length,key=collectionSearchKey(block.text)
    rows.push({...block,key})
    for(const word of new Set(key.split(/[^\p{L}\p{N}]+/u).filter(Boolean))){const ids=postings.get(word);if(ids)ids.push(index);else postings.set(word,[index])}
  }
  return {rows,postings}
})}
export function searchCollection(file:string,corpus:CollectionCorpus,conditions:SearchCondition[],page:number,pageSize:number):CorpusSearchResult{
  const started=Date.now(),index=collectionIndex(file,corpus),active=conditions.filter(condition=>condition.value.trim())
  const supports=new Set(['general','surface','normalizedSurface','fullText','reference'])
  if(active.some(condition=>!supports.has(condition.field)))return {corpusId:corpus,total:0,error:'This collection has no source lemma or morphology analyses.',errorCode:'unsupported_field'}
  const matches=(haystack:string,needle:string,operator:string)=>operator==='equals'?haystack===needle:operator==='startsWith'?haystack.startsWith(needle):operator==='endsWith'?haystack.endsWith(needle):haystack.includes(needle)
  let candidates:Set<number>|undefined
  for(const condition of active){
    const key=collectionSearchKey(condition.value),selected=new Set<number>()
    if(condition.field!=='reference'&&condition.field!=='fullText'&&!/\s/u.test(key)){
      if(condition.operator==='equals')for(const id of index.postings.get(key)??[])selected.add(id)
      else for(const [word,ids] of index.postings)if(matches(word,key,condition.operator))for(const id of ids)selected.add(id)
    }else index.rows.forEach((row,id)=>{const value=condition.field==='reference'?collectionSearchKey(`${row.document} ${row.title}`):row.key;if(matches(value,key,condition.operator))selected.add(id)})
    candidates=candidates?new Set([...candidates].filter(id=>selected.has(id))):selected
  }
  const ids=[...(candidates??new Set<number>())].sort((a,b)=>a-b),start=Math.max(0,page-1)*pageSize,rows=ids.slice(start,start+pageSize).map(id=>{
    const indexed=index.rows[id],block=indexed.pgpLine===undefined?indexed:{...indexed,tokens:projectPgpLine(indexed.pgpLine,indexed.id).tokens.map(pgpToken)},ctx=context(corpus,block)
    const condition=active.find(condition=>condition.field!=='reference'&&condition.field!=='fullText')
    const target=condition&&ctx.tokens?.find(token=>collectionSearchKey(token.surface).split(/[^\p{L}\p{N}]+/u).some(word=>matches(word,collectionSearchKey(condition.value),condition.operator)))
    if(target){ctx.targetTokenId=target.id;ctx.targetTokenPosition=target.position;ctx.location={...ctx.location!,tokenId:target.id,tokenPosition:target.position}}
    return {id:block.id,document:block.title,reference:ctx.reference,surface:ctx.tokens.find(token=>token.id===ctx.targetTokenId)?.surface??block.text,context:ctx,__logicalCorpusId:corpus}
  })
  return {corpusId:corpus,total:ids.length,searchDescription:'Source transcription search; pointing and Greek accent variants normalized in the read-only memory index',result:{queryId:randomUUID(),corpusId:corpus,columns:['surface','reference'],rows,rowCount:rows.length,truncated:false,durationMs:Date.now()-started,sql:'Source transcription memory index',params:active.map(condition=>condition.value)}}
}
