import {existsSync} from 'node:fs'
import path from 'node:path'
import {openPooledReadonly,memoForFile} from './readonlyPool'
import {findResearchFile} from './researchFile'
import type {DocumentReaderUnit} from '../../shared/types'

const FILES=['ugaritic_translations.sqlite'] as const
/** The integrated, external translation sidecar; the source corpus remains read-only. */
export const ugariticTranslationDatabasePaths=(root:string|null|undefined)=>FILES.map(file=>findResearchFile(root,file,[['Ugarit',file],['Translation',file]])).filter((file):file is string=>Boolean(file))
export const ugariticTranslationPaths=(corpus:string,located?:string[])=>located??FILES.flatMap(file=>[path.join(path.dirname(corpus),file),path.join(path.dirname(corpus),'..','Translation',file)]).filter(existsSync)

export function compatibleUgariticTranslations(file:string):boolean{
  return memoForFile(file,'ugaritic-translation-schema',()=>{
    try{
      const db=openPooledReadonly(file)
      const columns=new Set((db.prepare('PRAGMA table_info(line_translations)').all() as {name:string}[]).map(column=>column.name))
      return (db.prepare("SELECT value FROM build_metadata WHERE key='schema_version'").get() as {value:string}|undefined)?.value==='2'
        && ['line_id','ktu','column_label','line_number','translation_ko','translation_en'].every(name=>columns.has(name))
    }catch{return false}
  })
}
export interface UgariticTranslationRow{line_id:number;ktu:string;column_label:string;line_number:string;translation_ko:string;translation_en:string}
/** Read only the requested line IDs by primary key; never scan the corpus or all translations on Reader open. */
export function attachUgariticTranslations(files:string[],title:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  const ids=units.map(unit=>Number(unit.id)).filter(Number.isSafeInteger)
  if(!ids.length)return units
  const found=new Map<number,UgariticTranslationRow>()
  for(const file of files){
    if(!existsSync(file)||!compatibleUgariticTranslations(file))continue
    const missing=ids.filter(id=>!found.has(id)),db=openPooledReadonly(file)
    for(let start=0;start<missing.length;start+=900){
      const chunk=missing.slice(start,start+900)
      for(const row of db.prepare(`SELECT line_id,ktu,column_label,line_number,translation_ko,translation_en FROM line_translations WHERE ktu=? AND line_id IN (${chunk.map(()=>'?').join(',')})`).all(title,...chunk) as UgariticTranslationRow[])found.set(row.line_id,row)
    }
  }
  if(!found.size)return units
  return units.map(unit=>{
    const row=found.get(Number(unit.id))
    if(!row||row.ktu!==title||row.column_label!==(unit.groupLabel??'')||String(row.line_number)!==String(unit.label))return unit
    const translations=[{id:-row.line_id,languageCode:'ko',languageLabel:'한국어',text:row.translation_ko},{id:row.line_id,languageCode:'en',languageLabel:'English',text:row.translation_en}].filter(item=>item.text.trim())
    return {...unit,sourceTranslations:[...(unit.sourceTranslations??[]),...translations]}
  })
}
