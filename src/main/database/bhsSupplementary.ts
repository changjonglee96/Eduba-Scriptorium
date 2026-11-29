import type {CatssLxxToken,DocumentLocation,DocumentReaderData,DocumentReaderUnit,SupplementaryPassage} from '../../shared/types'
import {readableLxxMorphology} from '../../shared/lxxMorphology'
import {memoForFile,openPooledReadonly} from './readonlyPool'
import {loadSupplementaryDssSegments} from './bhsWitnesses'
import {supplementaryTranslationsFor as translationsFor} from './supplementaryTranslation'

export interface BhsSupplementaryResources {lxx?:string;dss?:string;translations?:string}
type WorkKey=SupplementaryPassage['workKey']
type Translations=Map<string,{ko?:string;en?:string}>
const titles:Record<WorkKey,[string,string]>={
  ps151_lxx:['시편 151편 (LXX)','Psalm 151 (LXX)'],
  ps151a_dss:['시편 151A (DSS)','Psalm 151A (DSS)'],
  ps151b_dss:['시편 151B (DSS)','Psalm 151B (DSS)'],
}

export const psalm151Location=(verse='1',workKey:WorkKey='ps151_lxx'):DocumentLocation=>({corpusId:'bhs',book:'Psalmi',chapter:151,verse,contextUnitId:`supplementary:${workKey}:${verse}`,tokenId:`supplementary:${workKey}:${verse}`,tokenPosition:1})

/** Catalog entries depend on the selected external resources, never bundled text. */
export function hasSupplementaryBhsPassage(paths:BhsSupplementaryResources,book:string,chapter:number,verse?:string):boolean{
  if(book==='Josua'&&chapter===5&&verse==='0'&&paths.dss){
    return memoForFile(paths.dss,'supplementary-joshua-5-0',()=>Boolean(openPooledReadonly(paths.dss!).prepare("SELECT 1 FROM biblical_references WHERE book='Josh' AND chapter='5' AND verse='0' LIMIT 1").get()))
  }
  if(book!=='Psalmi'||chapter!==151||(verse!==undefined&&!/^[1-7]$/.test(verse)))return false
  if(paths.lxx&&memoForFile(paths.lxx,'supplementary-lxx-ps151',()=>Boolean(openPooledReadonly(paths.lxx!).prepare("SELECT 1 FROM words WHERE book='Ps' AND chapter='151' LIMIT 1").get())))return true
  return Boolean(paths.dss&&memoForFile(paths.dss,'supplementary-dss-ps151',()=>Boolean(openPooledReadonly(paths.dss!).prepare(`SELECT 1 FROM documents d JOIN document_occurrences o ON o.document_id=d.id
    JOIN physical_units p ON p.document_occurrence_id=o.id JOIN lines l ON l.physical_unit_id=p.id JOIN words w ON w.line_id=l.id
    WHERE d.canonical_designation='11Q5' AND o.occurrence_type='nonbiblical_dss' AND p.label='28' AND l.line_label='3' LIMIT 1`).get())))
}


function unit(workKey:WorkKey,segment:string,sourceReference:string,translations:Translations):DocumentReaderUnit{
  const [titleKo,titleEn]=titles[workKey],isTitle=segment==='title'
  const chapter=workKey==='ps151a_dss'?'151A':workKey==='ps151b_dss'?'151B':'151'
  return {id:`supplementary:${workKey}:${segment}`,label:`${chapter}:${isTitle?'0':segment}`,groupLabel:titleEn,primaryText:'',tokens:[],canonicalTextMissing:true,
    supplementary:{workKey,titleKo,titleEn,sourceReference,isTitle,translations:translations.get(`${workKey}:${segment}`)}}
}

