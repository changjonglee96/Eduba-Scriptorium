import {aleppoManuscriptReading,hasManuscriptTetragrammatonHolam,isEditorialTetragrammatonHolamOnly} from '../../shared/aleppoEditorial'
import {openPooledReadonly} from './readonlyPool'
import {supplementaryTranslationsFor} from './supplementaryTranslation'
import {readableMorphology} from '../../shared/readableMorphology'
import {readableDssAnalysis} from '../../shared/dssMorphology'
import Database from 'better-sqlite3'
import {baseWordsFromTrailers,compareWitnessWords} from './witnessComparison'
import {loadDssSigns} from './manuscriptMarks'
import {dssDifferenceIds} from './dssDifferences'
import {tidyPaseq} from '../../shared/biblicalBooks'
import type {AleppoApparatus,DocumentReaderData,DssWitness,WitnessWord} from '../../shared/types'
import type {AleppoNote} from '../../shared/aleppoNotes'

// Samaritan Pentateuch and Dead Sea Scrolls verse witnesses for the BHS Reader (read-only additive layers; the DBs are never modified).
// SP versification matches BHS for every SP verse, so both layers attach by the same book/chapter/verse.
const SP_BOOKS:Record<string,string>={Genesis:'Genesis',Exodus:'Exodus',Leviticus:'Leviticus',Numeri:'Numbers',Deuteronomium:'Deuteronomy'}
const DSS_BOOKS:Record<string,string>={Genesis:'Gen',Exodus:'Ex',Leviticus:'Lev',Numeri:'Num',Deuteronomium:'Deut',Josua:'Josh',Judices:'Judg',Samuel_I:'1Sam',Samuel_II:'2Sam',Reges_I:'1Kgs',Reges_II:'2Kgs',Jesaia:'Is',Jeremia:'Jer',Ezechiel:'Ezek',Hosea:'Hos',Joel:'Joel',Amos:'Amos',Obadia:'Obad',Jona:'Jonah',Micha:'Mic',Nahum:'Nah',Habakuk:'Hab',Zephania:'Zeph',Haggai:'Hag',Sacharia:'Zech',Maleachi:'Mal',Psalmi:'Ps',Iob:'Job',Proverbia:'Prov',Ruth:'Ruth',Canticum:'Song',Ecclesiastes:'Eccl',Threni:'Lam',Esther:'Esth',Daniel:'Dan',Esra:'Ezra',Nehemia:'Neh',Chronica_I:'1Chr',Chronica_II:'2Chr'}
export const isPentateuchBook=(book:string)=>Object.hasOwn(SP_BOOKS,book)

const PROCLITICS=new Set(['ו','ב','כ','ל','מ','ה','ש'])
const HEBREW_LETTERS=/[א-ת]/g
/** One-letter Hebrew prefixes are separate words in the DSS/SP token streams; they attach to the following word. */
export const isProclitic=(surface:string)=>{const letters=surface.match(HEBREW_LETTERS)??[];return letters.length===1&&PROCLITICS.has(letters[0])}

type WordInfo=Omit<WitnessWord,'text'|'after'>
const joinWords=(words:WitnessWord[])=>words.map(word=>word.text+word.after).join('').trim()
const morphologyLabel=(...values:unknown[])=>values.map(value=>value===null||value===undefined?'':String(value).trim()).filter(value=>value&&value!=='NA').join(' ')||undefined

/**
 * Clean DSS witness words for the BHS line (the DSS Reader keeps the source transcription):
 * - per-letter damage marks `#`/`?` and insertion/correction marks `^ ( )` are dropped; the suffix boundary `׳` is dropped;
 * - a standalone illegible trace (a token of only `#`) becomes `◦`; lost words (`ε`) collapse into one `[…]`;
 * - editorial reconstruction brackets are kept (the renderer greys them); `] [` between adjacent reconstructed runs merges;
 * - one-letter prefixes attach to the next word (`after:''`) but stay separate words, so each keeps its own word detail.
 */
