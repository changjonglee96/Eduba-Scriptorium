import {openPooledReadonly} from './readonlyPool'
import signMap from '../data/oraccSignMap.json'
import type { CuneiformSign,DocumentReaderUnit } from '../../shared/types'

// ORACC Reader cuneiform line: one entry per grapheme, in line/word/grapheme order. The Unicode sign comes from ORACC itself when present
// ('direct'); otherwise from the corpus-derived unambiguous name/value map (scripts/build-oracc-sign-map.py: 'name' / 'value'); a sign
// that cannot be identified unambiguously stays a gap ('missing') — never guessed. Breakage (damaged/missing) is kept for display.
const names=(signMap as {names:Record<string,string>}).names,values=(signMap as {values:Record<string,string>}).values
type Row={line_id:number;word_id:number;unicode_sign:string|null;sign_name:string|null;grapheme_value:string|null;break_status:string|null}

export function oraccSign(row:Pick<Row,'unicode_sign'|'sign_name'|'grapheme_value'|'break_status'>):Omit<CuneiformSign,'wordStart'>{
  const broken:CuneiformSign['broken']=row.break_status==='missing'?'missing':row.break_status==='damaged'?'damaged':undefined
  const value=(row.grapheme_value??'').trim(),extra={...(broken?{broken}:{}),...(value?{value}:{}),...(row.sign_name?{name:row.sign_name}:{})}
  if(row.unicode_sign)return {text:row.unicode_sign,source:'direct',...extra}
  const byName=row.sign_name?names[row.sign_name]:undefined
  if(byName)return {text:byName,source:'name',...extra}
  const byValue=value?values[value.toLowerCase()]:undefined
  if(byValue)return {text:byValue,source:'value',...extra}
  return {text:'',source:'missing',...extra}
}

/** Adds `cuneiform` to ORACC reader units (unit.id = lines.id). Any DB error leaves the reader unchanged. */
export function attachOraccCuneiform(dbPath:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  const lineIds=units.map(unit=>Number(unit.id)).filter(Number.isSafeInteger)
  if(!lineIds.length)return units
  try{
    const db=openPooledReadonly(dbPath)
    const rows=db.prepare(`SELECT w.line_id,w.id word_id,g.unicode_sign,g.sign_name,g.grapheme_value,g.break_status FROM words w JOIN graphemes g ON g.word_id=w.id
      WHERE w.line_id IN (SELECT value FROM json_each(?)) ORDER BY w.line_id,w.line_token_order,g.grapheme_order`).all(JSON.stringify(lineIds)) as Row[]
    const byLine=new Map<number,CuneiformSign[]>();let lastWord=-1
    for(const row of rows){const list=byLine.get(row.line_id)??[];byLine.set(row.line_id,list);list.push({...oraccSign(row),...(row.word_id!==lastWord&&list.length?{wordStart:true}:{})});lastWord=row.word_id}
    return units.map(unit=>{const signs=byLine.get(Number(unit.id));return signs?.some(sign=>sign.text)?{...unit,cuneiform:signs}:unit})
  }catch(error){console.error('ORACC cuneiform layer unavailable',error);return units}
}

/** Local Search: cuneiform signs of each result word (`word_id` column), attached as `cuneiform` (no context column change). */
export function attachOraccWordCuneiform(dbPath:string,rows:Array<Record<string,unknown>>):Array<Record<string,unknown>>{
  const ids=[...new Set(rows.map(row=>Number(row.word_id)).filter(Number.isSafeInteger))]
  if(!ids.length)return rows
  try{
    const db=openPooledReadonly(dbPath)
    const found=db.prepare(`SELECT word_id,unicode_sign,sign_name,grapheme_value,break_status FROM graphemes WHERE word_id IN (SELECT value FROM json_each(?)) ORDER BY word_id,grapheme_order`).all(JSON.stringify(ids)) as Row[]
    const byWord=new Map<number,CuneiformSign[]>()
    for(const row of found){const list=byWord.get(row.word_id)??[];byWord.set(row.word_id,list);list.push(oraccSign(row))}
    return rows.map(row=>{const signs=byWord.get(Number(row.word_id));return signs?.some(sign=>sign.text)?{...row,cuneiform:signs}:row})
  }catch(error){console.error('ORACC search cuneiform unavailable',error);return rows}
}
