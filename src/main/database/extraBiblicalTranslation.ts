import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {findResearchFile} from './researchFile'
import {memoForFile,openPooledReadonly} from './readonlyPool'
import {isDssSectarianDuplicate} from '../../shared/collectionPresentation'
import type {DocumentReaderUnit} from '../../shared/types'

export const extraBiblicalTranslationDatabasePath=(root:string|null|undefined)=>findResearchFile(root,'IIP_Extra-biblical_translations.sqlite',[['Inscriptions of Israel','IIP_Extra-biblical_translations.sqlite'],['Extra-biblical','IIP_Extra-biblical_translations.sqlite'],['Translation','IIP_Extra-biblical_translations.sqlite']])

type Translation={id:number;languageCode:string;languageLabel:string;text:string}
const hash=(value:string)=>createHash('sha256').update(value,'utf8').digest('hex')
function compatible(file:string,table:string):boolean{
  if(!existsSync(file))return false
  return memoForFile(file,`extra-translation-schema:${table}`,()=>{
    try{return Boolean(openPooledReadonly(file).prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(table))}catch{return false}
  })
}
const bilingual=(id:number,ko:string,en:string):Translation[]=>[
  {id:-id,languageCode:'ko',languageLabel:'한국어',text:ko},
  {id,languageCode:'en',languageLabel:'English',text:en}
].filter(row=>Boolean(row.text?.trim()))
/** A full inscription translation remains document-level, regardless of how many source lines are displayed. */
export function iipDocumentTranslations(sourceFile:string,file:string|undefined,id:string):Translation[]{
  if(!file||!compatible(file,'iip_inscription_translations'))return []
  try{
    const row=openPooledReadonly(file).prepare('SELECT source_blocks_json,translation_en,translation_ko,status FROM iip_inscription_translations WHERE iip_id=?').get(id) as {source_blocks_json:string;translation_en:string;translation_ko:string;status:string}|undefined
    if(!row)return []
    const sources=JSON.parse(row.source_blocks_json) as Array<{block_no:number;text:string;sha256:string}>
    if(!sources.length){
      const readable=openPooledReadonly(sourceFile).prepare("SELECT 1 FROM text_blocks WHERE iip_id=? AND block_type='edition' AND NULLIF(TRIM(text_content),'') IS NOT NULL LIMIT 1").get(id)
      // Explicit review exception: an English-based draft for an inscription
      // with no readable edition is still document-level, never a line match.
      return !readable&&row.status==='review_needed'?bilingual(1,row.translation_ko,row.translation_en):[]
    }
    const source=openPooledReadonly(sourceFile).prepare("SELECT text_content FROM text_blocks WHERE iip_id=? AND block_no=? AND block_type='edition'")
    for(const expected of sources){const actual=source.get(id,expected.block_no) as {text_content:string}|undefined;if(!actual||actual.text_content!==expected.text||hash(actual.text_content)!==expected.sha256)return []}
    return bilingual(1,row.translation_ko,row.translation_en)
  }catch{return []}
}
/** Keyed sidecar and source lookups for only the displayed lines. Source uses unvocalized surface, as the translation build does. */
export function attachExtraBiblicalTranslations(sourceFile:string,file:string|undefined,title:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  if(!file||isDssSectarianDuplicate(title)||!compatible(file,'etcbc_line_translations'))return units
  try{
    const db=openPooledReadonly(file),source=openPooledReadonly(sourceFile)
    const lookup=db.prepare('SELECT document,source_text_etcbc,source_sha256,translation_ko,translation_en FROM etcbc_line_translations WHERE line_id=?')
    const sourceLookup=source.prepare("SELECT group_concat(surface,' ') AS text FROM (SELECT surface FROM words WHERE line_id=? ORDER BY word_position)")
    return units.map(unit=>{
      const id=Number(unit.id);if(!Number.isSafeInteger(id))return unit
      const row=lookup.get(id) as {document:string;source_text_etcbc:string;source_sha256:string;translation_ko:string;translation_en:string}|undefined
      if(!row||row.document!==(title==='Pirqe'?'Pirqe Avot':title))return unit
      const actual=sourceLookup.get(id) as {text:string}|undefined
      if(actual?.text!==row.source_text_etcbc||hash(actual.text)!==row.source_sha256)return unit
      return {...unit,translation:undefined,sourceTranslations:bilingual(id,row.translation_ko,row.translation_en)}
    })
  }catch{return units}
}
