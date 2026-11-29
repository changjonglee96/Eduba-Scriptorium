import {openPooledReadonly} from './readonlyPool'
import Database from 'better-sqlite3'
import type {ContextToken,CorpusContext,DocumentLocation,DocumentReaderData,LibraryBrowseRequest,LibraryEntry} from '../../shared/types'
import {biblicalBookOrder,parseBiblicalReference,resolveBibleBookName} from '../../shared/biblicalBooks'
import {readableTargumMorphology} from '../../shared/targumMorphology'

type Doc={id:number;canonical_name:string;version_title:string;collection:string;license:string}
type Unit={id:number;stable_id:string;chapter:number;unit_number:number;plain_text:string}
const child=(level:string,parent:Record<string,string|number>):LibraryBrowseRequest=>({corpusId:'targum',level,parent})
const location=(doc:Doc,u:Unit):DocumentLocation=>({corpusId:'targum',documentId:`sefaria:${doc.id}`,book:doc.canonical_name,chapter:u.chapter,verse:u.unit_number,contextUnitId:u.stable_id,tokenId:u.stable_id,tokenPosition:1})
const targumPosLabel=(value:string|null|undefined)=>value?({subs:'noun',verb:'verb',prep:'preposition',conj:'conjunction',art:'article',nmpr:'proper noun',advb:'adverb',adjv:'adjective',prps:'personal pronoun',prde:'demonstrative pronoun',prin:'interrogative pronoun',pron:'pronoun',intj:'interjection',nega:'negative',inrg:'interrogative'} as Record<string,string>)[value]??value:undefined
/** ETCBC stores roots in its consonant transliteration (CLM, >KL, <LL); show them as Hebrew letters like the Atlas candidates. */
const ETCBC_CONSONANTS:Record<string,string>={'>':'א','<':'ע',B:'ב',C:'ש',D:'ד',G:'ג',H:'ה',J:'י',K:'כ',L:'ל',M:'מ',N:'נ',P:'פ',Q:'ק',R:'ר',S:'ס',T:'ת',V:'ט',W:'ו',X:'ח',Y:'צ',Z:'ז'}
const FINAL_FORMS:Record<string,string>={'כ':'ך','מ':'ם','נ':'ן','פ':'ף','צ':'ץ'}
export const etcbcRootToHebrew=(root:string|null|undefined)=>{
  if(!root||!/^[><A-Z]+$/.test(root))return root??undefined
  const letters=[...root].map(letter=>ETCBC_CONSONANTS[letter]??letter)
  const last=letters.length-1
  letters[last]=FINAL_FORMS[letters[last]]??letters[last]
  return letters.join('')
}
const hasSources=(db:Database.Database)=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE name='sefaria_documents'").get())
const wordDetailsAvailability=new WeakMap<Database.Database,boolean>()
const sourceDocs=new WeakMap<Database.Database,Doc[]>()
const tokenStatements=new WeakMap<Database.Database,Database.Statement>()
// Pooled read-only connections are replaced when the corpus file changes.
// Bound the cache by reading unit so repeated search hits reuse the same parse.
const unitTokenCaches=new WeakMap<Database.Database,Map<number,ContextToken[]>>()
const hasWordDetails=(db:Database.Database)=>{let available=wordDetailsAvailability.get(db);if(available===undefined){available=Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sefaria_word_details'").get());wordDetailsAvailability.set(db,available)}return available}
const docs=(db:Database.Database)=>{
  const cached=db.readonly?sourceDocs.get(db):undefined
  if(cached)return cached
  const result=db.prepare('SELECT * FROM sefaria_documents ORDER BY id').all() as Doc[]
  if(db.readonly)sourceDocs.set(db,result)
  return result
}
const tokensForUnit=(db:Database.Database)=>{
  const cached=db.readonly?tokenStatements.get(db):undefined
  if(cached)return cached
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='sefaria_search_tokens'").get())return undefined
  const statement=db.prepare(hasWordDetails(db)
    ? 'SELECT t.*,a.lemma,a.root,a.meaning_en,a.part_of_speech,a.morphology_json,a.candidates_json FROM sefaria_search_tokens t LEFT JOIN sefaria_word_details a ON a.token_id=t.id WHERE t.unit_id=? ORDER BY t.position'
    : 'SELECT * FROM sefaria_search_tokens WHERE unit_id=? ORDER BY position')
  if(db.readonly)tokenStatements.set(db,statement)
  return statement
}
const bookEntry=(d:Doc):LibraryEntry=>({key:`sefaria:${d.id}`,label:d.canonical_name,subtitle:d.version_title,kind:'book',child:child('sefaria-chapters',{documentId:d.id})})

export function sefariaTokens(db:Database.Database,u:Unit):ContextToken[]{
  let cache=db.readonly?unitTokenCaches.get(db):undefined
  if(db.readonly&&!cache){cache=new Map();unitTokenCaches.set(db,cache)}
  const hit=cache?.get(u.id)
  if(hit){cache!.delete(u.id);cache!.set(u.id,hit);return hit}
  const statement=tokensForUnit(db)
  if(!statement)return []
  const notes=[...u.plain_text.matchAll(/תוספתא|\[?ת[״"]\u200e?א\]?/gu)].map(m=>({start:m.index!,end:m.index!+m[0].length,kind:m[0].includes('תוספתא')?'addition':'variant',text:u.plain_text.slice(m.index!)}))
  const tokens=(statement.all(u.id) as Array<{id:number;position:number;surface:string;normalized:string;start_offset:number;end_offset:number;lemma?:string|null;root?:string|null;meaning_en?:string|null;part_of_speech?:string|null;morphology_json?:string|null;candidates_json?:string|null}>).map(t=>{
    const note=notes.find(n=>n.start<t.end_offset&&n.end>t.start_offset)
    let candidateAnalyses:ContextToken['candidateAnalyses']
    if(t.candidates_json){try{candidateAnalyses=(JSON.parse(t.candidates_json) as NonNullable<ContextToken['candidateAnalyses']>).map(candidate=>({...candidate,root:etcbcRootToHebrew(candidate.root),morphology:readableTargumMorphology(candidate.morphology),partOfSpeech:targumPosLabel(candidate.partOfSpeech)}))}catch{candidateAnalyses=undefined}}
    // The final curation keeps one analysis, sometimes only in candidates_json.
    // Project any retained lexical values into the ordinary Word Detail fields.
    const sole=candidateAnalyses?.length===1?candidateAnalyses[0]:undefined
    const lexical=sole&&(sole.lemma||sole.meaning||sole.partOfSpeech||sole.morphology)?sole:undefined
    const lemma=t.lemma||lexical?.lemma,root=etcbcRootToHebrew(t.root)||lexical?.root
    const meaning=t.meaning_en||lexical?.meaning,pos=targumPosLabel(t.part_of_speech)||lexical?.partOfSpeech
    const morphology=readableTargumMorphology(t.morphology_json)||lexical?.morphology
    return {id:`sefaria-token:${t.id}`,position:t.position,surface:t.surface,normalized:t.normalized,language:'arc',...(lemma?{lemma}:{}),...(root?{root}:{}),...(meaning?{meaning}:{}),...(pos?{partOfSpeech:pos}:{}),...(morphology?{morphology}:{}),...(candidateAnalyses&&candidateAnalyses.length>1?{candidateAnalyses}:{}),...(note?{editorialNote:{kind:note.kind as 'addition'|'variant',text:note.text}}:{})}
  })
  if(cache){cache.set(u.id,tokens);if(cache.size>256)cache.delete(cache.keys().next().value!)}
  return tokens
}

export function sefariaSearchContext(path:string,id:string):CorpusContext|undefined{
  const db=openPooledReadonly(path)
  const t=db.prepare('SELECT unit_id,position FROM sefaria_search_tokens WHERE id=?').get(Number(id.replace('sefaria-token:',''))) as {unit_id:number;position:number}|undefined
  if(!t)return undefined
  const u=db.prepare('SELECT * FROM sefaria_reading_units WHERE id=?').get(t.unit_id) as Unit&{document_id:number}
  const d=docs(db).find(d=>d.id===u.document_id)!
  return {type:'verse',primaryText:u.plain_text,primaryLabel:'Verse Text',reference:`${d.canonical_name} ${u.chapter}:${u.unit_number}`,contextUnitId:u.stable_id,source:`Sefaria · ${d.version_title}`,targetTokenId:id,targetTokenPosition:t.position,tokens:sefariaTokens(db,u),location:{...location(d,u),tokenId:id,tokenPosition:t.position}}
}

/** Namespaced source editions coexist with the original ETCBC witnesses. */
export function browseSefariaTargum(db:Database.Database,r:LibraryBrowseRequest):LibraryEntry[]|undefined {
  const level=r.level??'root',p=r.parent??{}
  if(level==='root'&&!r.query){
    const witnesses=db.prepare("SELECT DISTINCT json_extract(source_metadata_json,'$.witness') witness FROM documents ORDER BY witness").all() as {witness:string}[]
    const entries:LibraryEntry[]=[]
    for(const [prefix,label] of [['fragment_targum_','Fragment targum'],['neofiti_','Neofiti']])
      if(witnesses.some(w=>w.witness.startsWith(prefix)))entries.push({key:prefix,label,kind:'group',child:child('witness-group',{prefix})})
    for(const w of witnesses.filter(w=>!w.witness.startsWith('fragment_targum_')&&!w.witness.startsWith('neofiti_')))
      entries.push({key:w.witness,label:w.witness==='pseudo_jonathan'?'Pseudo-Jonathan':w.witness,kind:'group',child:child('books',{witness:w.witness})})
    if(hasSources(db))for(const collection of ['Onkelos','Jonathan','Writings'])
      if(docs(db).some(d=>d.collection===collection))entries.push({key:`sefaria:${collection}`,label:collection,kind:'group',child:child('sefaria-books',{collection})})
    return entries
  }
  if(level==='witness-group')return (db.prepare("SELECT DISTINCT json_extract(source_metadata_json,'$.witness') witness FROM documents ORDER BY witness").all() as {witness:string}[])
    .filter(w=>w.witness.startsWith(String(p.prefix))).map(w=>({key:w.witness,label:w.witness.replace('fragment_targum_','Fragment targum ').replace('neofiti_','Neofiti ').replace(/_/g,' '),kind:'group',child:child('books',{witness:w.witness})}))
  if(!hasSources(db))return undefined
  if(r.query){
    const parsed=parseBiblicalReference(r.query,r.currentLocation?.book)
    const term=resolveBibleBookName(parsed?.book??r.query)??parsed?.book??r.query
    const canonical=(name:string)=>resolveBibleBookName(name)??name
    const sameBook=r.currentLocation?.book&&canonical(r.currentLocation.book).toLowerCase()===canonical(term).toLowerCase()
    if(sameBook&&r.currentLocation?.documentId!=null&&!String(r.currentLocation.documentId).startsWith('sefaria:'))return []
    const selected=docs(db).filter(d=>canonical(d.canonical_name).toLowerCase()===canonical(term).toLowerCase())
      .filter(d=>!sameBook||!String(r.currentLocation?.documentId).startsWith('sefaria:')||`sefaria:${d.id}`===r.currentLocation?.documentId)
    return selected.flatMap(d=>{
      if(!parsed?.chapter)return [bookEntry(d)]
      const u=db.prepare(`SELECT id,stable_id,chapter,unit_number,plain_text FROM sefaria_reading_units WHERE document_id=? AND chapter=? ${parsed.verse?'AND unit_number=?':''} ORDER BY unit_number LIMIT 1`).get(d.id,parsed.chapter,...(parsed.verse?[parsed.verse]:[])) as Unit|undefined
      return u?[{key:u.stable_id,label:`${d.canonical_name} ${u.chapter}:${u.unit_number}`,kind:'document' as const,location:location(d,u)}]:[]
    })
  }
  if(level==='sefaria-books')return docs(db).filter(d=>d.collection===p.collection).map(bookEntry).sort((a,b)=>biblicalBookOrder(resolveBibleBookName(a.label)??a.label)-biblicalBookOrder(resolveBibleBookName(b.label)??b.label)||a.key.localeCompare(b.key))
  if(level==='sefaria-chapters')return (db.prepare('SELECT chapter FROM sefaria_chapters WHERE document_id=? ORDER BY chapter').all(p.documentId) as {chapter:number}[])
    .map(c=>{const d=docs(db).find(d=>d.id===Number(p.documentId)),u=d?db.prepare('SELECT id,stable_id,chapter,unit_number,plain_text FROM sefaria_reading_units WHERE document_id=? AND chapter=? ORDER BY unit_number LIMIT 1').get(d.id,c.chapter) as Unit|undefined:undefined
      // a chapter opens the Reader directly, as in BHS
      return d&&u?{key:`${p.documentId}:${c.chapter}`,label:`Chapter ${c.chapter}`,kind:'chapter',location:location(d,u)}:{key:`${p.documentId}:${c.chapter}`,label:`Chapter ${c.chapter}`,kind:'chapter',child:child('sefaria-verses',{documentId:p.documentId,chapter:c.chapter})}})
  if(level==='sefaria-verses'){
    const d=docs(db).find(d=>d.id===Number(p.documentId));if(!d)return []
    return (db.prepare('SELECT id,stable_id,chapter,unit_number,plain_text FROM sefaria_reading_units WHERE document_id=? AND chapter=? ORDER BY unit_number').all(d.id,p.chapter) as Unit[])
      .map(u=>({key:u.stable_id,label:`Verse ${u.unit_number}`,kind:'document',location:location(d,u)}))
  }
  return undefined
}

export function loadSefariaTargum(path:string,target:DocumentLocation):DocumentReaderData {
  const db=openPooledReadonly(path)
  const doc=docs(db).find(d=>`sefaria:${d.id}`===target.documentId)
  if(!doc)throw new Error('Targum source edition not found')
  const units=db.prepare('SELECT id,stable_id,chapter,unit_number,plain_text FROM sefaria_reading_units WHERE document_id=? AND chapter=? ORDER BY unit_number').all(doc.id,target.chapter) as Unit[]
  if(!units.some(u=>u.stable_id===target.contextUnitId))throw new Error('Targum passage not found')
  const adjacent=(direction:'previous'|'next')=>{
    const u=db.prepare(`SELECT id,stable_id,chapter,unit_number,plain_text FROM sefaria_reading_units WHERE document_id=? AND chapter ${direction==='previous'?'<':'>'} ? ORDER BY chapter ${direction==='previous'?'DESC':'ASC'},unit_number LIMIT 1`).get(doc.id,target.chapter) as Unit|undefined
    return u?location(doc,u):undefined
  }
  return {corpusId:'targum',title:doc.canonical_name,subtitle:`Chapter ${target.chapter}`,source:`Sefaria · ${doc.version_title}`,metadata:{versionTitle:doc.version_title,license:doc.license},location:target,units:units.map(u=>({id:u.stable_id,label:String(u.unit_number),primaryText:u.plain_text,tokens:sefariaTokens(db,u)})),previous:adjacent('previous'),next:adjacent('next'),truncated:false}
}
