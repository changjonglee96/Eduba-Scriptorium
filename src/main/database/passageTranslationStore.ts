import type Database from 'better-sqlite3'
import {existsSync} from 'node:fs'
import type {ParallelEndpoint} from '../../shared/userParallels'
import {memoForFile,openPooledReadonly} from './readonlyPool'

// 1.0.13: passage translations of corpora with their own translation DB live in that sidecar's
// `parallel_passage_translations` (Cairo → pgp_translation, ORACC/CDLI → Oracc_translastion,
// Egyptian → Egypt_translation, IIP/Extra-biblical → IIP_Extra-biblical_translations). Parallels.sqlite keeps the rest.
export type PassageTranslationRow={language_code:'ko'|'en';text:string;source:string}
const sidecars=new Map<string,string>()
/** Sidecar file per endpoint corpus id; main sets this whenever the research root is (re)detected. */
export function setPassageTranslationSidecars(files:Record<string,string|undefined>){
  sidecars.clear();for(const [corpus,file] of Object.entries(files))if(file)sidecars.set(corpus,file)
}
// IIP and the ETCBC extra-biblical texts share one sidecar, stored under the 'extra_biblical' corpus id.
const storedCorpus=(corpusId:string)=>corpusId==='dss_extrabiblical'?'extra_biblical':corpusId
/** All sidecar passage translations of a corpus by unit id (the tables hold a few hundred rows). */
export function sidecarPassageTranslations(corpusId:string,file:string|undefined=sidecars.get(corpusId)):Map<string,PassageTranslationRow[]>{
  if(!file||!existsSync(file))return new Map()
  return memoForFile(file,`parallel-passage-translations:${corpusId}`,()=>{
    const byUnit=new Map<string,PassageTranslationRow[]>()
    try{
      const db=openPooledReadonly(file)
      if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='parallel_passage_translations'").get())return byUnit
      for(const row of db.prepare("SELECT unit_id,language_code,text,source FROM parallel_passage_translations WHERE corpus_id=? AND TRIM(text)<>'' ORDER BY unit_id,CASE language_code WHEN 'en' THEN 0 ELSE 1 END").all(storedCorpus(corpusId)) as Array<PassageTranslationRow&{unit_id:string}>){
        const list=byUnit.get(row.unit_id)??[];list.push({language_code:row.language_code,text:row.text,source:row.source});byUnit.set(row.unit_id,list)
      }
    }catch{/* An unreadable optional sidecar must not prevent reading the source. */}
    return byUnit
  })
}

// Hydration runs once per listed endpoint: keep the lookup statement per connection. Only a present table is
// cached, because ensurePassageTranslations may create it later on the same connection.
const lookups=new WeakMap<Database.Database,Database.Statement>()
function lookupFor(db:Database.Database){
  const cached=lookups.get(db);if(cached)return cached
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='passage_translations'").get())return undefined
  const statement=db.prepare('SELECT language_code,text,source FROM passage_translations WHERE corpus_id=? AND unit_id=?');lookups.set(db,statement);return statement
}
const hasStore=(db:Database.Database)=>Boolean(lookupFor(db))
const unitOf=(endpoint:ParallelEndpoint)=>String(endpoint.location.contextUnitId??endpoint.key)
function parseLegacy(raw:string):any{
  try{return JSON.parse(raw)}catch{return null}
}

/** No link FK: removing the last parallel must never remove a translation. */
export function ensurePassageTranslations(db:Database.Database){
  db.exec(`CREATE TABLE IF NOT EXISTS passage_translations(
    corpus_id TEXT NOT NULL,unit_id TEXT NOT NULL,language_code TEXT NOT NULL,
    text TEXT NOT NULL,source TEXT NOT NULL DEFAULT '',scope TEXT NOT NULL DEFAULT '',
    PRIMARY KEY(corpus_id,unit_id,language_code)) WITHOUT ROWID`)
  const migrated=db.prepare("SELECT value FROM metadata WHERE key='passage_translations_migrated_v1'").get()
  if(migrated)return
  db.transaction(()=>{
    for(const row of db.prepare('SELECT a_json,b_json FROM endpoint_links').all() as Array<{a_json:string;b_json:string}>){
      for(const raw of [row.a_json,row.b_json]){const endpoint=parseLegacy(raw);if(endpoint?.location)saveEndpointTranslations(db,endpoint)}
    }
    // A pending deletion left by the removed cloud sync can be the last surviving copy of a translation.
    const outbox=Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='parallel_sync_outbox'").get())
    if(outbox)for(const row of db.prepare('SELECT data_json FROM parallel_sync_outbox WHERE data_json IS NOT NULL').all() as Array<{data_json:string}>){
      const data=parseLegacy(row.data_json)
      if(data)for(const raw of [data.a_json,data.b_json])if(typeof raw==='string'){const endpoint=parseLegacy(raw);if(endpoint?.location)saveEndpointTranslations(db,endpoint)}
    }
    db.prepare("INSERT OR REPLACE INTO metadata(key,value) VALUES('passage_translations_migrated_v1','1')").run()
  })()
}

export function saveEndpointTranslations(db:Database.Database,endpoint:ParallelEndpoint){
  if(!endpoint.referenceTranslations)return
  const save=db.prepare('INSERT OR IGNORE INTO passage_translations(corpus_id,unit_id,language_code,text,source,scope) VALUES(?,?,?,?,?,?)')
  for(const code of ['ko','en'] as const){
    const value=endpoint.referenceTranslations[code]
    if(value?.trim())save.run(endpoint.corpusId,unitOf(endpoint),code,value,endpoint.referenceTranslationSource??'',(endpoint as ParallelEndpoint&{referenceTranslationScope?:string}).referenceTranslationScope??'')
  }
}

export function hydrateEndpointTranslations(db:Database.Database,endpoint:ParallelEndpoint):ParallelEndpoint{
  const lookup=lookupFor(db),unit=unitOf(endpoint)
  const stored=lookup?lookup.all(endpoint.corpusId,unit) as PassageTranslationRow[]:[]
  // Sidecar rows fill the languages the Parallels store does not hold.
  const rows=[...stored,...(sidecarPassageTranslations(endpoint.corpusId).get(unit)??[]).filter(row=>!stored.some(item=>item.language_code===row.language_code))]
  if(!rows.length)return endpoint
  return {...endpoint,referenceTranslations:{...endpoint.referenceTranslations,...Object.fromEntries(rows.map(row=>[row.language_code,row.text]))},referenceTranslationSource:rows.find(row=>row.source)?.source??endpoint.referenceTranslationSource}
}

export function storedTranslationsForCorpus(db:Database.Database,corpusId:string){
  return hasStore(db)?db.prepare('SELECT unit_id,language_code,text FROM passage_translations WHERE corpus_id=?').all(corpusId) as Array<{unit_id:string;language_code:string;text:string}>:[]
}
