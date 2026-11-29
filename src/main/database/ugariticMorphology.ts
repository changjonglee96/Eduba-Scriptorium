import {memoForFile,openPooledReadonly} from './readonlyPool'
import {cucLexemeForm,cucSurface} from './ugariticAnalysis'

// The Morphology line of an Ugaritic word shows the CUC analysis notation ("!(ʔ&a!rgm[+n"). Its grammar is already stored per morpheme
// (part of speech, stem, conjugation, person/gender/number, suffixes), so each notation is shown as that grammar in dictionary
// abbreviations: "G prefc. 1 c. sg. + -n". A notation without stored morphemes stays as written.
type Morpheme={type:string;segment:string;pos:string|null;stem:string|null;form:string|null;person:string|null;gender:string|null;number:string|null;case:string|null;state:string|null;voice:string|null;sp:string|null;sg:string|null;sn:string|null}
// Dictionary (DULAT-style) abbreviations: "G impv. m. sg.", "n. f. pl. gen. cstr. + -h (3 m. sg.)". Labels already written in that style
// in the source ("MN sg. abs. gen.", "emph. functor") are kept as they are; only the CUC notation is decoded.
const POS:Record<string,string>={noun:'n.',adjective:'adj.',adverb:'adv.',conjunction:'conj.',preposition:'prep.',pronoun:'pron.',numeral:'num.',divine_name:'DN',personal_name:'PN',place_name:'TN',pronominal_suffix:'suff.','to give':'vb.','to sit down':'vb.'}
const FORM:Record<string,string>={prefix_conjugation:'prefc.',suffix_conjugation:'suffc.',imperative:'impv.',infinitive:'inf.',active_participle:'act. ptc.',passive_participle:'pass. ptc.'}
const GENDER:Record<string,string>={m:'m.',f:'f.',c:'c.',masculine:'m.',feminine:'f.',common:'c.'}
const NUMBER:Record<string,string>={sg:'sg.',pl:'pl.',du:'du.',singular:'sg.',plural:'pl.',dual:'du.'}
const CASE:Record<string,string>={nom:'nom.',gen:'gen.',acc:'acc.'}
const STATE:Record<string,string>={abs:'abs.',cstr:'cstr.'}
const pgn=(person:string|null,gender:string|null,number:string|null)=>[person??undefined,gender?GENDER[gender]??gender:undefined,number?NUMBER[number]??number:undefined].filter(Boolean).join(' ')
const posLabel=(value:string|null|undefined):string|undefined=>{
  const text=(value??'').trim()
  if(!text||text==='?'||text==='→'||text==='verb')return undefined
  return POS[text]??text.replaceAll('_',' ')
}

function summary(morphemes:Morpheme[],corePos:Map<string,string>):string|undefined{
  const core=morphemes.find(item=>item.type==='lexical_core')
  if(!core)return undefined
  // Reviewed files often leave the part of speech empty: take the one every other analysis of the same lexeme notation gives.
  const verb=core.pos==='verb'||Boolean(core.stem||core.form)
  const parts=[verb?undefined:posLabel(core.pos)??corePos.get(core.segment),core.stem??undefined,core.form?FORM[core.form]??core.form.replaceAll('_',' '):undefined,pgn(core.person,core.gender,core.number)||undefined,core.case?CASE[core.case]??core.case:undefined,core.state?STATE[core.state]??core.state:undefined,core.voice&&core.voice!=='active'&&!core.stem?.endsWith('pass')&&!core.form?.includes(core.voice)?`${core.voice.slice(0,4)}.`:undefined].filter(Boolean)
  if(verb&&!core.stem&&!core.form)parts.unshift('vb.')
  const added=morphemes.filter(item=>item.type==='pronominal_suffix'||item.type==='enclitic').map(item=>{
    const letters=cucSurface(item.segment.replace(/^[+~]/,'')),who=pgn(item.sp,item.sg,item.sn)
    return `+ ${item.type==='enclitic'?'encl. ':''}${letters?`-${letters}`:''}${who?` (${who})`:''}`.trim()
  })
  // A word that is only a suffix or clitic (one source token spread over several words) reads without the leading "+".
  if(!parts.length&&added.length)return added.join(' ').replace(/^\+ /,'')
  if(parts.length||added.length)return [parts.join(' '),...added].filter(Boolean).join(' ')
  // No stored grammar at all: the notation itself still tells verb ([) or noun (/) and the lexeme letters.
  const letters=cucLexemeForm(core.segment.split(',')[0].replace(/^[/[]/,'').replace(/=+$/,'')).replace(/[()]/g,''),homonym=core.segment.match(/\((I|II|III|IV|V)\)/)?.[1]
  const kind=core.segment.includes('[')?'vb.':core.segment.includes('/')?'n.':undefined
  if(/^[/[]/.test(core.segment))return letters?`${kind} ending -${letters}`:kind
  if(/^x+$/.test(letters))return 'illegible'
  return kind?`${letters}${homonym?` (${homonym})`:''} ${kind}`:letters&&letters!==core.segment?`${letters}${homonym?` (${homonym})`:''}`:undefined
}

/** Analysis id → readable grammar (about 35,500 analyses with stored morphemes). */
const summaries=(file:string)=>memoForFile(file,'ugaritic-morphology-summaries-v7',()=>{
  const rows=openPooledReadonly(file).prepare(`SELECT ma.id,ma.analysis_raw raw,m.morpheme_type type,m.analysis_segment segment,m.part_of_speech pos,m.verb_stem stem,m.verb_form form,m.person,m.gender,m.grammatical_number number,
      m.grammatical_case "case",m.state,m.voice,m.suffix_person sp,m.suffix_gender sg,m.suffix_number sn
    FROM morphology_analyses ma JOIN morphemes m ON m.analysis_id=ma.id WHERE ma.analysis_raw IS NOT NULL ORDER BY ma.id,m.morpheme_position`).all() as Array<Morpheme&{id:number;raw:string}>
  const byAnalysis=new Map<number,{raw:string;morphemes:Morpheme[]}>()
  for(const row of rows){const entry=byAnalysis.get(row.id)??{raw:row.raw,morphemes:[]};entry.morphemes.push(row);byAnalysis.set(row.id,entry)}
  // Case/state are decided per occurrence, so a reading belongs to the analysis, not to its notation.
  const seen=new Map<string,Set<string>>()
  for(const row of rows)if(row.type==='lexical_core'){const label=posLabel(row.pos);if(label){const set=seen.get(row.segment)??new Set<string>();set.add(label);seen.set(row.segment,set)}}
  const corePos=new Map([...seen].filter(([,labels])=>labels.size===1).map(([segment,labels])=>[segment,[...labels][0]]))
  const result=new Map<number,string>()
  for(const [id,{morphemes}] of byAnalysis){const text=summary(morphemes,corePos);if(text)result.set(id,text)}
  return result
})

/** Readable Morphology of one word: the grammar of each of its analyses (`ids`, comma-joined analysis ids); the notation when none is stored. */
export function readableUgariticMorphology(file:string,raw:unknown,ids:unknown):string|undefined{
  const notation=typeof raw==='string'&&raw.trim()?raw.trim():undefined
  // "?" is CUC for a word left unanalysed.
  if(notation==='?')return 'not analysed'
  let known:Map<number,string>
  try{known=summaries(file)}catch{return notation}
  const readings=String(ids??'').split(',').map(Number).filter(Number.isSafeInteger).map(id=>known.get(id))
  return readings.length&&readings.every(Boolean)?[...new Set(readings)].join(' / '):notation
}