function lxxPsalm151(path:string,translations:Translations):DocumentReaderUnit[]{
  type Row={id:number;verse:string;word_position:number;surface:string;lemma:string|null;part_of_speech:string|null;morphology_raw:string|null;gloss:string|null;bol_gloss:string|null}
  const rows=openPooledReadonly(path).prepare("SELECT id,verse,word_position,surface,lemma,part_of_speech,morphology_raw,gloss,bol_gloss FROM words WHERE book='Ps' AND chapter='151' ORDER BY CAST(verse AS INTEGER),word_position").all() as Row[]
  if(!rows.length)return []
  const firstVerse=rows.filter(row=>Number(row.verse)===1)
  // The canonical DB stores the superscription as the first14 words of verse1.
  // Verify its actual boundary before separating the title translation.
  const separateTitle=firstVerse[0]?.surface==='οὗτος'&&firstVerse[13]?.surface==='Γολιαδ'&&firstVerse[14]?.surface==='μικρὸς'
  const segments=new Map<string,Row[]>()
  for(const row of rows){const key=separateTitle&&Number(row.verse)===1&&row.word_position<=14?'title':String(Number(row.verse));const list=segments.get(key)??[];list.push(row);segments.set(key,list)}
  return [...segments].map(([segment,words])=>{
    const result=unit('ps151_lxx',segment,`LXX Psalm 151:${segment==='title'?'superscription':segment}`,translations)
    result.supplementary!.sourceWordIds=words.map(row=>row.id)
    result.catssLxxTokens=words.map((row):CatssLxxToken=>({id:row.id,memberId:-row.id,alignmentGroupId:-row.id,sourceOrder:row.word_position,memberOrder:row.word_position,
      surface:row.surface.replace(/\?/g,''),canonicalWordId:row.id,lemma:row.lemma??undefined,partOfSpeech:row.part_of_speech??undefined,morphology:readableLxxMorphology(row.morphology_raw??''),meaning:row.gloss||row.bol_gloss||undefined,edition:'Ps',lxxPlus:true,isAddition:true,relationType:'addition'}))
    result.catssLxxText=result.catssLxxTokens.map(word=>word.surface).join(' ');result.catssLxxAvailable=true
    return result
  })
}

type Boundary=readonly [line:number,position:number]
/** Audited11Q5 column28 boundaries. These are internal DSS verse divisions,
 * not claims of one-to-one alignment with the Greek Psalm151. */
const dssSegments:Array<{workKey:WorkKey;segment:string;start:Boundary;end:Boundary}>=[
  {workKey:'ps151a_dss',segment:'title',start:[3,1],end:[3,6]},
  {workKey:'ps151a_dss',segment:'1',start:[3,7],end:[4,8]},
  {workKey:'ps151a_dss',segment:'2',start:[4,9],end:[4,14]},
  {workKey:'ps151a_dss',segment:'3',start:[5,1],end:[6,18]},
  {workKey:'ps151a_dss',segment:'4',start:[7,1],end:[8,8]},
  {workKey:'ps151a_dss',segment:'5',start:[8,9],end:[9,14]},
  {workKey:'ps151a_dss',segment:'6',start:[9,15],end:[10,10]},
  {workKey:'ps151a_dss',segment:'7',start:[10,11],end:[12,2]},
  {workKey:'ps151b_dss',segment:'title',start:[13,1],end:[13,10]},
  {workKey:'ps151b_dss',segment:'1',start:[13,11],end:[14,6]},
  {workKey:'ps151b_dss',segment:'2',start:[14,7],end:[14,11]},
]

function dssPsalm151(path:string,translations:Translations):DocumentReaderUnit[]{
  type Row={id:number;surface:string;line:number;position:number}
  const rows=openPooledReadonly(path).prepare(`SELECT w.id,w.surface_full surface,CAST(l.line_label AS INTEGER) line,w.word_position position
    FROM documents d JOIN document_occurrences o ON o.document_id=d.id
    JOIN physical_units p ON p.document_occurrence_id=o.id JOIN lines l ON l.physical_unit_id=p.id JOIN words w ON w.line_id=l.id
    WHERE d.canonical_designation='11Q5' AND o.occurrence_type='nonbiblical_dss' AND p.label='28'
      AND CAST(l.line_label AS INTEGER) BETWEEN 3 AND 14 ORDER BY l.line_position,w.word_position`).all() as Row[]
  if(!rows.length)return []
  const coordinate=(line:number,position:number)=>line*1000+position
  const groups=dssSegments.map(segment=>rows.filter(row=>coordinate(row.line,row.position)>=coordinate(...segment.start)&&coordinate(row.line,row.position)<=coordinate(...segment.end)))
  // Fail explicitly rather than silently attach translations to partial/wrong source rows.
  if(groups.some((words,index)=>!words.length||coordinate(words[0].line,words[0].position)!==coordinate(...dssSegments[index].start)||coordinate(words.at(-1)!.line,words.at(-1)!.position)!==coordinate(...dssSegments[index].end)))throw Error('DSS Psalm151 source boundaries differ from the audited11Q5 column28 text.')
  if(groups.flat().length!==rows.length||new Set(groups.flat().map(row=>row.id)).size!==rows.length)throw Error('DSS Psalm151 source segmentation is incomplete or overlapping.')
  const wordsBySegment=loadSupplementaryDssSegments(path,groups)
  return dssSegments.map((segment,index)=>{
    const sourceReference=`11Q5 28:${segment.start[0]}${segment.end[0]===segment.start[0]?'':`–${segment.end[0]}`}`
    const result=unit(segment.workKey,segment.segment,sourceReference,translations),words=wordsBySegment[index]
    result.supplementary!.sourceWordIds=groups[index].map(row=>row.id)
    result.dssWitnesses=[{designation:'11Q5',text:words.map(word=>word.text+word.after).join('').trim(),words}]
    return result
  })
}