export function cleanDssWords(tokens:({surface:string}&WordInfo)[]):WitnessWord[]{
  const words:WitnessWord[]=[]
  for(const {surface,...info} of tokens){
    const raw=surface.trim(),previous=words.at(-1)
    if(raw==='ε'){if(previous?.text!=='[…]'){if(previous)previous.after=' ';words.push({text:'[…]',after:' '})}continue}
    let cleaned=raw.replace(/[#?^()׳\s]/g,'')
    if(!cleaned.replace(/[\[\]]/g,'')&&raw.includes('#'))cleaned=raw.replace(/[?^()׳\s]/g,'').replace(/#+/g,'◦')
    if(!cleaned)continue
    if(cleaned==='׃'){if(previous)previous.after='';words.push({text:'׃',after:' '});continue}
    words.push({text:cleaned,after:isProclitic(raw)?'':' ',...info})
  }
  for(let index=0;index+1<words.length;index++){
    const word=words[index],next=words[index+1]
    if(word.text!=='[…]'&&next.text!=='[…]'&&word.text.endsWith(']')&&next.text.startsWith('[')){word.text=word.text.slice(0,-1);next.text=next.text.slice(1)}
  }
  const kept=words.map(word=>({...word,text:word.text.replace(/\[\]/g,'')})).filter(word=>word.text)
  if(kept.length)kept[kept.length-1].after=''
  return kept
}
export const cleanDssTokens=(tokens:{surface:string}[])=>joinWords(cleanDssWords(tokens))

const schemaColumns=new WeakMap<Database.Database,Map<string,Set<string>>>()
function hasColumn(db:Database.Database,table:'words'|'morphology_analyses',name:string):boolean{
  let schema=schemaColumns.get(db)
  if(!schema){schema=new Map();schemaColumns.set(db,schema)}
  let columns=schema.get(table)
  if(!columns){
    columns=new Set((db.pragma(`table_info(${table})`) as {name:string}[]).map(column=>column.name))
    schema.set(table,columns)
  }
  return columns.has(name)
}

function dssWordInformation(db:Database.Database,wordIds:number[]):Map<number,WordInfo>{
  const info=new Map<number,WordInfo>()
  if(!wordIds.length)return info
  const searchForm=hasColumn(db,'words','surface_normalized')?'w.surface_normalized':'NULL'
  const layerOrder=hasColumn(db,'morphology_analyses','morphology_layer')
    ?"CASE m.morphology_layer WHEN 'ETCBC-derived' THEN 0 WHEN 'Abegg' THEN 1 ELSE 2 END,"
    :''
  const rows=db.prepare(`SELECT m.word_id,${searchForm} AS search_form,m.annotation_source_id,m.lemma,m.pos,m.morphology_raw,m.verbal_stem,m.verbal_form,m.person,m.gender,m.grammatical_number,m.state,
    (SELECT COALESCE(NULLIF(le.thb_definition,''),NULLIF(le.strongs_definition,''),NULLIF(le.bdb_definition,'')) FROM lexicon_links ll JOIN lexicon_entries le ON le.id=ll.lexicon_entry_id WHERE ll.morphology_analysis_id=m.id LIMIT 1) meaning
    FROM morphology_analyses m JOIN words w ON w.id=m.word_id WHERE m.word_id IN (SELECT value FROM json_each(?)) ORDER BY m.word_id,${layerOrder}m.id`).all(JSON.stringify(wordIds)) as Record<string,string|number|null>[]
  for(const row of rows){
    const id=Number(row.word_id),existing=info.get(id),meaning=String(row.meaning??'')||undefined
    if(existing){if(!existing.meaning&&meaning)existing.meaning=meaning;if(!existing.lemma&&row.lemma)existing.lemma=String(row.lemma);if(!existing.partOfSpeech&&row.pos)existing.partOfSpeech=String(row.pos);if(!existing.morphology)existing.morphology=readableDssAnalysis(row);continue}
    info.set(id,{id,searchForm:row.search_form==null?undefined:String(row.search_form),lemma:String(row.lemma??'')||undefined,partOfSpeech:String(row.pos??'')||undefined,morphology:readableDssAnalysis(row),meaning})
  }
  return info
}

/** Supplementary scroll passages keep source word IDs and sign apparatus.
 * No difference flags are inferred without a canonical MT counterpart. */
export function loadSupplementaryDssSegments(file:string,segments:Array<Array<{id:number;surface:string}>>):WitnessWord[][]{
  const db=openPooledReadonly(file)
  const ids=segments.flatMap(rows=>rows.map(row=>row.id)),info=dssWordInformation(db,ids),signs=loadDssSigns(db,ids)
  return segments.map(rows=>cleanDssWords(rows.map(row=>({surface:row.surface.replace(/[{}]/g,''),...(info.get(row.id)??{id:row.id}),...(signs.get(row.id)?.length?{dssSigns:signs.get(row.id)}:{})}))))
}
const LIMIT=64
type SpChapter=Record<string,{text:string;words:WitnessWord[]}>
const spCache=new Map<string,SpChapter>(),dssCache=new Map<string,Record<string,DssWitness[]>>()
const remember=<T>(cache:Map<string,T>,key:string,value:T)=>{cache.set(key,value);while(cache.size>LIMIT)cache.delete(cache.keys().next().value as string);return value}

export function loadSpChapter(file:string,book:string,chapter:number,bhsFile?:string):SpChapter{
  const spBook=SP_BOOKS[book];if(!spBook)return {}
  const key=`${file}\u0000${bhsFile??''}\u0000${book}\u0000${chapter}`,cached=spCache.get(key);if(cached)return cached
  const db=openPooledReadonly(file)
  const morphologyJson=hasColumn(db,'words','morphology_json')?'w.morphology_json':'NULL'
  const rows=db.prepare(`SELECT v.verse,w.id,w.surface,w.trailer,w.lemma,w.lemma_utf8,w.gloss,w.part_of_speech,w.verbal_stem,w.verbal_form,w.person,w.gender,w.grammatical_number,w.state,${morphologyJson} AS morphology_json,
      json_extract(w.annotation_json,'$.prediction') AS source_prediction,json_extract(w.annotation_json,'$.ETCBC_parsing') AS source_parsing
    FROM verses v JOIN words w ON w.verse_id=v.id WHERE v.book=? AND CAST(v.chapter AS INTEGER)=? ORDER BY v.id,w.word_position`).all(spBook,chapter) as Record<string,string|number|null>[]
  const result:SpChapter={}
  for(const row of rows){
    const verse=String(Number(row.verse)),entry=result[verse]??={text:'',words:[]}
    entry.words.push({text:String(row.surface??''),after:tidyPaseq(String(row.trailer??'')),id:Number(row.id),lemma:String(row.lemma_utf8||row.lemma||'')||undefined,meaning:String(row.gloss??'')||undefined,partOfSpeech:String(row.part_of_speech??'')||undefined,morphology:readableMorphology(row.morphology_json)||morphologyLabel(row.verbal_stem,row.verbal_form,row.person,row.gender,row.grammatical_number,row.state),sourcePrediction:String(row.source_prediction??'').trim()||undefined,sourceParsing:String(row.source_parsing??'').trim()||undefined})
  }
  for(const entry of Object.values(result)){if(entry.words.length)entry.words[entry.words.length-1].after=entry.words[entry.words.length-1].after.trimEnd();entry.text=joinWords(entry.words)}
  if(bhsFile)markSpDifferences(result,bhsFile,book,chapter)
  return remember(spCache,key,result)
}

/**
 * SP vs BHS (Leningrad): consonant-level comparison by display word (SP words joined until a space; BHS words split at a space or
 * maqaf). Every SP morpheme of a differing display word gets `differs`. Vowels and marks are not compared (SP is unvocalised).
 */
function markSpDifferences(chapter:SpChapter,bhsFile:string,book:string,chapterNumber:number){
  const bhs=openPooledReadonly(bhsFile)
  const rows=bhs.prepare('SELECT verse,surface,trailer FROM words WHERE book=? AND chapter=? ORDER BY verse,word_number').all(book,chapterNumber) as {verse:number;surface:string;trailer:string|null}[]
  const byVerse=new Map<string,typeof rows>()
  for(const row of rows)byVerse.set(String(row.verse),[...(byVerse.get(String(row.verse))??[]),row])
  for(const [verse,entry] of Object.entries(chapter)){
    const base=byVerse.get(verse);if(!base)continue
    const units:WitnessWord[][]=[[]]
    for(const word of entry.words){units[units.length-1].push(word);if(/\s/.test(word.after))units.push([])}
    const filled=units.filter(unit=>unit.length)
    compareWitnessWords(filled.map(unit=>unit.map(word=>word.text).join('')),baseWordsFromTrailers(base)).forEach((differs,index)=>{if(differs)for(const word of filled[index])word.differs=true})
  }
}

export function loadDssChapter(file:string,book:string,chapter:number):Record<string,DssWitness[]>{
  const dssBook=DSS_BOOKS[book];if(!dssBook)return {}
  const key=`${file}\u0000${book}\u0000${chapter}`,cached=dssCache.get(key);if(cached)return cached
  const db=openPooledReadonly(file)
  const rows=db.prepare(`SELECT DISTINCT br.verse,w.document_occurrence_id occurrence,d.canonical_designation designation,w.id,w.source_word_node node,w.surface_full surface
    FROM biblical_references br JOIN words w ON w.id=br.word_id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN documents d ON d.id=o.document_id
    WHERE br.book=? AND br.chapter=? ORDER BY br.verse,w.document_occurrence_id,w.source_word_node,w.id`).all(dssBook,String(chapter)) as {verse:string;occurrence:number;designation:string;id:number;node:number;surface:string|null}[]
  // Word detail: the ETCBC-derived layer is preferred, with missing fields supplied by Abegg; meaning comes from the linked lexicon entry.
  const signs=loadDssSigns(db,rows.map(row=>row.id))
  const differences=dssDifferenceIds(file,rows.map(row=>row.id))
  const info=dssWordInformation(db,rows.map(row=>row.id))
  const grouped=new Map<string,Map<number,{designation:string;tokens:({surface:string}&WordInfo)[]}>>()
  for(const row of rows){
    if(!/^\d+$/.test(row.verse))continue
    const verse=String(Number(row.verse)),byOccurrence=grouped.get(verse)??new Map(),entry=byOccurrence.get(row.occurrence)??{designation:row.designation,tokens:[]}
    entry.tokens.push({surface:row.surface??'',...(info.get(row.id)??{id:row.id}),differs:differences.has(row.id),...(signs.get(row.id)?.length?{dssSigns:signs.get(row.id)}:{})});byOccurrence.set(row.occurrence,entry);grouped.set(verse,byOccurrence)
  }
  const result:Record<string,DssWitness[]>={}
  for(const [verse,byOccurrence] of grouped){
    const witnesses=[...byOccurrence.values()].map(item=>{const words=cleanDssWords(item.tokens);return {designation:item.designation,text:joinWords(words),words}})
      .filter(item=>item.text&&item.text!=='[…]')
      .map(item=>({...item,legible:(item.text.replace(/\[[^\]]*\]?|\[…\]/g,'').match(HEBREW_LETTERS)??[]).length}))
      .sort((a,b)=>b.legible-a.legible||a.designation.localeCompare(b.designation))
    if(witnesses.length)result[verse]=witnesses.map(({designation,text,words})=>({designation,text,words}))
  }
  return remember(dssCache,key,result)
}

const aleppoCache=new Map<string,Record<string,WitnessWord[]>>()
type AleppoNoteRow={id:number;word_id:number;kind:AleppoNote['kind'];marker:string;hebrew:string;note_original?:string|null;translation_ko?:string|null;translation_en?:string|null}
type ApparatusRow={id:number;word_ids:string;kind:'reading'|'apparatus_only';siglum:string;reading_status:AleppoApparatus['readingStatus'];marker:AleppoApparatus['marker'];aleppo_reading:string|null;stated_reading:string|null
  leningrad_reading:string|null;leningrad_source:AleppoApparatus['leningradSource'];mam_reading:string|null;differs_from_leningrad:AleppoApparatus['differsFromLeningrad'];variant_type:string|null;certainty:string;apparatus_original:string;comment:string|null;applied:number}
export const aleppoApparatus=(row:ApparatusRow & {translation_ko?:string;translation_en?:string}):AleppoApparatus=>({id:row.id,wordIds:row.word_ids.split(',').filter(Boolean).map(Number),kind:row.kind,siglum:row.siglum,readingStatus:row.reading_status,marker:row.marker,aleppoReading:row.aleppo_reading?aleppoManuscriptReading(row.aleppo_reading,hasManuscriptTetragrammatonHolam(row.apparatus_original)):undefined,statedReading:row.stated_reading??undefined,translationKo:row.translation_ko,translationEn:row.translation_en,
  leningradReading:row.leningrad_reading??undefined,leningradSource:row.leningrad_source,mamReading:row.mam_reading??undefined,differsFromLeningrad:row.differs_from_leningrad==='true'&&isEditorialTetragrammatonHolamOnly(row.aleppo_reading,row.leningrad_reading,row.apparatus_original)?'false':row.differs_from_leningrad,variantType:row.variant_type??undefined,certainty:row.certainty,
  apparatusOriginal:row.apparatus_original,comment:row.comment||undefined,applied:Boolean(row.applied)})

/** Aleppo Codex words (surviving text only) with their apparatus notes, keyed by verse. Lost verses are simply absent. */
export function loadAleppoChapter(file:string,book:string,chapter:number):Record<string,WitnessWord[]>{
  const key=`${file}\u0000${book}\u0000${chapter}`,cached=aleppoCache.get(key);if(cached)return cached
  const db=openPooledReadonly(file)
  const words=db.prepare(`SELECT v.verse,w.id,w.surface,w.trailer FROM verses v JOIN words w ON w.verse_id=v.id WHERE v.book=? AND v.chapter=? ORDER BY v.id,w.word_position`).all(book,String(chapter)) as {verse:string;id:number;surface:string;trailer:string}[]
  const translated=Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE name='apparatus_translations' AND type='table'").get())
  const notes=db.prepare(`SELECT a.*${translated?',t.translation_ko,t.translation_en':''} FROM apparatus a JOIN verses v ON v.id=a.verse_id ${translated?'LEFT JOIN apparatus_translations t ON t.apparatus_id=a.id':''} WHERE v.book=? AND v.chapter=? AND a.word_id IS NOT NULL ORDER BY a.id`).all(book,String(chapter)) as ApparatusRow[]
  const byWord=new Map<number,AleppoApparatus[]>(),masorah=new Map<number,AleppoNote[]>()
  // MAM ketiv/qere notes the apparatus does not already give (additive table; older DBs lack it).
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='aleppo_notes' AND type='table'").get()){
    const translated=(db.prepare('PRAGMA table_info(aleppo_notes)').all() as {name:string}[]).some(column=>column.name==='note_original')
    for(const row of db.prepare(`SELECT n.id,n.word_id,n.kind,n.marker,n.hebrew${translated?',n.note_original,n.translation_ko,n.translation_en':''} FROM aleppo_notes n JOIN words w ON w.id=n.word_id JOIN verses v ON v.id=w.verse_id WHERE v.book=? AND v.chapter=? ORDER BY n.word_id,n.sort_order`).all(book,String(chapter)) as AleppoNoteRow[])
      masorah.set(row.word_id,[...(masorah.get(row.word_id)??[]),{id:row.id,kind:row.kind,marker:row.marker,hebrew:row.hebrew,...(row.note_original?{original:row.note_original,translationKo:row.translation_ko??undefined,translationEn:row.translation_en??undefined}:{})}])
  }
  for(const row of notes)for(const id of row.word_ids.split(',').filter(Boolean).map(Number))byWord.set(id,[...(byWord.get(id)??[]),aleppoApparatus(row)])
  // Direct pointing comparison with Leningrad (consonants, vowels, accents, ge'ya; build: scripts/curation-tools/aleppo-differences):
  // MAM's apparatus notes only part of the visible Aleppo/Leningrad differences.
  const authenticHolam=new Set(notes.filter(note=>hasManuscriptTetragrammatonHolam(note.apparatus_original)).flatMap(note=>note.word_ids.split(',').map(Number)))
  const compared=new Set<number>()
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='bhs_word_differences' AND type='table'").get())for(const row of db.prepare(`SELECT d.word_id,d.leningrad_reading,w.surface FROM bhs_word_differences d JOIN words w ON w.id=d.word_id JOIN verses v ON v.id=w.verse_id WHERE v.book=? AND v.chapter=?`).all(book,String(chapter)) as {word_id:number;surface:string;leningrad_reading:string}[])if(authenticHolam.has(row.word_id)||!isEditorialTetragrammatonHolamOnly(row.surface,row.leningrad_reading))compared.add(row.word_id)
  // Maqqef can be in the trailer rather than the word surface.
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='bhs_maqqef_differences' AND type='table'").get())for(const row of db.prepare(`SELECT d.word_id FROM bhs_maqqef_differences d JOIN words w ON w.id=d.word_id JOIN verses v ON v.id=w.verse_id WHERE v.book=? AND v.chapter=?`).all(book,String(chapter)) as {word_id:number}[])compared.add(row.word_id)
  // Paseq (׀) after a word that only one of Aleppo/Leningrad has (build: aleppo_paseq_differences.py).
  if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='bhs_paseq_differences' AND type='table'").get())for(const row of db.prepare(`SELECT d.word_id FROM bhs_paseq_differences d JOIN words w ON w.id=d.word_id JOIN verses v ON v.id=w.verse_id WHERE v.book=? AND v.chapter=?`).all(book,String(chapter)) as {word_id:number}[])compared.add(row.word_id)
  const result:Record<string,WitnessWord[]>={}
  for(const row of words){const verse=String(Number(row.verse));(result[verse]??=[]).push({text:aleppoManuscriptReading(row.surface,authenticHolam.has(row.id)),after:tidyPaseq(row.trailer??''),id:row.id,apparatus:byWord.get(row.id),...(masorah.has(row.id)?{masorahNotes:masorah.get(row.id)}:{}),...(compared.has(row.id)?{differs:true}:{})})}
  return remember(aleppoCache,key,result)
}

const siglaCache=new Map<string,Array<readonly [string,string]>>()
/** MAM apparatus sigla with their meanings (`sigla` table of aleppo.sqlite; older builds without it → none clickable). */
export function loadAleppoSigla(file:string):Array<readonly [string,string]>{
  const cached=siglaCache.get(file);if(cached)return cached
  const db=openPooledReadonly(file)
  const has=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sigla'").get()
  const rows=has?(db.prepare('SELECT siglum,meaning FROM sigla ORDER BY sort_order').all() as Array<{siglum:string;meaning:string}>).map(row=>[row.siglum,row.meaning] as const):[]
  siglaCache.set(file,rows);return rows
}

/**
 * Adds Aleppo, SP (Pentateuch only) and DSS witness text to BHS reader units (unit.label is the verse number).
 * `*Available` means the witness DB exists (the toolbar shows the toggle, greyed when this chapter has no text); missing DBs → no flag.
 */
export function attachBhsWitnesses(data:DocumentReaderData,paths:{sp?:string;dss?:string;aleppo?:string;bhs?:string;translations?:string}):DocumentReaderData{
  if(data.corpusId!=='bhs')return data
  const book=String(data.location.book??''),chapter=Number(data.location.chapter)
  if(!book||!Number.isSafeInteger(chapter))return data
  let aleppo:Record<string,WitnessWord[]>|undefined
  let aleppoAvailable=Boolean(paths.aleppo),spAvailable=Boolean(paths.sp),dssAvailable=Boolean(paths.dss)
  let aleppoSigla:Array<readonly [string,string]>|undefined
  try{if(paths.aleppo){aleppo=loadAleppoChapter(paths.aleppo,book,chapter);aleppoSigla=loadAleppoSigla(paths.aleppo)}}catch(error){aleppoAvailable=false;console.error('Aleppo Codex layer unavailable',error)}
  let sp:SpChapter|undefined,dss:Record<string,DssWitness[]>|undefined
  try{if(paths.sp&&isPentateuchBook(book))sp=loadSpChapter(paths.sp,book,chapter,paths.bhs)}catch(error){spAvailable=false;console.error('Samaritan Pentateuch layer unavailable',error)}
  try{if(paths.dss)dss=loadDssChapter(paths.dss,book,chapter)}catch(error){dssAvailable=false;console.error('DSS witness layer unavailable',error)}
  if(!aleppoAvailable&&!spAvailable&&!dssAvailable)return data
  const units=[...data.units]
  // 4Q47 Joshua 5:0 is a source verse, preceding the canonical chapter.
  if(book==='Josua'&&chapter===5&&dss?.['0']?.length&&!units.some(unit=>unit.label==='0')){
    units.unshift({id:'Josua:5:0',label:'0',primaryText:'',tokens:[],canonicalTextMissing:true,dssWitnesses:dss['0'],supplementaryWitnessTranslations:{dss:supplementaryTranslationsFor(paths.translations).get('jos5_0_dss:0')}})
  }
  const projectedDssIds=new Set(units.filter(unit=>/^13[abc]$/.test(unit.label)&&book==='Psalmi'&&chapter===145).flatMap(unit=>unit.dssWitnesses??[]).flatMap(witness=>witness.words??[]).map(word=>word.id))
  return {...data,aleppoAvailable,spAvailable,dssAvailable,...(aleppoSigla?.length?{aleppoSigla}:{}),units:units.map(unit=>{
    const verse=String(Number(unit.label)),spEntry=sp?.[verse],aleppoWords=aleppo?.[verse]
    const dssWitnesses=dss?.[verse]?.map(witness=>{
      if(!projectedDssIds.size||!witness.words)return witness
      const words=witness.words.filter(word=>!projectedDssIds.has(word.id))
      return {...witness,words,text:words.map(word=>word.text+word.after).join('').trim()}
    })
    return spEntry||dssWitnesses||aleppoWords?{...unit,...(aleppoWords?{aleppoWords}:{}),...(spEntry?{spText:spEntry.text,spWords:spEntry.words}:{}),...(dssWitnesses?{dssWitnesses}:{})}:unit
  })}
}
export const clearBhsWitnessCache=()=>{spCache.clear();dssCache.clear();aleppoCache.clear();siglaCache.clear()}
