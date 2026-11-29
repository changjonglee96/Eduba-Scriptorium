import type Database from 'better-sqlite3'
import {hasManuscriptTetragrammatonHolam,isEditorialTetragrammatonHolamOnly} from '../../shared/aleppoEditorial'
const registered=new WeakSet<Database.Database>()
/** Register once per pooled connection; only Aleppo's differences queries use this function. */
export function registerAleppoEditorialComparison(db:Database.Database){
  if(registered.has(db))return
  const attested=new Set<number>()
  for(const row of db.prepare("SELECT word_ids,apparatus_original FROM apparatus WHERE apparatus_original LIKE '%חולם%'").all() as {word_ids:string;apparatus_original:string}[])if(hasManuscriptTetragrammatonHolam(row.apparatus_original))for(const id of row.word_ids.split(','))attested.add(Number(id))
  db.function('eduba_aleppo_attested_holam',{deterministic:true},wordId=>Number(attested.has(Number(wordId))))
  db.function('eduba_aleppo_holam_only',{deterministic:true},(a,b,note)=>Number(isEditorialTetragrammatonHolamOnly(a==null?null:String(a),b==null?null:String(b),note==null?'':String(note))))
  registered.add(db)
}
