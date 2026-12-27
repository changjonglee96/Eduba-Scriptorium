import {openPooledReadonly} from './readonlyPool'
import Database from 'better-sqlite3'
import {LXX_LEXICAL_ALIASES} from './lxxLexicalAliases'
import type {DocumentLocation,DocumentReaderData,LibraryBrowseRequest,LibraryBrowseResult} from '../../shared/types'
import {greekExactKey,greekRelaxedKey,type GreekLexiconMatch,type GreekLexiconEntry,type GreekLexiconArticle} from '../../shared/greekLexicon'

export const openGreekLexicon=openPooledReadonly
const location=(id:string):DocumentLocation=>({corpusId:'lsj',documentId:id,contextUnitId:id,tokenId:id,tokenPosition:1})
type Entry={entry_id:string;headword:string;gloss:string;transliteration:string;morph:string}
const summary=(row:Entry):GreekLexiconEntry=>({entryId:row.entry_id,headword:row.headword,gloss:row.gloss,location:location(row.entry_id)})
export const GREEK_LEXICON_ALPHABET=[...'αβγδεζηθικλμνξοπρστυφχψω']

// Source-specific Strong values below identify a different Greek word. Only
// override the exact LXX lemma/POS/identifier combinations we have checked.
const LXX_STRONG_CORRECTIONS: Array<{lemma:string;pos:string;strong:string;entryId:string|null;headword?:string}> = [
  {lemma:'παρεμβάλλω',pos:'verb',strong:'G3924',entryId:'G6070',headword:'παρεμβάλλω'},
  {lemma:'καταγράφω',pos:'verb',strong:'G2608',entryId:'G6047',headword:'καταγράφω'},
  {lemma:'κατευλογέω',pos:'verb',strong:'G2720',entryId:'G6050',headword:'κατευλογέω'},
  {lemma:'προπάτωρ',pos:'noun',strong:'G4310',entryId:'G6074',headword:'προπάτωρ'},
  {lemma:'ἀμφιβάλλω',pos:'verb',strong:'G0292',entryId:'G6006',headword:'ἀμφιβάλλω'},
  {lemma:'δοκιμασία',pos:'noun',strong:'G1381',entryId:'G6020',headword:'δοκιμασία'},
  {lemma:'καταδίκη',pos:'noun',strong:'G2613',entryId:'G6048',headword:'καταδίκη'},
  {lemma:'φύλαξ',pos:'noun',strong:'G5441',entryId:null}
]

