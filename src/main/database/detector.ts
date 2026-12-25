import { promises as fs } from 'node:fs'
import path from 'node:path'
import Database from 'better-sqlite3'
import { CORPUS_REGISTRY } from '../../shared/corpusRegistry'
import type { CorpusId, CorpusStatus } from '../../shared/types'
import { BHS_RUNTIME_CONTRACT, BHS_RUNTIME_CONTRACT_KEY } from './bhsRuntimeContract'
import { LXX_CATSS_RUNTIME_CONTRACT, LXX_CATSS_SCHEMA_VERSION } from './lxxCatss'

const SKIP = new Set(['node_modules', '.git', 'Library', '.Trash'])

async function discover(root: string): Promise<Map<string, string>> {
  const wanted = new Set(CORPUS_REGISTRY.flatMap(c => [c.filename, ...(c.filenameAliases ?? [])]).map(name => name.toLowerCase()))
  const found = new Map<string, string>()
  // Current external layout wins over older copies found elsewhere below the root.
  for(const [filename,relative] of [
    ['bhs_2021.sqlite','BHS/bhs_2021.sqlite'],['BHS.sqlite','BHS/BHS.sqlite'],
    ['aleppo.sqlite','Aleppo/aleppo.sqlite'],['bdb.sqlite','BDB/bdb.sqlite'],
    ['dss.sqlite','DSS/dss.sqlite'],['etcbc_extrabiblical.sqlite','Inscriptions of Israel/etcbc_extrabiblical.sqlite'],['etcbc_extrabiblical.sqlite','Extra-biblical/etcbc_extrabiblical.sqlite'],['samaritan_pentateuch.sqlite','SP/samaritan_pentateuch.sqlite'],
    ['targum.sqlite','Targum/targum.sqlite'],['mishnah.sqlite','Mishnah/mishnah.sqlite'],
    ['syriac.sqlite','Syriac/syriac.sqlite'],['ugaritic.sqlite','Ugarit/ugaritic.sqlite'],
    ['oracc.sqlite','Akkadian/oracc.sqlite'],['hittite.sqlite','Hittite/hittite.sqlite'],
    ['egyptian.sqlite','Egyptian/egyptian.sqlite'],['greek_lexicon.sqlite','LSJ/greek_lexicon.sqlite'],
    ['lxx_catss.sqlite','LXX/lxx_catss.sqlite'],['macula_nt.sqlite','NT/macula_nt.sqlite'],
    ['classical_greek.sqlite','Greek/classical_greek.sqlite'],
    ['pgp.sqlite','Cairo Geniza/pgp.sqlite'],['iip.sqlite','Inscriptions of Israel/iip.sqlite'],['iip.sqlite','Extra-biblical/iip.sqlite'],
  ] as const){
    const full=path.join(root,relative)
    try{if((await fs.stat(full)).isFile()){
      const definition=CORPUS_REGISTRY.find(def=>[def.filename,...(def.filenameAliases??[])].some(name=>name.toLowerCase()===filename.toLowerCase()))
      // Keep the first, explicitly preferred path for each corpus alias. On
      // case-insensitive macOS volumes, BHS.sqlite and bhs.sqlite can resolve
      // to the same file; a later legacy lookup must not replace the current
      // BHS/bhs_2021.sqlite database with an empty or stale alias.
      for(const name of definition?[definition.filename,...(definition.filenameAliases??[])]:[filename]){
        const key=name.toLowerCase()
        if(!found.has(key))found.set(key,full)
      }
    }}catch{/* recursive filename discovery remains available */}
  }
  const queue = [root]
  while (queue.length) {
    const current = queue.shift()!
    let entries
    try { entries = await fs.readdir(current, { withFileTypes: true }) } catch { continue }
    for (const entry of entries) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory() && !SKIP.has(entry.name)) queue.push(full)
      else if (entry.isFile() && wanted.has(entry.name.toLowerCase()) && !found.has(entry.name.toLowerCase())) found.set(entry.name.toLowerCase(), full)
    }
    const allCorporaFound = CORPUS_REGISTRY.every(def => [def.filename, ...(def.filenameAliases ?? [])].some(name => found.has(name.toLowerCase())))
    if (allCorporaFound) break
  }
  return found
}

