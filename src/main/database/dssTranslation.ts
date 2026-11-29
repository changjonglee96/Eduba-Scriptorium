import {existsSync} from 'node:fs'
import path from 'node:path'
import {openPooledReadonly,memoForFile} from './readonlyPool'
import {findResearchFile} from './researchFile'
import type {DocumentReaderUnit} from '../../shared/types'

// Translation/DSS_translation.sqlite (DSS/ before 1.0.3): Open Dead Sea English line translations (CC BY-NC 4.0, machine first draft),
// keyed by dss.sqlite lines.id. Only lines with a real translation are stored.
export const DSS_TRANSLATION_FILE='DSS_translation.sqlite'
export const DSS_TRANSLATION_LABEL='English · Open Dead Sea (draft)'
export const DSS_KOREAN_TRANSLATION_LABEL='한국어 · Open Dead Sea 영어 초안에서 번역 (draft)'

/** The research root's DSS translation file: Translation/ is its home, DSS/ (beside dss.sqlite) the earlier place. */
export const dssTranslationDatabasePath=(root:string|null|undefined)=>findResearchFile(root,DSS_TRANSLATION_FILE,[['DSS',DSS_TRANSLATION_FILE],['Translation',DSS_TRANSLATION_FILE]])

/** The located translation file, else Translation/ beside the DSS folder, else beside dss.sqlite. */
export function dssTranslationPath(dssPath:string,located?:string){
  if(located&&existsSync(located))return located
  return [path.join(path.dirname(dssPath),DSS_TRANSLATION_FILE),path.join(path.dirname(dssPath),'..','Translation',DSS_TRANSLATION_FILE)].find(existsSync)
}

const hasKorean=(file:string)=>memoForFile(file,'dss-translation-korean',()=>(openPooledReadonly(file).prepare('PRAGMA table_info(line_translations)').all() as {name:string}[]).some(column=>column.name==='translation_ko'))

function compatible(file:string){
  return memoForFile(file,'dss-translation-schema',()=>{
    try{
      const db=openPooledReadonly(file)
      const meta=new Map((db.prepare("SELECT key,value FROM metadata WHERE key IN ('resource_type','schema_version')").all() as {key:string;value:string}[]).map(row=>[row.key,row.value]))
      return meta.get('resource_type')==='DSS English line translations'&&meta.get('schema_version')==='1'
    }catch{return false}
  })
}

/** Attach each line's English under it. A row is used only when its document and line
 * coordinates still match the Reader line, so a rebuilt dss.sqlite with new line ids never mismatches. */
export function attachDssTranslations(file:string|undefined,title:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  if(!file||!units.length||!compatible(file))return units
  const ids=units.map(unit=>Number(unit.id)).filter(Number.isSafeInteger)
  if(!ids.length)return units
  const db=openPooledReadonly(file),korean=hasKorean(file),found=new Map<number,{document_designation:string;source_reference:string;translation_en:string;translation_ko:string|null}>()
  for(let start=0;start<ids.length;start+=900){
    const chunk=ids.slice(start,start+900)
    for(const row of db.prepare(`SELECT dss_line_id,document_designation,source_reference,translation_en,${korean?'translation_ko':'NULL AS translation_ko'} FROM line_translations WHERE dss_line_id IN (${chunk.map(()=>'?').join(',')})`).all(...chunk) as {dss_line_id:number;document_designation:string;source_reference:string;translation_en:string;translation_ko:string|null}[])found.set(row.dss_line_id,row)
  }
  if(!found.size)return units
  return units.map(unit=>{
    const row=found.get(Number(unit.id))
    if(!row||row.document_designation!==title||row.source_reference!==`${title} ${unit.groupLabel??''}:${unit.label}`)return unit
    // Korean (an AI draft translated from the English, nonbiblical documents only) before the English, as in the Mishnah.
    const ko=row.translation_ko?.trim()?[{id:-Number(unit.id),languageCode:'ko',languageLabel:DSS_KOREAN_TRANSLATION_LABEL,text:row.translation_ko}]:[]
    return {...unit,sourceTranslations:[...(unit.sourceTranslations??[]),...ko,{id:Number(unit.id),languageCode:'en',languageLabel:DSS_TRANSLATION_LABEL,text:row.translation_en}]}
  })
}
