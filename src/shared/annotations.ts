import type { CorpusId,DocumentReaderData } from './types'

export type AnnotationTargetType='passage'|'token'|'range'
export type HighlightStyle='yellow'|'green'|'blue'|'pink'|'red-underline'
export const HIGHLIGHT_STYLES:HighlightStyle[]=['yellow','green','blue','pink','red-underline']
export interface RangeAnchor {unitId:string;offset:number;tokenId?:string}
export interface AnnotationRange {documentId:string|null;documentOccurrenceId:string|null;layer:'source'|'translation'|'correspondence';editionId:string|null;start:RangeAnchor;end:RangeAnchor;quote:string}
export interface AnnotationTarget {corpusId:CorpusId;targetType:AnnotationTargetType;targetKey:string;range?:AnnotationRange}
/** Human-readable context stored with an annotation (schema v3) so the "My notes & highlights" collection can list it without the corpus DB. */
export interface AnnotationContext {label:string;excerpt:string;location:import('./types').DocumentLocation}
export interface UserAnnotation extends AnnotationTarget {highlight:boolean;highlightStyle:HighlightStyle;note:string;createdAt:string;updatedAt:string;context?:AnnotationContext}

export function passageTarget(data:DocumentReaderData,unitId:string|number):AnnotationTarget{
  return {corpusId:data.corpusId,targetType:'passage',targetKey:JSON.stringify([data.location.documentId??null,data.location.documentOccurrenceId??null,String(unitId)])}
}
/** Bookmark/note on a whole document (a Bible book, a tablet, a tractate chapter…). Stored as a 'passage' record whose unit is
 *  DOCUMENT_UNIT, so the v3 annotation schema needs no migration. Bible readers are keyed by book, not chapter. */
export const DOCUMENT_UNIT='__document__'
export function documentTarget(data:DocumentReaderData):AnnotationTarget{
  const location=data.location,book=location.book??null
  return {corpusId:data.corpusId,targetType:'passage',targetKey:JSON.stringify([location.documentId??null,location.documentOccurrenceId??null,DOCUMENT_UNIT,book==null?null:String(book)])}
}
export const isDocumentTarget=(target:Pick<AnnotationTarget,'targetType'|'targetKey'>)=>{if(target.targetType!=='passage')return false;try{return (JSON.parse(target.targetKey) as unknown[])[2]===DOCUMENT_UNIT}catch{return false}}
export function tokenTarget(corpusId:CorpusId,tokenId:string|number):AnnotationTarget{
  return {corpusId,targetType:'token',targetKey:String(tokenId)}
}
export function rangeTarget(data:DocumentReaderData,range:Omit<AnnotationRange,'documentId'|'documentOccurrenceId'>):AnnotationTarget{
  const complete:AnnotationRange={...range,documentId:data.location.documentId==null?null:String(data.location.documentId),documentOccurrenceId:data.location.documentOccurrenceId==null?null:String(data.location.documentOccurrenceId)}
  return {corpusId:data.corpusId,targetType:'range',targetKey:JSON.stringify([complete.documentId,complete.documentOccurrenceId,complete.layer,complete.editionId,complete.start.unitId,complete.start.offset,complete.end.unitId,complete.end.offset]),range:complete}
}
export const annotationId=(target:AnnotationTarget)=>JSON.stringify([target.corpusId,target.targetType,target.targetKey])

// Passage flags now mean bookmarks, not colored highlights. Keep the v3 storage
// untouched so pre-preview records remain available and rollback needs no migration.
export const isPassageBookmark=(item:UserAnnotation|undefined)=>item?.targetType==='passage'&&item.highlight===true
export const isTextHighlight=(item:UserAnnotation)=>item.targetType!=='passage'&&item.highlight
