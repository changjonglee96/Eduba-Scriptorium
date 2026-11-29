import fs from 'node:fs'
import path from 'node:path'

export const CURRENT_USER_DATA_NAME = 'Ancient Corpus Library'
export const LEGACY_USER_DATA_NAME = 'Ancient Sources'

export interface UserDataMigrationResult {
  state: 'not_needed'|'migrated'|'destination_exists'|'source_missing'|'failed'
  source: string
  destination: string
  error?: string
}

/** Copy legacy Electron profile data atomically. The legacy directory is never removed. */
export function migrateLegacyUserData(source:string,destination:string):UserDataMigrationResult {
  if(path.resolve(source)===path.resolve(destination))return {state:'not_needed',source,destination}
  if(fs.existsSync(destination))return {state:'destination_exists',source,destination}
  if(!fs.existsSync(source))return {state:'source_missing',source,destination}
  const staging=`${destination}.migration-${process.pid}`
  try{
    fs.mkdirSync(path.dirname(destination),{recursive:true})
    fs.cpSync(source,staging,{recursive:true,force:false,errorOnExist:true,preserveTimestamps:true})
    fs.renameSync(staging,destination)
    return {state:'migrated',source,destination}
  }catch(error){return {state:'failed',source,destination,error:error instanceof Error?error.message:String(error)}}
}