/** Rough LXX ↔ 11Q5 correspondence for the BHS Reader (user decision 2026-10-20): each Greek verse row carries the
 * 11Q5 segments it approximately matches, in source order. Not a word-level alignment. Each witness retains its independent translation. */
const PSALM151_PAIRS:Array<[lxx:string,dss:Array<[WorkKey,string]>]>=[
  ['title',[['ps151a_dss','title']]],['1',[['ps151a_dss','1']]],['2',[['ps151a_dss','2']]],
  ['3',[['ps151a_dss','3'],['ps151a_dss','4']]],['4',[['ps151a_dss','5']]],['5',[['ps151a_dss','6'],['ps151a_dss','7']]],
  ['6',[['ps151b_dss','title'],['ps151b_dss','1']]],['7',[['ps151b_dss','2']]],
]
/** Psalm 151 for the BHS Reader: one row per LXX verse with its approximate 11Q5 parallel; DSS-only or LXX-only stays separate. */
export function loadBhsPsalm151Parallel(paths:BhsSupplementaryResources):DocumentReaderUnit[]{
  const units=loadBhsPsalm151(paths),segment=(unit:DocumentReaderUnit)=>String(unit.id).split(':').at(-1)
  const lxx=units.filter(unit=>unit.supplementary?.workKey==='ps151_lxx'),dss=units.filter(unit=>unit.supplementary?.workKey!=='ps151_lxx')
  if(!lxx.length||!dss.length)return units
  const find=(workKey:WorkKey,key:string)=>dss.find(unit=>unit.supplementary?.workKey===workKey&&segment(unit)===key)
  return PSALM151_PAIRS.flatMap(([verse,targets])=>{
    const greek=lxx.find(unit=>segment(unit)===verse);if(!greek)return []
    const parts=targets.flatMap(([workKey,key])=>{const found=find(workKey,key);return found?[found]:[]})
    const words=parts.flatMap((part,index)=>(part.dssWitnesses?.[0]?.words??[]).map((word,position,list)=>({...word,...(position===list.length-1&&index<parts.length-1&&!word.after?{after:' '}:{})})))
    const references=parts.map(part=>part.supplementary!.sourceReference)
    return [{...greek,groupLabel:'Psalm 151 (LXX · 11Q5)',
      supplementaryWitnessTranslations:{lxx:greek.supplementary?.translations,dss:{
        ...Object.fromEntries((['ko','en'] as const).flatMap(language=>{const text=parts.map(part=>part.supplementary?.translations?.[language]).filter(Boolean).join(' ');return text?[[language,text]]:[]}))}},
      supplementary:{...greek.supplementary!,translations:undefined,titleKo:'시편 151편 (LXX · 11Q5)',titleEn:'Psalm 151 (LXX · 11Q5)',parallelRow:true,parallelReference:references.join(', ')},
      ...(words.length?{dssWitnesses:[{designation:'11Q5',words,text:words.map(word=>word.text+word.after).join('').trim()}]}:{})}]
  })
}

export function loadBhsPsalm151(paths:BhsSupplementaryResources):DocumentReaderUnit[]{
  const translations=translationsFor(paths.translations)
  return [...(paths.lxx?lxxPsalm151(paths.lxx,translations):[]),...(paths.dss?dssPsalm151(paths.dss,translations):[])]
}

/** The complete nun line parallels LXX144:13. The11Q5 liturgical refrain
 * remains within its witness text; it is not numbered as another verse. */
