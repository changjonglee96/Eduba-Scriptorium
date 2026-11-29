import Database from 'better-sqlite3'
import { statSync } from 'node:fs'
import { readReaderPage, type ReaderWindow, type ReaderPage } from './readerPage'

export interface QueryWorkerPayload { dbPath: string; sql: string; params: unknown[]; maxRows: number; readerWindow?:ReaderWindow }
export interface QueryWorkerSuccess { ok: true; rows: Record<string, unknown>[]; columns: string[]; truncated: boolean; durationMs: number; readerPage?:ReaderPage }
export interface QueryWorkerFailure { ok: false; error: string }

const openReadonly=(dbPath:string)=>{const db=new Database(dbPath,{readonly:true,fileMustExist:true,timeout:5000});db.pragma('query_only = ON');return db}

/** Runs one read-only statement. `connection` (a pooled worker's cache) supplies an already open database that stays open;
 * without it the database is opened for this query and closed afterwards. */
export function executeWorkerQuery(payload: QueryWorkerPayload, connection?:(dbPath:string)=>Database.Database): QueryWorkerSuccess {
  const db = connection ? connection(payload.dbPath) : openReadonly(payload.dbPath)
  try {
    const start = Date.now()
    const statement = db.prepare(payload.sql)
    if (!statement.reader) throw new Error('SQL query rejected: worker accepts row-returning statements only')
    if(payload.readerWindow){
      const result=readReaderPage(statement.iterate(...payload.params) as Iterable<Record<string,unknown>>,payload.maxRows,payload.readerWindow)
      return {ok:true,rows:result.rows,readerPage:result.page,truncated:result.truncated,columns:statement.columns().map(column=>column.name),durationMs:Date.now()-start}
    }
    const rawRows: Record<string, unknown>[] = []
    let truncated = false
    // Stop the SQLite cursor, not just the IPC payload, at the preview boundary.
    for (const row of statement.iterate(...payload.params)) {
      if (rawRows.length >= payload.maxRows) { truncated = true; break }
      rawRows.push(row as Record<string, unknown>)
    }
    return {
      ok: true,
      rows: rawRows,
      columns: statement.columns().map(column => column.name),
      truncated,
      durationMs: Date.now() - start
    }
  } finally { if(!connection)db.close() }
}

/** Per-worker connection cache: a corpus file stays open between queries while it is unchanged (inode, size, mtime). */
export function workerConnectionCache(limit=8){
  const open=new Map<string,{db:Database.Database;stamp:string}>()
  return (dbPath:string)=>{
    const s=statSync(dbPath),stamp=`${s.ino}:${s.size}:${s.mtimeMs}`,hit=open.get(dbPath)
    if(hit&&hit.stamp===stamp){open.delete(dbPath);open.set(dbPath,hit);return hit.db}
    if(hit){try{hit.db.close()}catch{/* already closed */}open.delete(dbPath)}
    const db=openReadonly(dbPath);open.set(dbPath,{db,stamp})
    while(open.size>limit){const [oldest,entry]=open.entries().next().value!;try{entry.db.close()}catch{/* ignore */}open.delete(oldest)}
    return db
  }
}
