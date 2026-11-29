import Database from 'better-sqlite3'
import {openPooledReadonly} from './readonlyPool'
import type { DocumentReaderUnit,ScriptWord } from '../../shared/types'

// Native-script layers for Hittite (TLHdig line cuneiform, lines.cuneiform_unicode) and Egyptian (AES hieroglyphs per word,
// hieroglyphic_forms 'html_entity'). TLHdig stores cuneiform per line only and the per-word split cannot be recovered reliably, so a
// Hittite search row shows the cuneiform of its line (script_scope 'line'). Any DB error leaves the rows/units unchanged.
// Egyptian Unicode forms: AED-TEI/ORAEC 'unicode', AES 'html_entity', UD 'ud_hiero', and 'unicode_from_mdc' (12 MdC-only words converted by
// Unicode sign name, 2026-10-02); one per word, in that order.
const HIERO_TYPES=`'unicode','html_entity','ud_hiero','unicode_from_mdc'`,HIERO_RANK=`CASE h.representation_type WHEN 'unicode' THEN 0 WHEN 'html_entity' THEN 1 WHEN 'ud_hiero' THEN 2 ELSE 3 END`
const entity=/&#x([0-9a-f]+);|&#(\d+);/gi
export const decodeHieroglyphs=(value:string)=>value.replace(entity,(_,hex,dec)=>String.fromCodePoint(hex?parseInt(hex,16):Number(dec)))

function withDb<T>(dbPath:string,fallback:T,run:(db:Database.Database)=>T):T{
  try{return run(openPooledReadonly(dbPath))}
  catch(error){console.error('script layer unavailable',error);return fallback}
}
const ids=(values:unknown[])=>JSON.stringify([...new Set(values.map(Number).filter(Number.isSafeInteger))])

/** AES sign codes per word: MdC Gardiner spelling ('mdc_gardiner') and the sign inventory ('sign_inventory'). */
function sourceCodes(db:Database.Database,sql:string,param:string){
  const codes=new Map<number,{gardiner?:string;inventory?:string}>()
  for(const row of db.prepare(sql).all(param) as Array<{id:number;type:string;value:string}>){const entry=codes.get(row.id)??{};codes.set(row.id,entry);if(row.type==='mdc_gardiner')entry.gardiner??=row.value;else entry.inventory??=row.value}
  return codes
}

/** Hittite Reader: unit.id = lines.id. */
export function attachHittiteCuneiform(dbPath:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  return withDb(dbPath,units,db=>{
    const found=new Map((db.prepare(`SELECT id,cuneiform_unicode,language FROM lines WHERE id IN (SELECT value FROM json_each(?)) AND cuneiform_unicode<>''`).all(ids(units.map(unit=>unit.id))) as Array<{id:number;cuneiform_unicode:string;language:string|null}>).map(row=>[row.id,row]))
    return units.map(unit=>{const line=found.get(Number(unit.id));return line?{...unit,scriptText:line.cuneiform_unicode,scriptLanguage:line.language??undefined}:unit})
  })
}

/** Egyptian Reader: unit.id = sentence_occurrences.id; words in order, separated by spaces. */
export function attachEgyptianHieroglyphs(dbPath:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  return withDb(dbPath,units,db=>{
    const codes=sourceCodes(db,`SELECT h.word_occurrence_id id,h.representation_type type,h.value FROM word_occurrences wo JOIN hieroglyphic_forms h ON h.word_occurrence_id=wo.id AND h.representation_type IN ('mdc_gardiner','sign_inventory') WHERE wo.sentence_occurrence_id IN (SELECT value FROM json_each(?))`,ids(units.map(unit=>unit.id)))
    const rows=db.prepare(`SELECT wo.sentence_occurrence_id unit_id,wo.id word_id,wo.transcription,h.value FROM word_occurrences wo JOIN hieroglyphic_forms h ON h.word_occurrence_id=wo.id AND h.representation_type IN (${HIERO_TYPES})
      WHERE wo.sentence_occurrence_id IN (SELECT value FROM json_each(?)) ORDER BY wo.sentence_occurrence_id,wo.word_position,wo.id,${HIERO_RANK},h.id`).all(ids(units.map(unit=>unit.id))) as Array<{unit_id:number;word_id:number;transcription:string|null;value:string}>
    const byUnit=new Map<number,ScriptWord[]>(),seen=new Set<number>()
    for(const row of rows){if(seen.has(row.word_id))continue;seen.add(row.word_id);const list=byUnit.get(row.unit_id)??[];byUnit.set(row.unit_id,list);list.push({text:decodeHieroglyphs(row.value),...(row.transcription?{word:row.transcription}:{}),...codes.get(row.word_id)})}
    return units.map(unit=>{const words=byUnit.get(Number(unit.id));return words?.length?{...unit,scriptText:words.map(word=>word.text).join(' '),scriptWords:words}:unit})
  })
}

/** Local Search, Hittite: the cuneiform of each result word's line. */
export function attachHittiteSearchCuneiform(dbPath:string,rows:Array<Record<string,unknown>>):Array<Record<string,unknown>>{
  return withDb(dbPath,rows,db=>{
    const found=new Map((db.prepare(`SELECT w.id,l.cuneiform_unicode,l.language FROM words w JOIN lines l ON l.id=w.line_id WHERE w.id IN (SELECT value FROM json_each(?)) AND l.cuneiform_unicode<>''`).all(ids(rows.map(row=>row.word_id??row.id))) as Array<{id:number;cuneiform_unicode:string;language:string|null}>).map(row=>[row.id,row]))
    return rows.map(row=>{const line=found.get(Number(row.word_id??row.id));return line?{...row,script_text:line.cuneiform_unicode,script_language:line.language,script_scope:'line'}:row})
  })
}

/** Local Search, Egyptian: the hieroglyphs of each result word (word_occurrence_id, or id for canonical_egyptian_words). */
export function attachEgyptianSearchHieroglyphs(dbPath:string,rows:Array<Record<string,unknown>>):Array<Record<string,unknown>>{
  return withDb(dbPath,rows,db=>{
    const key=(row:Record<string,unknown>)=>Number(row.word_occurrence_id??row.id)
    const found=new Map<number,string>()
    for(const row of db.prepare(`SELECT h.word_occurrence_id id,h.value FROM hieroglyphic_forms h WHERE h.word_occurrence_id IN (SELECT value FROM json_each(?)) AND h.representation_type IN (${HIERO_TYPES}) ORDER BY h.word_occurrence_id,${HIERO_RANK},h.id`).all(ids(rows.map(key))) as Array<{id:number;value:string}>)if(!found.has(row.id))found.set(row.id,decodeHieroglyphs(row.value))
    const codes=sourceCodes(db,`SELECT word_occurrence_id id,representation_type type,value FROM hieroglyphic_forms WHERE word_occurrence_id IN (SELECT value FROM json_each(?)) AND representation_type IN ('mdc_gardiner','sign_inventory')`,ids(rows.map(key)))
    return rows.map(row=>{const code=codes.get(key(row));if(code?.gardiner)row={...row,script_gardiner:code.gardiner};if(code?.inventory)row={...row,script_inventory:code.inventory};const text=found.get(key(row))??(typeof row.hieroglyphic==='string'&&row.hieroglyphic.includes('&#')?decodeHieroglyphs(row.hieroglyphic):undefined);return text?{...row,script_text:text}:row})
  })
}
