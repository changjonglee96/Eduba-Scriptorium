import type {CorpusContext,DocumentReaderData,DocumentReaderUnit,UiLanguage} from './types'
export interface ContextTranslation {language:string;text:string;scope?:'line'|'block'|'document';attribution?:string;license?:string;sourceUrl?:string;credits?:Array<{attribution?:string;license?:string;sourceUrl?:string}>}
function translations(unit:DocumentReaderUnit,corpus:DocumentReaderData['corpusId']):ContextTranslation[]{
 const rows:ContextTranslation[]=[]
 if(unit.parallelTranslations?.KRV?.trim())rows.push({language:'ko',text:unit.parallelTranslations.KRV})
 if(unit.parallelTranslations?.WEB?.trim())rows.push({language:'en',text:unit.parallelTranslations.WEB})
 for(const item of unit.sourceTranslations??[])if(item.text.trim())rows.push({language:item.languageCode.toLowerCase(),text:item.text,attribution:item.attribution,license:item.license,sourceUrl:item.sourceUrl})
 if(unit.translation?.trim())rows.push({language:corpus==='egyptian'?'und':'en',text:unit.translation,attribution:unit.translationAttribution,license:unit.translationLicense,sourceUrl:unit.translationSourceUrl})
 return rows.map(row=>({...row,scope:unit.translationPlacement?.kind??'line'}))
}
/** Use the Reader's real alignment; never borrow a neighbouring verse's translation. */
export function readerContextTranslations(data:DocumentReaderData,context:Pick<CorpusContext,'contextUnitId'>):ContextTranslation[]{
 const index=data.units.findIndex(unit=>String(unit.id)===String(context.contextUnitId))
 if(index<0)return []
 const own=translations(data.units[index],data.corpusId)
 // English/Korean sidecars replace the Egyptian German fallback for this view.
 const preferred=(items:ContextTranslation[])=>items.some(item=>item.language==='en'||item.language==='ko')?items.filter(item=>item.language==='en'||item.language==='ko'):items
 if(own.length)return preferred(own)
 const covering=data.units.filter((unit,end)=>{
  const placement=unit.translationPlacement
  if(!placement)return false
  if(placement.kind==='document')return true
  const start=data.units.findIndex(item=>String(item.id)===String(placement.startUnitId))
  return start>=0&&start<=index&&index<=end
 })
 const blocks=covering.filter(unit=>unit.translationPlacement?.kind==='block')
 return preferred((blocks.length?blocks:covering).flatMap(unit=>translations(unit,data.corpusId)))
}
/** Join several aligned source segments of one language, then show one language only. */
export function selectContextTranslation(items:ContextTranslation[],language:UiLanguage):ContextTranslation|undefined{
 const nonempty=items.filter(item=>Boolean(item.text.trim()))
 const selected=nonempty.find(item=>item.language===language)??nonempty.find(item=>item.language==='en')??nonempty.find(item=>item.language==='ko')??nonempty[0]
 if(!selected)return undefined
 const matching=[...new Map(nonempty.filter(item=>item.language===selected.language).map(item=>[item.text.trim(),item])).values()]
 return {...selected,text:matching.map(item=>item.text.trim()).join('\n'),credits:matching.map(({attribution,license,sourceUrl})=>({attribution,license,sourceUrl})).filter(item=>item.attribution||item.license||item.sourceUrl)}
}
