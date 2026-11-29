import type {CorpusId} from './types'

/** Strip verse punctuation from Targum lexical display, without changing source tokens. */
export function wordDetailForm(corpusId:CorpusId,value:string):string
export function wordDetailForm(corpusId:CorpusId,value:unknown):unknown
export function wordDetailForm(corpusId:CorpusId,value:unknown):unknown{
  return corpusId==='targum'&&typeof value==='string'?value.replace(/[:\u05c3]+\s*$/u,''):value
}
