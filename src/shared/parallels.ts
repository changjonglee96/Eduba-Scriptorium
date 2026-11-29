import type {DocumentLocation, ParallelTranslations} from './types'
import {bibleBookCitationAbbreviation,biblicalBookDisplayName} from './biblicalBooks'

export interface ParallelReference {book:string;chapter:number;verse:number;displayOrder:number;corpusId?:'bhs'|'nt'}
export interface ParallelChapter {available:boolean;byVerse:Record<string,ParallelReference[]>;error?:string}
export interface ParallelPassage {text:string;lxxText?:string;translations:ParallelTranslations;location:DocumentLocation;translationWarning?:string}
export const parallelLabel=(ref:Pick<ParallelReference,'book'|'chapter'|'verse'|'corpusId'>,language:'en'|'ko')=>`${bibleBookCitationAbbreviation(biblicalBookDisplayName(ref.corpusId??'bhs',ref.book),language)} ${ref.chapter}:${ref.verse}`

// Fill the verse's available height and the full measured rail width. The overflow
// control is separate from the reference capacity, so all capacity slots remain usable.
export function parallelRailLayout(height:number,width:number,count:number,itemWidth=104){
  const rows=Math.max(1,Math.floor((height-8)/24)),columns=Math.max(1,Math.floor(width/Math.max(1,itemWidth)))
  if(width<48)return {rows,columns:1,shown:0,remaining:count}
  const capacity=rows*columns,shown=Math.min(count,capacity)
  return {rows,columns,shown,remaining:count-shown}
}
