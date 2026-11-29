import path from 'node:path'
import {existsSync} from 'node:fs'
import {findResearchFile} from './researchFile'
import {memoForFile,openPooledReadonly} from './readonlyPool'
import type {DocumentReaderUnit} from '../../shared/types'

export const oraccTranslationDatabasePath=(root:string|null|undefined)=>findResearchFile(root,'Oracc_translastion.Sqlite',[['Akkadian','Oracc_translastion.Sqlite'],['Translation','Oracc_translastion.Sqlite']])
/** Prefer an edition with its own translation when an ID search collapses
 * several editions. Query their line primary keys rather than scan the sidecar. */
export function oraccTranslatedTextIds(source:string,textIds:number[]):Set<number>{
  const file=oraccTranslationDatabasePath(path.dirname(path.dirname(source)))
  if(!file||!textIds.length)return new Set()
  const lines=openPooledReadonly(source).prepare('SELECT id FROM lines WHERE text_id IN (SELECT value FROM json_each(?))').all(JSON.stringify(textIds)) as Array<{id:number}>
  const rows=openPooledReadonly(file).prepare("SELECT DISTINCT text_id FROM line_translations WHERE line_id IN (SELECT value FROM json_each(?)) AND TRIM(COALESCE(translation_en,''))<>''").all(JSON.stringify(lines.map(l=>l.id))) as Array<{text_id:number}>
  return new Set(rows.map(r=>r.text_id))
}
export function oraccTranslations(source:string,ids:Array<string|number>,file=[path.join(path.dirname(source),'Oracc_translastion.Sqlite'),path.join(path.dirname(path.dirname(source)),'Translation','Oracc_translastion.Sqlite')].find(existsSync)){
  const result=new Map<number,{translation:string;translation_attribution?:string;translation_source_url?:string;translation_license?:string;startLabel?:string;endLabel?:string;rowspan?:number}>()
  if(!file||!ids.length)return result
  const db=openPooledReadonly(file)
  // Joining the compatibility view materializes every source block even for one
  // line. Follow the normalized primary keys directly; older sidecars keep the
  // original table path and attribution/translation semantics.
  const normalized=memoForFile(file,'oracc-normalized-credits',()=>Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='oracc_translation_blocks'").get()))
  const sources=normalized?'LEFT JOIN oracc_translation_blocks b ON b.line_id=t.line_id LEFT JOIN oracc_translation_documents s ON s.id=b.document_source_id':'LEFT JOIN oracc_translation_sources s ON s.line_id=t.line_id'
  const rows=db.prepare(`SELECT t.line_id,t.translation_en, s.source_attribution,s.source_url,s.project_license,${normalized?'b.source_start_label,b.source_end_label,b.source_rowspan':'NULL source_start_label,NULL source_end_label,NULL source_rowspan'} FROM line_translations t ${sources} WHERE t.line_id IN (SELECT value FROM json_each(?))`).all(JSON.stringify([...new Set(ids.map(Number))])) as Array<{line_id:number;translation_en:string;source_attribution:string;source_url:string;project_license:string;source_start_label:string|null;source_end_label:string|null;source_rowspan:number|null}>
  for(const r of rows)result.set(r.line_id,{translation:r.translation_en,translation_attribution:r.source_attribution||undefined,translation_source_url:r.source_url||undefined,translation_license:r.project_license||undefined,startLabel:r.source_start_label||undefined,endLabel:r.source_end_label||undefined,rowspan:r.source_rowspan??undefined})
  return result
}
export function attachOraccTranslations(source:string,units:DocumentReaderUnit[],file?:string){
  const rows=oraccTranslations(source,units.map(u=>u.id),file)
  const labels=new Map(units.map(u=>[u.label,u.id]))
  let previousTranslated=-1
  return units.map((u,index)=>{
    const row=rows.get(Number(u.id));if(!row)return u
    let start=row.startLabel?labels.get(row.startLabel):undefined
    // Some ORACC sources lack line labels (or label the start differently), so a multi-row block
    // would stay under its last line. Blocks tile the text: start after the previous translated
    // line, but never more rows back than the block spans (98.9% within one line where labels exist).
    if(start===undefined&&row.startLabel&&(row.rowspan??1)>1)start=units[Math.max(previousTranslated+1,index-((row.rowspan??1)-1),0)]?.id
    previousTranslated=index
    return {...u,translation:row.translation,translationAttribution:row.translation_attribution,translationSourceUrl:row.translation_source_url,translationLicense:row.translation_license,...(start!==undefined&&start!==u.id&&row.startLabel!==row.endLabel?{translationPlacement:{kind:'block' as const,startUnitId:start}}:{})}
  })
}
/** Popup passages read only the linked line, but ORACC block translations sit on a block's last line. Give a
 * line without its own translation the translation of the block that covers it (same tiling as the Reader). */
export function attachOraccCoveringTranslations(source:string,textId:number,units:DocumentReaderUnit[],file?:string){
  if(!units.some(u=>!u.translation))return units
  const lines=memoForFile(source,`oracc-text-lines:${textId}`,()=>openPooledReadonly(source).prepare('SELECT id,label FROM lines WHERE text_id=? ORDER BY line_order,id').all(textId) as Array<{id:number;label:string|null}>)
  const tiled=attachOraccTranslations(source,lines.map(l=>({id:l.id,label:l.label??'',primaryText:'',tokens:[]})),file)
  const index=new Map(tiled.map((u,i)=>[Number(u.id),i]))
  return units.map(u=>{
    const at=index.get(Number(u.id));if(u.translation||at===undefined)return u
    const owner=tiled.slice(at+1).find(item=>item.translation)
    const start=owner?.translationPlacement?index.get(Number(owner.translationPlacement.startUnitId)):undefined
    if(!owner||start===undefined||start>at)return u
    return {...u,translation:owner.translation,translationAttribution:owner.translationAttribution,translationSourceUrl:owner.translationSourceUrl,translationLicense:owner.translationLicense}
  })
}