export function projectPsalm145Additions(data:DocumentReaderData,paths:BhsSupplementaryResources):DocumentReaderData{
  if(data.corpusId!=='bhs'||data.location.book!=='Psalmi'||Number(data.location.chapter)!==145)return data
  // A rebuilt LXX/DSS file whose 13a boundaries no longer match drops only the additional row; Psalm 145 itself still opens.
  try{return psalm145WithAdditions(data,paths)}catch(error){console.error('Psalm 145:13a witness rows unavailable',error);return data}
}
function psalm145WithAdditions(data:DocumentReaderData,paths:BhsSupplementaryResources):DocumentReaderData{
  type GreekRow={id:number;word_position:number;surface:string;lemma:string|null;part_of_speech:string|null;morphology_raw:string|null;gloss:string|null;bol_gloss:string|null}
  const greek=paths.lxx?memoForFile(paths.lxx,'ps145-nun-greek',()=>{
    const rows=openPooledReadonly(paths.lxx!).prepare("SELECT id,word_position,surface,lemma,part_of_speech,morphology_raw,gloss,bol_gloss FROM words WHERE book='Ps' AND chapter='144' AND verse='13' ORDER BY word_position").all() as GreekRow[]
    const start=rows.findIndex(row=>row.surface==='πιστὸς'),tail=start<0?[]:rows.slice(start)
    if(tail.length&&tail.map(row=>row.surface).join(' ')!=='πιστὸς κύριος ἐν τοῖς λόγοις αὐτοῦ καὶ ὅσιος ἐν πᾶσι τοῖς ἔργοις αὐτοῦ')throw Error('LXX Psalm145 nun boundaries differ from the reviewed source.')
    return tail
  }):[] as GreekRow[]
  const dss=paths.dss?memoForFile(paths.dss,'ps145-nun-dss',()=>{
    const rows=openPooledReadonly(paths.dss!).prepare(`SELECT w.id,w.surface_full surface FROM words w JOIN document_occurrences o ON o.id=w.document_occurrence_id
      JOIN documents d ON d.id=o.document_id JOIN lines l ON l.id=w.line_id JOIN physical_units p ON p.id=l.physical_unit_id
      WHERE d.canonical_designation='11Q5' AND o.occurrence_type='biblical_dss' AND p.label='17' AND w.id BETWEEN 478756 AND 478774 ORDER BY w.id`).all() as Array<{id:number;surface:string}>
    if(rows.length&&(rows.length!==19||rows[0].surface!=='נאמן'||rows[1].surface!=='אלוהים'||rows[8].surface!=='מעשי׳ו'||rows[9].surface!=='ברוך'))throw Error('DSS Psalm145 nun boundaries differ from the reviewed source.')
    return {ids:rows.map(row=>row.id),words:loadSupplementaryDssSegments(paths.dss!,[rows])}
  }):{ids:[] as number[],words:[]}
  const greekIds=new Set(greek.map(row=>row.id)),dssIds=new Set(dss.ids)
  if(!greekIds.size&&!dssIds.size)return data
  const translations=translationsFor(paths.translations)
  const rows:DocumentReaderUnit[]=['a'].flatMap(suffix=>{
    const source=greek,words=dss.words[0]??[]
    if(!source.length&&!words.length)return []
    const tokens:CatssLxxToken[]=source.map(row=>({id:row.id,canonicalWordId:row.id,memberId:-row.id,alignmentGroupId:-row.id,memberOrder:row.word_position,sourceOrder:row.word_position,surface:row.surface,lemma:row.lemma??undefined,partOfSpeech:row.part_of_speech??undefined,morphology:readableLxxMorphology(row.morphology_raw??''),meaning:row.gloss||row.bol_gloss||undefined,edition:'Ps',lxxPlus:true,isAddition:true,relationType:'addition'}))
    return [{id:`Psalmi:145:13${suffix}`,label:`13${suffix}`,primaryText:'',tokens:[],canonicalTextMissing:true,
      supplementaryWitnessTranslations:{lxx:translations.get('ps145_13a_lxx:13a'),dss:translations.get('ps145_13a_dss:13a')},
      ...(tokens.length?{catssLxxTokens:tokens,catssLxxText:tokens.map(token=>token.surface).join(' '),catssLxxAvailable:true}:{}),
      ...(words.length?{dssWitnesses:[{designation:'11Q5',words,text:words.map(word=>word.text+word.after).join('').trim()}]}:{})}]
  })
  const units=data.units.filter(unit=>!/^13[abc]$/.test(unit.label)).flatMap(unit=>{
    if(unit.label!=='13')return [unit]
    const catss=unit.catssLxxTokens?.filter(token=>!greekIds.has(token.canonicalWordId??token.id))
    const witnesses=unit.dssWitnesses?.map(witness=>{
      if(!witness.words)return witness
      const words=witness.words.filter(word=>!dssIds.has(Number(word.id)))
      return {...witness,words,text:words.map(word=>word.text+word.after).join('').trim()}
    })
    return [{...unit,catssLxxTokens:catss,catssLxxText:catss?.map(token=>token.surface).join(' ')??unit.catssLxxText,dssWitnesses:witnesses},...rows]
  })
  return {...data,units}
}
