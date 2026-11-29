import {existsSync} from 'node:fs'
import {findResearchFile} from './researchFile'
import {memoForFile,openPooledReadonly} from './readonlyPool'
import type {DocumentReaderUnit} from '../../shared/types'

export const egyptianTranslationDatabasePath=(root:string|null|undefined)=>
  findResearchFile(root,'Egypt_translation.sqlite',[['Egyptian','Egypt_translation.sqlite'],['Translation','Egypt_translation.sqlite']])

/** Read only the displayed sentence keys; retain the original German rendering. */
export function attachEgyptianTranslations(file:string|undefined,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  if(!file||!existsSync(file))return units
  const compatible=memoForFile(file,'egyptian-translation-schema',()=>{
    try{return Boolean(openPooledReadonly(file).prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='sentence_translations'").get())}catch{return false}
  })
  if(!compatible)return units
  const lookup=openPooledReadonly(file).prepare('SELECT source_text,source_translation_original,translation_en,translation_ko FROM sentence_translations WHERE sentence_occurrence_id=?')
  return units.map(unit=>{
    const row=lookup.get(unit.id) as {source_text:string;source_translation_original:string;translation_en:string;translation_ko:string}|undefined
    if(!row||row.source_text!==unit.primaryText||row.source_translation_original!==unit.translation)return unit
    const translations=[{id:Number(unit.id),languageCode:'en',languageLabel:'',text:row.translation_en},{id:-Number(unit.id),languageCode:'ko',languageLabel:'',text:row.translation_ko}].filter(item=>Boolean(item.text?.trim()))
    return {...unit,sourceTranslations:[...(unit.sourceTranslations??[]).filter(item=>!translations.some(t=>t.languageCode===item.languageCode)),...translations]}
  })
}
