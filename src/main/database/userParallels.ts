// IPC names remain compatible; every active operation uses Parallels.sqlite.
import {existsSync} from 'node:fs'
import type {CorpusId} from '../../shared/types'
import type {HideParallelRequest,HiddenParallel,ParallelEndpoint} from '../../shared/userParallels'
import {parallelStorePath,createParallelLinks,deleteParallelById,parallelsForUnits,listParallelPage,openParallelWriter,legacyHiddenEndpoints,removeParallelPair} from './parallelStore'
export {LEGACY_USER_PARALLELS_FILE as USER_PARALLELS_FILE} from './parallelStore'
export const userParallelsPath=parallelStorePath
export const createUserParallels=createParallelLinks
export const deleteUserParallel=deleteParallelById
export function userParallelsForUnits(file:string|undefined,corpus:CorpusId,keys:string[],_formerBase?:string){return parallelsForUnits(file??_formerBase,corpus,keys)}
export function listUserParallels(file:string|undefined){return listParallelPage(file,{pageSize:200}).records}
/** Old hide IPC is accepted as a permanent delete, never as a restorable hidden row. */
export function hideParallel(file:string|undefined,request:HideParallelRequest){
  if(!file||!existsSync(file))return
  const db=openParallelWriter(file)
  try{db.transaction(()=>{const ends=legacyHiddenEndpoints(request,db);removeParallelPair(db,ends.source,ends.target)})()}finally{db.close()}
}
export function listHiddenParallels(_file:string|undefined):HiddenParallel[]{return []}
export function unhideParallel(_file:string|undefined,_id:number){throw new Error('Deleted parallels are not restorable')}
export type {ParallelEndpoint}
