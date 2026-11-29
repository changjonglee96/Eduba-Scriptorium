import { existsSync } from 'node:fs'
import { memoForFile,openPooledReadonly } from './readonlyPool'

export type SupplementaryTranslations = Map<string,{ko?:string;en?:string}>
/** Independently translated witness passages; never label these as KRV/WEB. */
export function supplementaryTranslationsFor(file:string|undefined):SupplementaryTranslations {
  if(!file||!existsSync(file))return new Map()
  return memoForFile(file,'supplementary-witness-translations',()=>{
    const result:SupplementaryTranslations=new Map(),db=openPooledReadonly(file)
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='supplementary_translations'").get())return result
    const rows=db.prepare('SELECT work_key,segment_key,language_code,text FROM supplementary_translations ORDER BY work_key,segment_order,language_code').all() as Array<{work_key:string;segment_key:string;language_code:'ko'|'en';text:string}>
    for(const row of rows){if(row.language_code!=='ko'&&row.language_code!=='en')continue;const key=`${row.work_key}:${row.segment_key}`,value=result.get(key)??{};value[row.language_code]=row.text;result.set(key,value)}
    return result
  })
}