export async function detectCorpora(root: string | null): Promise<CorpusStatus[]> {
  if (!root) return CORPUS_REGISTRY.map(c => ({ id: c.id, label: c.label, expectedFilename: c.filename, state: 'missing', sourceRoots: c.sourceRoots.map(relativePath => ({ relativePath, path: relativePath, available: false })) }))
  const found = await discover(root)
  const oraccPath=found.get('oracc.sqlite')
  let mergedCdli=false
  if(oraccPath){
    let merged:Database.Database|undefined
    try{
      merged=new Database(oraccPath,{readonly:true,fileMustExist:true,timeout:3000});merged.pragma('query_only = ON')
      const names=new Set((merged.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','view')").all() as Array<{name:string}>).map(row=>row.name))
      mergedCdli=['integration_metadata','catalogue','atf_occurrences','transliteration_lines','search_units','cdli_translations'].every(name=>names.has(name))
    }catch{mergedCdli=false}finally{merged?.close()}
  }
  return Promise.all(CORPUS_REGISTRY.map(async def => {
    const sourceRoots = def.sourceRoots.map(relativePath => ({ relativePath, path: path.join(root, relativePath), available: false, error: 'Build-time source; not used by SQLite-only runtime' }))
    // A merged ORACC database serves both logical corpora. Keep the CDLI ID
    // distinct for saved locations/search/annotations, while routing both IDs
    // to the same physical SQLite file.
    const dbPath = def.id==='cdli'&&mergedCdli?oraccPath:[def.filename, ...(def.filenameAliases ?? [])].map(name => found.get(name.toLowerCase())).find(Boolean)
    if (!dbPath) return { id: def.id, label: def.label, expectedFilename: def.filename, state: 'missing' as const, sourceRoots }
    let db: Database.Database | undefined
    try {
      db = new Database(dbPath, { readonly: true, fileMustExist: true, timeout: 3000 })
      db.pragma('query_only = ON')
      const rows = db.prepare("SELECT type, COUNT(*) AS count FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' GROUP BY type").all() as Array<{ type: string; count: number }>
      const tables = rows.find(r => r.type === 'table')?.count ?? 0
      const views = rows.find(r => r.type === 'view')?.count ?? 0
      let compatibilityError:string|undefined
      if(def.id==='cairo_geniza'||def.id==='extra_biblical'){
        const names=new Set((db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{name:string}>).map(row=>row.name))
        const required=def.id==='cairo_geniza'?['documents','texts','annotations','footnotes','sources']:['inscriptions','text_blocks','text_search']
        if(required.some(name=>!names.has(name)))compatibilityError='Incompatible document collection SQLite schema.'
      }
      if(def.id==='lsj'){
        const names=new Set((db.prepare("SELECT name FROM sqlite_master").all() as Array<{name:string}>).map(row=>row.name))
        if(db.pragma('user_version',{simple:true})!==1||['lexical_entries','headword_keys','external_ids','reader_sections'].some(name=>!names.has(name)))compatibilityError='Incompatible Greek lexicon SQLite schema.'
      }
      if(def.id==='aleppo'){
        const names=new Set((db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','view')").all() as Array<{name:string}>).map(row=>row.name))
        const missing=['metadata','documents','chapters','verses','words','apparatus'].filter(name=>!names.has(name))
        const resource=missing.length?undefined:(db.prepare("SELECT value FROM metadata WHERE key='resource_id'").get() as {value?:string}|undefined)?.value
        if(missing.length)compatibilityError=`Incompatible Aleppo SQLite database: missing required tables (${missing.join(', ')}).`
        else if(resource!=='aleppo_mam')compatibilityError='Incompatible Aleppo SQLite database: not built by build-aleppo-sqlite.py.'
      }
      if(def.id==='bhs'){
        const columns=db.prepare("PRAGMA table_info('words')").all() as Array<{name:string}>
        if(!columns.some(column=>column.name==='trailer'))compatibilityError='Incompatible BHS SQLite database: words.trailer is missing. Install a SQLite-only BHS database rebuilt with schema version 2 or later.'
        const contract=db.prepare(`SELECT value FROM metadata WHERE key='${BHS_RUNTIME_CONTRACT_KEY}'`).get() as {value?:string}|undefined
        if(!compatibilityError&&contract?.value!==BHS_RUNTIME_CONTRACT)compatibilityError='Incompatible BHS SQLite database: the SQLite-only runtime contract is missing. Rebuild or replace this BHS database.'
      }
      if(def.id==='lxx'){
        const required=['words','books','chapters','verses','catss_build_metadata','catss_verse_blocks','catss_greek_units','catss_hebrew_units','alignment_groups','alignment_members','canonical_lxx_token_mappings','bhs_token_mappings']
        const present=new Set((db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as Array<{name:string}>).map(row=>row.name))
        const missing=required.filter(name=>!present.has(name))
        if(missing.length)compatibilityError=`Incompatible LXX SQLite database: the CATSS-integrated schema is missing required tables (${missing.join(', ')}).`
        const metadata=compatibilityError?undefined:db.prepare("SELECT key,value FROM catss_build_metadata WHERE key IN ('schema_version','runtime_contract')").all() as Array<{key:string;value:string}>
        const values=new Map((metadata??[]).map(row=>[row.key,row.value]))
        if(!compatibilityError&&values.get('schema_version')!==LXX_CATSS_SCHEMA_VERSION)compatibilityError=`Incompatible LXX SQLite database: CATSS schema version ${values.get('schema_version')??'missing'} is not supported.`
        if(!compatibilityError&&values.get('runtime_contract')!==LXX_CATSS_RUNTIME_CONTRACT)compatibilityError='Incompatible LXX SQLite database: the SQLite-only CATSS runtime contract is missing.'
        const wordCount=compatibilityError?0:Number((db.prepare('SELECT COUNT(*) AS count FROM words').get() as {count?:number}|undefined)?.count??0)
        if(!compatibilityError&&wordCount!==623693)compatibilityError=`Incompatible LXX SQLite database: canonical words count ${wordCount} does not match the expected 623693.`
      }
      if(def.id==='bdb'){
        const required=['bdb_entries','bdb_lexical_entries','bdb_supplementary_entries','bdb_scripture_references','bdb_cross_references','bdb_external_ids','bdb_source_fragments','bhs_bdb_mappings','bhs_word_lexemes','bhs_lexeme_bdb_mappings','bhs_word_bdb_overrides','build_metadata','bdb_search_fts','bdb_lexical_search_fts']
        const present=new Set((db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','view')").all() as Array<{name:string}>).map(row=>row.name)),missing=required.filter(name=>!present.has(name))
        if(missing.length)compatibilityError=`Incompatible BDB SQLite database: missing required tables (${missing.join(', ')}).`
        const metadata=compatibilityError?[]:db.prepare("SELECT key,value FROM build_metadata WHERE key IN ('runtime_contract','schema_version')").all() as Array<{key:string;value:string}>,values=new Map(metadata.map(row=>[row.key,row.value]))
        if(!compatibilityError&&(values.get('runtime_contract')!=='sqlite-only-bdb-v2'||values.get('schema_version')!=='2'))compatibilityError='Incompatible BDB SQLite database: unsupported SQLite-only runtime contract or schema version.'
      }
      if(compatibilityError)throw new Error(compatibilityError)
      if (!tables && !views) throw new Error('No tables or views')
      return { id: def.id, label: def.label, expectedFilename: def.filename, state: 'available' as const, path: dbPath, tables, views, sourceRoots }
    } catch (error) {
      return { id: def.id, label: def.label, expectedFilename: def.filename, state: 'invalid' as const, path: dbPath, error: error instanceof Error ? error.message : 'Invalid SQLite database', sourceRoots }
    } finally { db?.close() }
  }))
}

export class CorpusPathRegistry {
  private paths = new Map<CorpusId, string>()
  update(statuses: CorpusStatus[]) { this.paths = new Map(statuses.filter(s => s.state === 'available' && s.path).map(s => [s.id, s.path!])) }
  get(id: CorpusId): string { const value = this.paths.get(id); if (!value) throw new Error('Database unavailable'); return value }
}
