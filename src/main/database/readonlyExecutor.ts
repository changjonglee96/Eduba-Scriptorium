import { Worker } from 'node:worker_threads'
import { randomUUID } from 'node:crypto'
import type { QueryRequest, QueryResult } from '../../shared/types'
import { executeWorkerQuery,type QueryWorkerFailure, type QueryWorkerPayload, type QueryWorkerSuccess } from './queryWorkerCore'
import { assertReadonlySql } from './sqlGuard'
import {openPooledReadonly} from './readonlyPool'

const active = new Map<string, () => void>()
export const queryWorkerUrl = new URL('./queryWorker.js', import.meta.url)

/**
 * `inProcess` (main-process callers only, never from IPC input): runs a small, bounded internal Reader query synchronously
 * instead of spawning a worker thread (~15–20 ms per spawn). User SQL and heavy corpus queries keep the worker.
 */
export async function runReadonlyQuery(dbPath: string, request: QueryRequest, options: { inProcess?: boolean } = {}): Promise<QueryResult> {
  assertReadonlySql(request.sql)
  const queryId = request.queryId ?? randomUUID()
  if(active.has(queryId))throw new Error("Query ID is already active")
  const maxRows = Math.min(Math.max(request.maxRows ?? 500, 1), 5000)
  const timeoutMs = Math.min(Math.max(request.timeoutMs ?? 45_000, 500), 120_000)
  const params = request.params ?? []
  const payload: QueryWorkerPayload = { dbPath, sql: request.sql, params, maxRows, readerWindow:request.readerWindow }
  if(options.inProcess||process.env.VITEST==='true'||!import.meta.url.startsWith('file:')){
    const message=executeWorkerQuery(payload,openPooledReadonly)
    return {readerPage:message.readerPage,queryId,corpusId:request.corpusId,columns:message.columns,rows:message.rows,rowCount:message.rows.length,truncated:message.truncated,durationMs:message.durationMs,sql:request.sql,params}
  }
  const deadline=Date.now()+timeoutMs
  let cancelled=false
  const reserved=()=>{cancelled=true}
  const queued=reserveSlot(queryId,timeoutMs,reserved)
  if(queued)await queued
  try {
    if(cancelled)throw new Error('Query cancelled')
    return await new Promise<QueryResult>((resolve, reject) => {
      const worker = acquireWorker()
      let settled = false
      // Only this query's own listeners are removed: Worker keeps internal listeners (they start its message port).
      const onMessage = (message: QueryWorkerSuccess | QueryWorkerFailure) => {
        if (settled) return
        settled = true; clearTimeout(timer); detach(); releaseWorker(worker)
        if (!message.ok) reject(new Error(message.error))
        else resolve({ readerPage:message.readerPage, queryId, corpusId: request.corpusId, columns: message.columns, rows: message.rows, rowCount: message.rows.length, truncated: message.truncated, durationMs: message.durationMs, sql: request.sql, params })
      }
      const onError = (error: Error) => { if (settled) return; settled = true; clearTimeout(timer); discard(); reject(error) }
      const onExit = (code: number) => { if (settled) return; settled = true; clearTimeout(timer); detach(); reject(new Error(`SQLite query worker exited with code ${code}`)) }
      const detach = () => { active.delete(queryId); worker.off('message', onMessage); worker.off('error', onError); worker.off('exit', onExit) }
      const discard = () => { detach(); void worker.terminate() }
      const timer = setTimeout(() => {
        if (settled) return
        settled = true; discard(); reject(new Error(`Query timed out after ${Math.round(timeoutMs/1000)} seconds`))
      }, Math.max(0,deadline-Date.now()))
      active.set(queryId,()=>{if(settled)return;settled=true;clearTimeout(timer);discard();reject(new Error('Query cancelled'))})
      worker.on('message', onMessage); worker.on('error', onError); worker.on('exit', onExit)
      try { worker.postMessage(payload) }
      catch(error){onError(error instanceof Error?error:new Error(String(error)))}
    })
  }finally{
    if(active.get(queryId)===reserved)active.delete(queryId)
    running--
    const next=waiting.values().next().value
    if(next)next()
  }
}

// Bound simultaneous SQLite connections under multi-corpus searches. Queue time
// counts against the original deadline, and pending queries remain cancellable.
const waiting=new Map<string,()=>void>()
let running=0
function reserveSlot(id:string,ms:number,reserved:()=>void){
  const start=()=>{running++;active.set(id,reserved)}
  if(running<8){start();return}
  return new Promise<void>((resolve,reject)=>{
    const remove=()=>{clearTimeout(timer);waiting.delete(id);active.delete(id)}
    const timer=setTimeout(()=>{remove();reject(new Error('Query timed out waiting for a worker'))},ms)
    active.set(id,()=>{remove();reject(new Error('Query cancelled'))})
    waiting.set(id,()=>{remove();start();resolve()})
  })
}

// Warm query workers: spawning a worker (~15–20 ms) and reopening a multi-GB corpus on every query cost more than many
// queries themselves. Idle workers wait here with their connections open; a cancelled or timed-out query terminates its
// worker instead of returning it, so cancellation keeps working.
const MAX_IDLE_WORKERS = 4
const idle: Array<{ worker: Worker; drop: () => void }> = []
function acquireWorker(): Worker {
  const entry = idle.pop()
  if (entry) { entry.worker.off('exit', entry.drop); entry.worker.off('error', entry.drop); return entry.worker }
  return new Worker(queryWorkerUrl, { name: 'sqlite-query' })
}
function releaseWorker(worker: Worker) {
  if (idle.length >= MAX_IDLE_WORKERS) { void worker.terminate(); return }
  const entry = { worker, drop: () => { const index = idle.indexOf(entry); if (index >= 0) idle.splice(index, 1) } }
  worker.on('exit', entry.drop); worker.on('error', entry.drop)
  idle.push(entry)
}
/** Called when the app quits: idle workers would otherwise keep their corpus files open. */
export function closeQueryWorkers() { for(const cancel of [...active.values()])cancel(); for (const { worker } of idle.splice(0)) void worker.terminate() }

export function cancelQuery(queryId: string): boolean { const cancel = active.get(queryId); if (!cancel) return false; cancel(); return true }
