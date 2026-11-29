import { parentPort } from 'node:worker_threads'
import { executeWorkerQuery, workerConnectionCache, type QueryWorkerFailure, type QueryWorkerPayload } from './queryWorkerCore'

if (!parentPort) throw new Error('queryWorker must run inside a worker thread')
const port = parentPort

// A pooled worker: it answers one query at a time and keeps its corpus connections open between queries.
// Cancelling or timing out a query terminates the worker itself (SQLite cannot be interrupted from another thread).
const connection = workerConnectionCache()
port.on('message', (payload: QueryWorkerPayload) => {
  try { port.postMessage(executeWorkerQuery(payload, connection)) }
  catch (error) { const response: QueryWorkerFailure = { ok: false, error: error instanceof Error ? error.message : String(error) }; port.postMessage(response) }
})
