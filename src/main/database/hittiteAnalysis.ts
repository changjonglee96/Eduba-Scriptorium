import type { HittiteMorphologySource } from '../../shared/types'

export function hittiteAnalysisScope(source:HittiteMorphologySource,analysisAlias='a',wordExpression=`${analysisAlias}.word_id`){
  return source==='all_candidates'?'1=1':`(${analysisAlias}.is_selected=1 OR (
    NOT EXISTS(SELECT 1 FROM morphology_analyses hselected WHERE hselected.word_id=${wordExpression} AND hselected.is_selected=1)
    AND NOT EXISTS(SELECT 1 FROM morphology_analyses hother WHERE hother.word_id=${wordExpression} AND hother.id<>${analysisAlias}.id)
  ))`
}
