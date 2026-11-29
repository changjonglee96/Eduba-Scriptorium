import type { SourceEvidence, SourceReadRequest, SourceRootStatus } from '../../shared/types'

const SQLITE_ONLY_NOTE='Raw corpus sources are build-time inputs and are not accessed by the SQLite-only application runtime. This verification requires a development/source environment.'

export async function readSource(request:SourceReadRequest,_roots:SourceRootStatus[]):Promise<SourceEvidence>{
  return {id:request.id,corpusId:request.corpusId,kind:request.kind,state:'source_not_found',reference:request.reference,databaseValue:request.expected,note:SQLITE_ONLY_NOTE}
}

export async function validateRevealPath(_file:string,_allRoots:SourceRootStatus[]):Promise<never>{
  throw new Error(SQLITE_ONLY_NOTE)
}
