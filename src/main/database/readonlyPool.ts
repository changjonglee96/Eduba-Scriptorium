import Database from 'better-sqlite3'
import { statSync } from 'node:fs'

// Pool of read-only connections reused across main-process calls (Library browse, Reader layers, lexicons). Opening a
// file per call re-reads its schema and starts with a cold page cache; a connection is reused only while the file is
// unchanged (inode, size, mtime). Callers never close a pooled connection.
const MAX_OPEN=16
const pool=new Map<string,{db:Database.Database;stamp:string}>()
const stampOf=(path:string)=>{const s=statSync(path);return `${s.ino}:${s.size}:${s.mtimeMs}`}

export function openPooledReadonly(path:string):Database.Database{
  const stamp=stampOf(path),cached=pool.get(path)
  if(cached&&cached.stamp===stamp&&cached.db.open){pool.delete(path);pool.set(path,cached);return cached.db}
  // A replaced file's old connection may still be in use by an async caller (awaiting a worker query): close it a little later.
  if(cached){const stale=cached.db;pool.delete(path);setTimeout(()=>{try{stale.close()}catch{/* already closed */}},60_000).unref?.()}
  const db=new Database(path,{readonly:true,fileMustExist:true})
  db.pragma('query_only = ON')
  pool.set(path,{db,stamp})
  // An evicted connection may still be held further up the current synchronous call: close it afterwards.
  while(pool.size>MAX_OPEN){const [oldest,entry]=pool.entries().next().value!;pool.delete(oldest);setImmediate(()=>{try{entry.db.close()}catch{/* ignore */}})}
  return db
}

const memo=new Map<string,{stamp:string;value:unknown}>()
/** Per-file memo for small derived lists (e.g. a corpus's book list) that otherwise need a table scan per call. */
export function clearFileMemo(){memo.clear()}
export function memoForFile<T>(path:string,key:string,compute:()=>T):T{
  const stamp=stampOf(path),id=path+'\0'+key,hit=memo.get(id)
  if(hit&&hit.stamp===stamp)return hit.value as T
  const value=compute();memo.set(id,{stamp,value});return value
}

export function closeReadonlyPool(){for(const {db} of pool.values()){try{db.close()}catch{/* ignore */}}pool.clear();memo.clear()}
