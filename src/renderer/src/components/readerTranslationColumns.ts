import type {DocumentReaderData,DocumentReaderUnit,UiLanguage} from '../../../shared/types'

export type ColumnTranslation={key:string;ownerUnitId:string;code:string;text:string;attribution?:string;license?:string;sourceUrl?:string}
export type TranslationColumnGroup={start:number;end:number;translations:ColumnTranslation[]}
export type TranslationColumnPlan={groups:TranslationColumnGroup[];primaryIds:Set<string>;sourceIds:Set<string>;standaloneIds:Set<string>}
/** Only explicit source blocks/documents move. Verse translations and parallel
 * drafts have no placement and therefore stay in their established layout. */
export function readerTranslationColumns(data:DocumentReaderData,language:UiLanguage):TranslationColumnPlan{
  const plan:TranslationColumnPlan={groups:[],primaryIds:new Set(),sourceIds:new Set(),standaloneIds:new Set()}
  if(!['oracc','cdli','extra_biblical','cairo_geniza','classical_greek'].includes(data.corpusId))return plan
  const indices=new Map(data.units.map((u,i)=>[String(u.id),i]))
  let lastSourceIndex=-1
  for(const [end,u] of data.units.entries()){
    if(!u.labelOnly&&(u.primaryText.trim()||u.secondaryText?.trim()))lastSourceIndex=end
    const placement=u.translationPlacement,start=placement?indices.get(String(placement.startUnitId)):undefined
    if(!placement||start===undefined||start>end)continue
    // A one-line source already has an exact verse match: keep it inline.
    if(placement.kind==='block'&&lastSourceIndex<=start)continue
    const id=String(u.id),translations:ColumnTranslation[]=[]
    if(u.translation){translations.push({key:id+':primary',ownerUnitId:id,code:'en',text:u.translation,attribution:u.translationAttribution,license:u.translationLicense,sourceUrl:u.translationSourceUrl});plan.primaryIds.add(id)}
    // A passage translation on the English block's last line belongs beside
    // that block. The owner is skipped in the later one-line pass.
    if(data.corpusId==='oracc'&&!u.labelOnly&&language==='ko'&&u.sourceTranslations?.some(t=>t.languageCode==='ko'&&t.parallelPassage)){
      for(const t of u.sourceTranslations){
        translations.push({key:id+':'+t.id,ownerUnitId:id,code:t.languageCode==='te.en'?'en':t.languageCode,text:t.text,attribution:t.attribution,license:t.license,sourceUrl:t.sourceUrl})
      }
      plan.sourceIds.add(id)
    }
    if(u.labelOnly&&u.sourceTranslations?.length){
      plan.sourceIds.add(id);plan.standaloneIds.add(id)
      for(const t of u.sourceTranslations){
        if(t.languageCode==='ko'&&language==='en')continue
        translations.push({key:id+':'+t.id,ownerUnitId:id,code:t.languageCode==='te.en'?'en':t.languageCode,text:t.text,attribution:t.attribution,license:t.license,sourceUrl:t.sourceUrl})
      }
    }
    if(translations.length)plan.groups.push({start,end,translations})
  }
  // A document with any right-column translation keeps every translation there: line-aligned
  // translations (one-line blocks, verse matches) become one-row groups instead of staying below the line.
  if(plan.groups.length){
    const owners=new Set(plan.groups.flatMap(group=>group.translations.map(t=>t.ownerUnitId)))
    for(const [index,u] of data.units.entries()){
      const id=String(u.id);if(owners.has(id)||u.labelOnly)continue
      const translations:ColumnTranslation[]=[]
      if(u.translation){translations.push({key:id+':primary',ownerUnitId:id,code:'en',text:u.translation,attribution:u.translationAttribution,license:u.translationLicense,sourceUrl:u.translationSourceUrl});plan.primaryIds.add(id)}
      for(const t of u.sourceTranslations??[]){
        if(t.languageCode==='ko'&&language==='en')continue
        translations.push({key:id+':'+t.id,ownerUnitId:id,code:t.languageCode==='te.en'?'en':t.languageCode,text:t.text,attribution:t.attribution,license:t.license,sourceUrl:t.sourceUrl});plan.sourceIds.add(id)
      }
      if(translations.length)plan.groups.push({start:index,end:index,translations})
    }
  }
  // Merge overlapping source ranges (e.g. two full-document editions), so
  // source text is never duplicated, reordered or split across two grids.
  plan.groups.sort((a,b)=>a.start-b.start||a.end-b.end)
  const merged:TranslationColumnGroup[]=[]
  for(const group of plan.groups){const last=merged.at(-1);if(last&&group.start<=last.end){last.end=Math.max(last.end,group.end);last.translations.push(...group.translations)}else merged.push({...group,translations:[...group.translations]})}
  if(data.corpusId==='cairo_geniza'){
    const order:Record<string,number>={he:0,en:1,ko:2}
    for(const group of merged)group.translations.sort((a,b)=>(order[a.code]??3)-(order[b.code]??3))
  }
  plan.groups=merged
  return plan
}
export type TranslationColumnRun={start:number;end:number;group?:TranslationColumnGroup}
export function translationColumnRuns(units:DocumentReaderUnit[],plan:TranslationColumnPlan):TranslationColumnRun[]{
  const runs:TranslationColumnRun[]=[];let index=0
  for(const group of plan.groups){if(group.start>index)runs.push({start:index,end:group.start-1});runs.push({start:group.start,end:group.end,group});index=group.end+1}
  if(index<units.length)runs.push({start:index,end:units.length-1})
  return runs
}
/** Popup translation languages for these corpora: Korean UI English then Korean, English UI English only (no popup toggle). */
export const BILINGUAL_POPUP_CORPORA:string[]=['egyptian','extra_biblical','cairo_geniza']
/** Units carrying a source block/document translation whose range covers `unitId` (block translations sit on the
 * block's last line, document translations on a trailing label unit). Parallel popups use these when the passage
 * line has no translation of its own, so a linked line inside a translated block or document still shows it. */
export function coveringTranslationUnits(data:DocumentReaderData,unitId:string|number):DocumentReaderUnit[]{
  const indices=new Map(data.units.map((u,i)=>[String(u.id),i])),target=indices.get(String(unitId))
  if(target===undefined)return []
  return data.units.filter((u,end)=>{
    const placement=u.translationPlacement,start=placement?indices.get(String(placement.startUnitId)):undefined
    return String(u.id)!==String(unitId)&&start!==undefined&&start<=target&&target<=end&&Boolean(u.translation||u.sourceTranslations?.length)
  })
}
