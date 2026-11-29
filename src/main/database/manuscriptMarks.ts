import Database from 'better-sqlite3'
import {openPooledReadonly} from './readonlyPool'
import type { DocumentReaderUnit,DssSign,TargumMark,UgariticSign } from '../../shared/types'

// Sign- and segment-level manuscript marks: DSS TF `signs` (reconstruction, uncertainty, lacuna, corrections, …) and ETCBC Targum
// `source_structure_nodes` segments (variant, addition, deletions, …). Shown in the Reader as lighter reconstructed letters, small marks
// that open a popover, and in Word detail. Any DB error leaves the data unchanged.
type SignRow={word_id:number;glyph:string|null;script:string|null;reconstruction:unknown;uncertainty:unknown;missing:unknown;correction:unknown;removed:unknown;vacat:unknown;alternative_reading:unknown}
const on=(value:unknown)=>value!==null&&value!==undefined&&value!==''&&value!==0&&value!=='0'

export function loadDssSigns(db:Database.Database,wordIds:number[]):Map<number,DssSign[]>{
  const found=new Map<number,DssSign[]>()
  if(!wordIds.length||!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='signs'").get())return found
  const rows=db.prepare(`SELECT word_id,glyph,script,reconstruction,uncertainty,missing,correction,removed,vacat,alternative_reading FROM signs
    WHERE word_id IN (SELECT value FROM json_each(?)) ORDER BY word_id,sign_position,id`).all(JSON.stringify([...new Set(wordIds)])) as SignRow[]
  for(const row of rows){
    const glyph=String(row.glyph??'')
    // ETCBC transcription helpers are not letters: ׳ morpheme boundary, ╱ line break, + join mark; # / ? alone = an illegible trace.
    if(glyph==='׳'||glyph==='╱'||glyph==='+')continue
    const illegible=/^\s*[#?]\s*$/.test(glyph)
    const sign:DssSign={g:on(row.missing)?'':illegible?'◦':glyph}
    if(illegible)sign.ill=1
    if(on(row.reconstruction))sign.r=1
    if(on(row.uncertainty))sign.u=Number(row.uncertainty)||1
    if(on(row.missing))sign.lac=1
    if(on(row.correction))sign.c=Number(row.correction)||1
    if(on(row.removed))sign.x=1
    if(on(row.vacat))sign.v=1
    if(on(row.alternative_reading))sign.alt=1
    if(row.script==='paleohebrew')sign.paleo=1
    const list=found.get(row.word_id)??[];found.set(row.word_id,list);list.push(sign)
  }
  return found
}

function withDb<T>(dbPath:string,fallback:T,run:(db:Database.Database)=>T):T{
  try{return run(openPooledReadonly(dbPath))}
  catch(error){console.error('manuscript marks unavailable',error);return fallback}
}
const tokenIds=(units:DocumentReaderUnit[])=>units.flatMap(unit=>unit.tokens.map(token=>Number(token.id))).filter(Number.isSafeInteger)

/** DSS Reader: letters of every word with their sign marks. */
export function attachDssReaderSigns(dbPath:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  return withDb(dbPath,units,db=>{
    const signs=loadDssSigns(db,tokenIds(units))
    return units.map(unit=>({...unit,tokens:unit.tokens.map(token=>{const list=signs.get(Number(token.id));return list?.length?{...token,dssSigns:list}:token})}))
  })
}

export const TARGUM_MARKS:TargumMark[]=['variant','addition','editorial_deletion','scribal_deletion','interlinear','marked_text','broken_text','incomplete']
/** Targum Reader: the source segment types that carry a textual note for each word. */
export function attachTargumMarks(dbPath:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  return withDb(dbPath,units,db=>{
    const ids=tokenIds(units)
    if(!ids.length)return units
    // Only these words receive marks, so their own links (the word-first primary key) are enough: no scan of all 927k
    // links by node. Kinds stay in node order, as the apparatus lists them.
    const rows=db.prepare(`SELECT n.node_type_value kind,l.word_id
      FROM word_structure_links l JOIN source_structure_nodes n ON n.id=l.structure_node_id
      WHERE l.word_id IN (SELECT value FROM json_each(?)) AND n.node_type_value IN (${TARGUM_MARKS.map(kind=>`'${kind}'`).join(',')})
      ORDER BY n.id,l.word_id`).all(JSON.stringify(ids)) as Array<{kind:TargumMark;word_id:number}>
    const marksByWord=new Map<number,TargumMark[]>()
    for(const row of rows){const marks=marksByWord.get(row.word_id)??[];if(!marks.includes(row.kind))marks.push(row.kind);marksByWord.set(row.word_id,marks)}
    return units.map(unit=>({...unit,tokens:unit.tokens.map(token=>{
      const marks=marksByWord.get(Number(token.id))
      return marks?.length?{...token,targumMarks:marks}:token
    })}))
  })
}

/** Ugaritic (CUC) Reader: per-letter marks from `signs` (emendation, certainty, alternative reading, continuation) and the tablet side of each line.
 *  A word gets `ugSigns` only when one of its letters carries a mark and its letters spell the stored surface exactly; others render unchanged. */
export function attachUgariticMarks(dbPath:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  return withDb(dbPath,units,db=>{
    const ids=JSON.stringify([...new Set(tokenIds(units))]),lineIds=JSON.stringify(units.map(unit=>Number(unit.id)).filter(Number.isSafeInteger))
    const sides=new Map((db.prepare("SELECT id,side FROM lines WHERE id IN (SELECT value FROM json_each(?))").all(lineIds) as Array<{id:number;side:string|null}>).map(row=>[row.id,String(row.side??'').trim()]))
    const rows=db.prepare(`SELECT word_id,latin_sign,ugaritic_sign,emendation,certainty,alternative_reading,continuation FROM signs WHERE word_id IN (SELECT value FROM json_each(?)) ORDER BY word_id,sign_position`).all(ids) as Array<{word_id:number;latin_sign:string|null;ugaritic_sign:string|null;emendation:string|null;certainty:string|null;alternative_reading:string|null;continuation:string|null}>
    const byWord=new Map<number,UgariticSign[]>()
    for(const row of rows){
      const list=byWord.get(row.word_id)??[];byWord.set(row.word_id,list)
      const letter=String(row.latin_sign??'')
      // blank signs and the word divider "." are not letters of the word (drk.tk is the word drktk); a continuation mark on one belongs
      // to the letter before it. Keeping "." made 1,430 marked words fail the surface check below and lose their marks.
      if(!letter.trim()||letter.trim()==='.'){if(row.continuation&&list.length)list[list.length-1].cont=1;continue}
      // a stand-alone "?" sign (18 words, e.g. hyt?) marks the letter before it as uncertain
      if(letter.trim()==='?'){if(list.length)list[list.length-1].u=1;continue}
      const sign:UgariticSign={g:letter,...(row.ugaritic_sign?.trim()?{s:row.ugaritic_sign.trim()}:{})}
      if(row.emendation==='restored')sign.r=1;else if(row.emendation==='missing')sign.lac=1;else if(row.emendation==='excised')sign.x=1;else if(row.emendation==='redundant')sign.red=1;else if(row.emendation==='remark')sign.rem=1
      if(row.certainty==='False')sign.u=1
      if(row.alternative_reading?.trim())sign.alt=row.alternative_reading.trim()
      if(row.continuation)sign.cont=1
      list.push(sign)
    }
    return units.map(unit=>({...unit,...(sides.get(Number(unit.id))?{side:sides.get(Number(unit.id))}:{}),tokens:unit.tokens.map(token=>{
      const signs=byWord.get(Number(token.id))
      if(!signs?.some(sign=>sign.r||sign.lac||sign.x||sign.red||sign.rem||sign.u||sign.alt||sign.cont)||signs.map(sign=>sign.g).join('')!==token.surface)return token
      return {...token,ugSigns:signs}
    })}))
  })
}
