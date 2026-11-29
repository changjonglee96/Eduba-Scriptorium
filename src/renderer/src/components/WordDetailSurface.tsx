import type {ReactNode} from 'react'
import type {CorpusId} from '../../../shared/types'

function detailKind(corpus:CorpusId){
  if(['dss','sp','aleppo','targum'].includes(corpus))return 'manuscript'
  if(['lxx','nt','classical_greek'].includes(corpus))return 'greek'
  if(['oracc','cdli','ugaritic','hittite'].includes(corpus))return 'cuneiform'
  if(corpus==='egyptian')return 'egyptian'
  return 'semitic'
}

/** Shared popup shell; corpus-specific detail contents remain unchanged. */
export function WordDetailSurface({children,corpusId,className=''}:{children:ReactNode;corpusId:CorpusId;className?:string}){
  return <aside className={`reader-word-detail ${className}`} data-detail-kind={detailKind(corpusId)} data-corpus-id={corpusId}>{children}</aside>
}
