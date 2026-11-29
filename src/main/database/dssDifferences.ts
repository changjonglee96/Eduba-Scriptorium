import {openPooledReadonly} from './readonlyPool'
/** Indexed additive comparison results; older DSS DBs remain readable without the optional table. */
export function dssDifferenceIds(file:string,ids:number[]):Set<number>{
  const db=openPooledReadonly(file)
  if(!ids.length||!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='bhs_word_differences'").get())return new Set()
  const rows=db.prepare('SELECT DISTINCT word_id FROM bhs_word_differences WHERE word_id IN (SELECT value FROM json_each(?))').all(JSON.stringify(ids)) as {word_id:number}[]
  return new Set(rows.map(row=>row.word_id))
}
