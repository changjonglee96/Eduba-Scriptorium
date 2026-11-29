import {existsSync} from 'node:fs'
import {findResearchFile} from './researchFile'
import {memoForFile,openPooledReadonly} from './readonlyPool'
import type {DocumentReaderUnit} from '../../shared/types'

export const CLASSICAL_GREEK_TRANSLATION_FILE='Classical_Greek_translation.Sqlite'
export const classicalGreekTranslationDatabasePath=(root:string|null|undefined)=>
  findResearchFile(root,CLASSICAL_GREEK_TRANSLATION_FILE,[['Greek',CLASSICAL_GREEK_TRANSLATION_FILE],['Translation',CLASSICAL_GREEK_TRANSLATION_FILE]])

/** `urn:cts:greekLit:tlg0018.tlg001.1st1K-grc1` → `tlg0018.tlg001`, the sidecar's stable work key. */
export const classicalGreekWorkKey=(urn:unknown)=>{
  const parts=String(urn??'').replace(/^urn:cts:[^:]+:/,'').split('.')
  return parts.length>=2&&parts[0]&&parts[1]?`${parts[0]}.${parts[1]}`:undefined
}

interface TranslationEdition{id:number;translator:string|null;license:string|null;license_url:string|null;source_url:string|null}
const compatible=(file:string)=>memoForFile(file,'classical-greek-translation-schema',()=>{
  try{return Boolean(openPooledReadonly(file).prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='passage_translations'").get())}catch{return false}
})
/** Several English translations can exist for one work; the Reader shows the one aligned to the most source citations. */
const preferredEdition=(file:string,workKey:string)=>memoForFile(file,`classical-greek-translation-edition:${workKey}`,()=>
  (openPooledReadonly(file).prepare('SELECT id,translator,license,license_url,source_url FROM translation_editions WHERE work_key=? ORDER BY exact_citation_units DESC,unit_count DESC,id LIMIT 1').get(workKey) as TranslationEdition|undefined)??null)

/** English source-XML translation per passage, matched by work key and exact CTS citation (Reader units are labelled by citation). */
export function attachClassicalGreekTranslations(file:string|undefined,editionUrn:unknown,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  const workKey=classicalGreekWorkKey(editionUrn)
  if(!file||!workKey||!existsSync(file)||!compatible(file))return units
  const edition=preferredEdition(file,workKey)
  if(!edition)return units
  const lookup=openPooledReadonly(file).prepare("SELECT translation_en,unit_type FROM passage_translations WHERE work_key=? AND work_citation=? AND translation_edition_id=? AND TRIM(translation_en)<>'' ORDER BY id")
  const credit={translationAttribution:edition.translator?`English translation: ${edition.translator}`:undefined,translationLicense:edition.license??undefined,translationSourceUrl:edition.source_url??edition.license_url??undefined}
  const found=units.map(unit=>{
    if(unit.translation||unit.labelOnly||!unit.label)return undefined
    const rows=lookup.all(workKey,String(unit.label),edition.id) as Array<{translation_en:string;unit_type:string}>
    const text=rows.map(row=>row.translation_en.trim()).join(' ')
    return text?{text,card:rows.some(row=>row.unit_type==='card')}:undefined
  })
  const result=units.map(unit=>({...unit}))
  found.forEach((hit,index)=>{
    if(!hit)return
    // A "card" translation (e.g. Murray's Iliad) covers the verse lines up to the next translated citation:
    // it sits on the block's last line with a block placement, so the Reader shows it in the right column.
    let end=index
    if(hit.card)while(end+1<units.length&&!found[end+1]&&!units[end+1].translation&&!units[end+1].labelOnly)end++
    result[end]={...result[end],translation:hit.text,...credit,...(end>index?{translationPlacement:{kind:'block' as const,startUnitId:units[index].id}}:{})}
  })
  return result
}
