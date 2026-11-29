import {resetRelationCache} from './relationData'
import type {DocumentReaderData} from '../../../shared/types'
type ReaderUnit=DocumentReaderData['units'][number]
import {unitLinkKey,type ParallelEndpoint,type ParallelGroup} from '../../../shared/userParallels'

// App-wide state for the Parallels rail: target groups switched off in Settings, and a generation that every rail
// re-reads after a user link is created/deleted or a curated link is hidden/restored (all panes, all Readers).
let hiddenGroups=new Set<ParallelGroup>(),generation=0
const listeners=new Set<()=>void>()
const notify=()=>{generation++;listeners.forEach(listener=>listener())}
export const subscribeUserParallels=(listener:()=>void)=>{listeners.add(listener);return()=>{listeners.delete(listener)}}
export const userParallelsGeneration=()=>generation
export const parallelGroupHidden=(group:ParallelGroup|undefined)=>Boolean(group&&hiddenGroups.has(group))
export function setParallelHiddenGroups(groups:readonly ParallelGroup[]){const next=new Set(groups);if(next.size===hiddenGroups.size&&[...next].every(group=>hiddenGroups.has(group)))return;hiddenGroups=next;notify()}
export const userParallelsChanged=()=>{resetRelationCache();notify()}

const BIBLE=new Set(['bhs','aleppo','lxx','nt','sp','targum','syriac','dss'])
/** The label a Reader shows for a unit, prefixed with its document (e.g. "KTU 1.3 III:10", "Berakhot 2:3"). */
export function unitDisplayLabel(data:DocumentReaderData,unit:ReaderUnit){
  const location=data.location
  if((data.corpusId==='bhs'||data.corpusId==='nt')&&location.book&&location.chapter)return `${location.book} ${location.chapter}:${unit.label}`
  const line=data.corpusId==='classical_greek'?unit.label.replaceAll('.',':'):data.corpusId==='ugaritic'&&unit.groupLabel?`${unit.groupLabel}:${unit.label}`:BIBLE.has(data.corpusId)&&location.chapter&&!unit.label.includes(':')?`${location.chapter}:${unit.label}`:unit.label
  // Mishnah units are layout segments (3א): show them under their tractate chapter, e.g. "Berakhot 2:3א".
  if(data.corpusId==='mishnah')return `${(data.title??'').replace(/\s*·.*$/,'').replace(/\s+(Chapter\s+)?\d+$/i,'')} ${location.chapter??''}:${unit.label}`.trim()
  return `${data.title??''} ${line}`.trim()
}
/** Everything needed to show and reopen one Reader unit from the other end of a link. */
export function unitEndpoint(data:DocumentReaderData,unit:ReaderUnit):ParallelEndpoint{
  const first=unit.tokens?.[0],bible=data.corpusId==='bhs'||data.corpusId==='nt'
  const {selectToken,readerOffset,...documentLocation}=data.location
  const location={...documentLocation,contextUnitId:String(unit.id),...(first?{tokenId:first.id,tokenPosition:first.position}:{}),...(bible?{verse:Number(unit.label)}:{})}
  return {corpusId:data.corpusId,key:unitLinkKey(data.location,unit.id),label:unitDisplayLabel(data,unit),location,excerpt:(unit.primaryText??'').replace(/\s+/g,' ').trim().slice(0,600)}
}
