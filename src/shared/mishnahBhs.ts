import type {DocumentLocation} from './types'

export interface MishnahBhsReference {
  segmentId:number
  unitId:number|null
  tractate:string
  chapter:number
  mishnah:number
  displayOrder:number
  kind:'direct'|'indirect'|'topic'
  evidence:string
}
export interface MishnahBhsChapter {
  available:boolean
  byVerse:Record<string,MishnahBhsReference[]>
  error?:string
}
export interface MishnahBhsPassage {
  text:string
  tractate:string
  chapter:number
  mishnah:number
  korean?:string
  english?:string
  location:DocumentLocation
}
export interface BhsReferencesForMishnah {
  available:boolean
  bySegment:Record<string,Array<{book:string;chapter:number;verse:number;displayOrder:number;kind:'direct'|'indirect'|'topic';evidence:string}>>
  error?:string
}
