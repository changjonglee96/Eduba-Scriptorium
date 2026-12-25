import {memoForFile} from './readonlyPool'
import Database from 'better-sqlite3'
import type { CorpusId, DatabaseSchema, RelationInfo } from '../../shared/types'

const q = (name: string) => `'${name.replaceAll("'", "''")}'`

// Search builders only consult relation and column names. Keep full metadata
// for the schema browser, and invalidate on database replacement or refresh.
export function searchSchema(corpusId:CorpusId,dbPath:string):DatabaseSchema{
  return memoForFile(dbPath,'search-schema:'+corpusId,()=>inspectSchema(corpusId,dbPath,true))
}

export function inspectSchema(corpusId: CorpusId, dbPath: string, relationsOnly=false): DatabaseSchema {
  const db = new Database(dbPath, { readonly: true, fileMustExist: true, timeout: 5000 })
  db.pragma('query_only = ON')
  try {
    const masters = db.prepare("SELECT name,type,tbl_name FROM sqlite_master WHERE type IN ('table','view','index') AND name NOT LIKE 'sqlite_%' ORDER BY type,name").all() as Array<{ name: string; type: string; tbl_name: string }>
    const relations: RelationInfo[] = masters.filter(x => x.type === 'table' || x.type === 'view').map(item => ({
      name: item.name,
      type: item.type as 'table' | 'view',
      columns: (db.prepare(`PRAGMA table_info(${q(item.name)})`).all() as Array<Record<string, unknown>>).map(col => ({
        name: String(col.name), type: String(col.type ?? ''), notNull: Boolean(col.notnull), primaryKey: Boolean(col.pk), defaultValue: col.dflt_value
      }))
    }))
    if(relationsOnly)return {corpusId,tables:relations.filter(r=>r.type==='table'),views:relations.filter(r=>r.type==='view'),indexes:[],foreignKeys:[]}
    const indexes = masters.filter(x => x.type === 'index').map(index => ({
      name: index.name, table: index.tbl_name,
      unique: Boolean((db.prepare(`PRAGMA index_list(${q(index.tbl_name)})`).all() as Array<Record<string, unknown>>).find(x => x.name === index.name)?.unique),
      columns: (db.prepare(`PRAGMA index_info(${q(index.name)})`).all() as Array<Record<string, unknown>>).map(x => String(x.name))
    }))
    const foreignKeys = relations.filter(r => r.type === 'table').flatMap(relation =>
      (db.prepare(`PRAGMA foreign_key_list(${q(relation.name)})`).all() as Array<Record<string, unknown>>).map(fk => ({ table: relation.name, from: String(fk.from), toTable: String(fk.table), to: String(fk.to) })))
    return { corpusId, tables: relations.filter(r => r.type === 'table'), views: relations.filter(r => r.type === 'view'), indexes, foreignKeys }
  } finally { db.close() }
}