/** Shared LXX/NT policy. Broad Strong IDs retain all subdivisions; no first-hit selection. */
export function lookupGreekLexicon(db:Database.Database,lemma:string,strong?:string,partOfSpeech?:string,corpus?:'lxx'|'nt'):GreekLexiconMatch{
  const ids=(strong??'').split(/[;,\s]+/).filter(Boolean).map(value=>value.match(/^G?0*(\d+)([a-z]*)$/i)).filter(match=>match!==null).map(match=>`G${match![1].padStart(4,'0')}${match![2]}`)
  const corrections=corpus==='lxx'?LXX_STRONG_CORRECTIONS:corpus==='nt'?[
    {lemma:'δοκιμασία',pos:'noun',strong:'G1381',entryId:'G6020',headword:'δοκιμασία'},
    {lemma:'προσαίτης',pos:'noun',strong:'G4319',entryId:'G6075',headword:'προσαίτης'}
  ]:[]
  const correction=ids.length===1?corrections.find(item=>item.strong===ids[0]&&item.pos===partOfSpeech?.toLowerCase()&&greekExactKey(item.lemma)===greekExactKey(lemma)):undefined
  if(correction){
    if(!correction.entryId)return {state:'unmatched',method:'identity',entries:[]}
    const row=db.prepare('SELECT * FROM lexical_entries WHERE entry_id=?').get(correction.entryId) as Entry|undefined
    if(row&&greekExactKey(row.headword)===greekExactKey(correction.headword??''))return {state:'exact',method:'lemma',entries:[summary(row)]}
    return {state:'unmatched',method:'identity',entries:[]}
  }
  let rows:Entry[]=[],method:GreekLexiconMatch['method']='identity'
  if(ids.length)rows=db.prepare(`SELECT DISTINCT e.* FROM external_ids x JOIN lexical_entries e ON e.entry_id=x.entry_id WHERE x.namespace IN ('eStrong','dStrong') AND x.value IN (${ids.map(()=>'?').join(',')}) ORDER BY e.entry_id`).all(...ids) as Entry[]
  if(!rows.length&&lemma.trim()){
    method='lemma';rows=db.prepare('SELECT DISTINCT e.* FROM headword_keys k JOIN lexical_entries e ON e.entry_id=k.entry_id WHERE k.exact_key=? ORDER BY e.entry_id').all(greekExactKey(lemma)) as Entry[]
    if(!rows.length){method='normalized';rows=db.prepare('SELECT DISTINCT e.* FROM headword_keys k JOIN lexical_entries e ON e.entry_id=k.entry_id WHERE k.relaxed_key=? ORDER BY e.entry_id').all(greekRelaxedKey(lemma)) as Entry[]}
  }
  if(method==='normalized'&&partOfSpeech){
    const family=partOfSpeech.toLowerCase().split(/[, +]/)[0],prefix:Record<string,string>={noun:'N',verb:'V',adjective:'A',adverb:'ADV',preposition:'PREP',conjunction:'CONJ'}
    // Accentless proper names must not become unrelated prepositions/adverbs.
    if(prefix[family])rows=rows.filter(row=>!row.morph||row.morph.split(':')[1]?.split('-')[0]===prefix[family])
  }
  // No global active/middle, singular/plural or spelling conversion. A supplied
  // identity and an existing candidate (including ambiguous ones) take priority.
  if(!rows.length&&corpus==='lxx'&&!strong?.trim()){
    const alias=LXX_LEXICAL_ALIASES.find(item=>greekExactKey(item.lemma)===greekExactKey(lemma)&&item.pos===partOfSpeech?.toLowerCase())
    if(alias){
      const row=db.prepare('SELECT * FROM lexical_entries WHERE entry_id=?').get(alias.entryId) as Entry|undefined
      // Fail closed if a different lexicon release reassigns the identifier.
      if(row&&greekExactKey(row.headword)===greekExactKey(alias.headword)){rows=[row];method='alias'}
    }
  }
  return {state:rows.length===1?'exact':rows.length?'ambiguous':'unmatched',method,entries:rows.map(summary)}
}
export function lookupGreekToken(lexiconPath:string,corpusPath:string,corpus:'lxx'|'nt',tokenId:string|number):GreekLexiconMatch{
  const source=openGreekLexicon(corpusPath),lexicon=openGreekLexicon(lexiconPath)
  const row=source.prepare(`SELECT lemma,part_of_speech,${corpus==='lxx'?"strongs, NULL AS english":"strong_number AS strongs, english"} FROM words WHERE id=?`).get(tokenId) as {lemma:string;strongs:string;part_of_speech:string;english:string|null}|undefined
  if(!row)return {state:'unmatched',entries:[]}
  const match=lookupGreekLexicon(lexicon,row.lemma??'',row.strongs,row.part_of_speech,corpus)
  // The NT source distinguishes the persons Jesus and Joshua explicitly.
  // Keep every entry if its person is not identified unambiguously.
  const person=corpus==='nt'&&/^G?0*2424$/i.test(row.strongs??'')?row.english?.replace(/[’']/g,'').trim().toLowerCase():undefined
  if(person==='jesus'||person==='joshua'){
    const entries=match.entries.filter(entry=>entry.gloss.trim().toLowerCase()===person)
    if(entries.length)return {...match,state:entries.length===1?'exact':'ambiguous',entries}
  }
  return match
}
/** Exact accent-insensitive form fallback for CATSS Greek members that have no
 * canonical LXX word ID. Candidate identities come only from indexed exact
 * normalized forms in LXX; homographs are all returned, never guessed. */
export function lookupGreekForm(lexiconPath:string,corpusPath:string,corpus:'lxx'|'nt',form:string):GreekLexiconMatch{
  if(corpus!=='lxx'||!form.trim())return {state:'unmatched',method:'form',entries:[]}
  const source=openGreekLexicon(corpusPath),lexicon=openGreekLexicon(lexiconPath)
  const normalized=greekRelaxedKey(form)
  const candidates=source.prepare('SELECT DISTINCT lemma,part_of_speech,strongs AS strong FROM words WHERE normalized=?').all(normalized) as Array<{lemma:string|null;part_of_speech:string|null;strong:string|null}>
  const entries=new Map<string,GreekLexiconEntry>()
  for(const candidate of candidates){
    const match=lookupGreekLexicon(lexicon,candidate.lemma??'',candidate.strong??'',candidate.part_of_speech??'',corpus)
    for(const entry of match.entries)entries.set(entry.entryId,entry)
  }
  const values=[...entries.values()].sort((a,b)=>a.entryId.localeCompare(b.entryId))
  return {state:values.length===1?'exact':values.length?'ambiguous':'unmatched',method:'form',entries:values}
}
export function browseGreekLexicon(path:string,request:LibraryBrowseRequest):LibraryBrowseResult{
  const db=openGreekLexicon(path),started=Date.now(),page=Math.max(1,request.page??1),pageSize=Math.min(100,Math.max(1,request.pageSize??50)),query=greekRelaxedKey(request.query??''),initial=String(request.parent?.initial??''),key=query||initial
  if(!query&&(request.level??'root')==='root'){
    const rows=db.prepare('SELECT substr(relaxed_key,1,1) initial,COUNT(DISTINCT entry_id) total FROM headword_keys GROUP BY 1').all() as Array<{initial:string;total:number}>
    const entries=GREEK_LEXICON_ALPHABET.filter(letter=>rows.some(row=>row.initial===letter)).map(letter=>({key:letter,label:letter,subtitle:`${rows.find(row=>row.initial===letter)!.total} entries`,kind:'group' as const,child:{corpusId:'lsj' as const,level:'entries',parent:{initial:letter},page:1,pageSize}}))
    if(rows.some(row=>!GREEK_LEXICON_ALPHABET.includes(row.initial)))entries.push({key:'Other',label:'Other',subtitle:'Other initials',kind:'group',child:{corpusId:'lsj',level:'entries',parent:{initial:'Other'},page:1,pageSize}})
    return {entries,total:entries.length,page:1,pageSize:entries.length,hierarchy:['letter','entry'],queryMs:Date.now()-started}
  }
  if(!query&&!GREEK_LEXICON_ALPHABET.includes(initial)&&initial!=='Other')return {entries:[],total:0,page,pageSize,hierarchy:['letter','entry'],queryMs:Date.now()-started}
  // Range bounds use the existing index, unlike leading-wildcard LIKE.
  const other=!query&&initial==='Other',where=other?`WHERE substr(k.relaxed_key,1,1) NOT IN (${GREEK_LEXICON_ALPHABET.map(()=>'?').join(',')})`:'WHERE k.relaxed_key>=? AND k.relaxed_key<?',params=other?GREEK_LEXICON_ALPHABET:[key,key+'\uffff']
  const total=(db.prepare(`SELECT COUNT(DISTINCT entry_id) total FROM headword_keys k ${where}`).get(...params) as {total:number}).total
  const rows=db.prepare(`SELECT e.*,MIN(k.relaxed_key) sort_key FROM headword_keys k JOIN lexical_entries e ON e.entry_id=k.entry_id ${where} GROUP BY e.entry_id ORDER BY sort_key,MIN(k.exact_key),e.entry_id LIMIT ? OFFSET ?`).all(...params,pageSize,(page-1)*pageSize) as Entry[]
  return {entries:rows.map(row=>({key:row.entry_id,label:row.headword,subtitle:row.gloss,kind:'document',location:location(row.entry_id)})),total,page,pageSize,hierarchy:['letter','entry'],queryMs:Date.now()-started}
}
export function loadGreekLexiconArticle(path:string,id:string,resolve:(html:string)=>GreekLexiconArticle['references']):DocumentReaderData{
  const db=openGreekLexicon(path)
  const row=db.prepare('SELECT * FROM lexical_entries WHERE entry_id=?').get(id) as Entry|undefined
  if(!row)throw new Error('LSJ entry unavailable')
  const sections=db.prepare("SELECT lexicon,article_html_raw html,article_status status,headword,transliteration,morph morphology,gloss FROM articles WHERE entry_id=? ORDER BY CASE lexicon WHEN 'TBESG' THEN 1 ELSE 2 END").all(id) as GreekLexiconArticle['sections']
  const ordered=db.prepare('SELECT entry_id FROM headword_keys GROUP BY entry_id ORDER BY MIN(relaxed_key),MIN(exact_key),entry_id').all() as Array<{entry_id:string}>,index=ordered.findIndex(item=>item.entry_id===id)
  return {corpusId:'lsj',title:row.headword,source:'STEP Bible / Tyndale House · CC BY 4.0 · SQLite conversion',metadata:{},location:location(id),units:[{id,label:row.headword,primaryText:row.gloss,tokens:[]}],previous:index>0?location(ordered[index-1].entry_id):undefined,next:index+1<ordered.length?location(ordered[index+1].entry_id):undefined,greekLexicon:{headword:row.headword,transliteration:row.transliteration,morphology:row.morph,gloss:row.gloss,sections,references:resolve(sections.map(section=>section.html).join('\n'))}}
}
