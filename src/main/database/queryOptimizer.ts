import {shortUgariticSignSearch} from './ugariticSearchKey'
import type { CorpusId, SearchCondition } from '../../shared/types'

export interface QueryRisk { code:string; message:string; suggestion:string }
export interface QueryAssessment { risks:QueryRisk[]; allowed:boolean }



export function assessSearch(corpusId:CorpusId,conditions:SearchCondition[],scopeIsNarrow=false):QueryAssessment{
  const risks:QueryRisk[]=[]
  for(const condition of conditions){
    if((condition.operator==='contains'||condition.operator==='endsWith')&&condition.field!=='meaning'&&corpusId==='oracc'&&!scopeIsNarrow){
      risks.push({code:'broad_oracc_substring',message:'Broad contains search on the full ORACC corpus.',suggestion:'Try Equals, Starts With, or narrow by Project, Language, or Period.'})
    }
    if(condition.operator==='contains'&&[...condition.value.trim()].length<3&&!(corpusId==='ugaritic'&&shortUgariticSignSearch(condition))){
      risks.push({code:'short_substring',message:'Very short substring search may scan a large corpus.',suggestion:'Use Equals or Starts With, or add a corpus-specific filter.'})
    }
  }
  return {risks,allowed:!risks.some(risk=>risk.code==='broad_oracc_substring'||risk.code==='short_substring')}
}
