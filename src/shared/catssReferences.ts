import {biblicalBookNameFromCode,resolveBiblicalBookCode} from './biblicalBooks'
import type {DocumentLocation} from './types'

/** CATSS Greek references use LXX numbering; Hebrew-column references use MT numbering. */
export function catssReferenceRuns(text:string,side:'greek'|'hebrew',currentBook?:string):Array<{text:string;location?:DocumentLocation}>{
  const prefix=/^(?:See|cf\.)\s+/i.exec(text);if(!prefix)return [{text}]
  const body=text.slice(prefix[0].length),runs:Array<{text:string;location?:DocumentLocation}>=[{text:prefix[0]}]
  const corpusId=side==='hebrew'?'bhs':'lxx';let book=currentBook?biblicalBookNameFromCode(currentBook)??currentBook:undefined,last=0
  const references=/(?:(?<book>(?:[1-4]\s+)?[A-Za-z][A-Za-z(). ]*?)\s+)?(?<chapter>\d+):(?<verse>\d+[a-z]?)(?:-\d*[a-z]?)?/g
  for(const match of body.matchAll(references)){
    if(match.index>last)runs.push({text:body.slice(last,match.index)})
    if(match.groups?.book)book=match.groups.book.trim()
    const code=book?resolveBiblicalBookCode(corpusId,book):undefined,chapter=Number(match.groups?.chapter),verse=match.groups?.verse
    const location=code&&chapter>0&&verse?{corpusId,book:code,chapter,verse,contextUnitId:`${code}:${chapter}:${verse}`,tokenId:'',tokenPosition:0} satisfies DocumentLocation:undefined
    runs.push({text:match[0],location});last=match.index+match[0].length
  }
  if(last<body.length)runs.push({text:body.slice(last)})
  return runs
}
