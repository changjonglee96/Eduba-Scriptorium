import {openPooledReadonly} from './readonlyPool'
import {findResearchFile} from './researchFile'
import type {DelitzschVerse,DocumentReaderData} from '../../shared/types'

// Revised Franz Delitzsch Hebrew NT (external researchRoot resource, verse-level text, license unverified — never bundled).
// Built by scripts/build-delitzsch-sqlite.py. `verse_mapping` (source ref → Macula ref) is the authority for alignment.
export const DELITZSCH_RELATIVE_PATHS=[['NT','delitzsch_nt.sqlite'],['Translation','delitzsch_nt.sqlite'],['Translation','Hebrew NT','delitzsch_nt.sqlite'],['Hebrew NT','delitzsch_nt.sqlite'],['delitzsch_nt.sqlite']]
/** Found anywhere under the researchRoot (e.g. `Translation/Hebrew NT/`). */
export const delitzschDatabasePath=(root:string|null|undefined)=>findResearchFile(root,'delitzsch_nt.sqlite',DELITZSCH_RELATIVE_PATHS)

const RESOURCE_ID='delitzsch_nt'
const chapterCache=new Map<string,Record<string,DelitzschVerse>>()
const LIMIT=64

/**
 * Hebrew text for every Macula verse of one NT chapter, keyed by verse number.
 * - Each source verse is shown once: at its "anchor" canonical verse, which is the mapped Macula ref with the same book/chapter/verse
 *   as the source ref if there is one, otherwise the first mapping row. Other canonical refs of that source get `includedIn`.
 * - Several source verses anchored on one Macula verse (Acts 19:40 + 19:41 → Ac 19:40) are joined in source order.
 * - source_only rows (no Greek verse) and empty source slots are not rendered.
 */
export function loadDelitzschChapter(file:string|undefined,book:string,chapter:number):Record<string,DelitzschVerse>|undefined{
  if(!file||!book||!Number.isSafeInteger(chapter)||chapter<1)return undefined
  const key=`${file}\u0000${book}\u0000${chapter}`,cached=chapterCache.get(key)
  if(cached)return cached
  const db=openPooledReadonly(file)
  if(String(db.prepare("SELECT value FROM metadata WHERE key='resource_id'").pluck().get())!==RESOURCE_ID)throw new Error('Unsupported Delitzsch SQLite')
  const canonicalBook=db.prepare('SELECT source_book_id FROM books WHERE canonical_book_id=?').pluck().get(book)
  if(canonicalBook===undefined)return {}
  const sources=db.prepare(`SELECT DISTINCT m.source_ref FROM verse_mapping m WHERE m.canonical_ref LIKE ? ESCAPE '\\' AND m.mapping_type IN ('exact','combined','numbering_shift')`).pluck().all(`${book.replace(/[\\%_]/g,'\\$&')} ${chapter}:%`) as string[]
  if(!sources.length)return {}
  const placeholders=sources.map(()=>'?').join(',')
  const rows=db.prepare(`SELECT m.id,m.source_ref,m.canonical_ref,v.id verse_id,v.text,v.canonical_book_id,v.chapter,v.verse FROM verse_mapping m JOIN verses v ON v.source_ref=m.source_ref
    WHERE m.source_ref IN (${placeholders}) AND m.mapping_type IN ('exact','combined','numbering_shift') AND v.is_empty_slot=0 ORDER BY v.id,m.id`).all(...sources) as {id:number;source_ref:string;canonical_ref:string;verse_id:number;text:string;canonical_book_id:string;chapter:number;verse:number}[]
  const bySource=new Map<string,typeof rows>()
  for(const row of rows)bySource.set(row.source_ref,[...(bySource.get(row.source_ref)??[]),row])
  const result:Record<string,DelitzschVerse>={},prefix=`${book} ${chapter}:`
  for(const [sourceRef,mapped] of bySource){
    const own=`${mapped[0].canonical_book_id} ${mapped[0].chapter}:${mapped[0].verse}`
    const anchor=mapped.find(row=>row.canonical_ref===own)??mapped[0]
    for(const row of mapped){
      if(!row.canonical_ref.startsWith(prefix))continue
      const verse=row.canonical_ref.slice(prefix.length),entry=result[verse]??={sourceRefs:[]}
      if(row===anchor){entry.text=entry.text?`${entry.text} ${row.text}`:row.text;entry.sourceRefs.push(sourceRef)}
      else entry.includedIn=anchor.canonical_ref
    }
  }
  chapterCache.set(key,result);while(chapterCache.size>LIMIT)chapterCache.delete(chapterCache.keys().next().value as string)
  return result
}

/** Adds the Hebrew line to Greek NT reader units (unit.label is the verse number). Missing/invalid DB → reader unchanged. */
export function attachDelitzsch(data:DocumentReaderData,file:string|undefined):DocumentReaderData{
  if(data.corpusId!=='nt'||!file)return data
  try{
    const chapter=loadDelitzschChapter(file,String(data.location.book??''),Number(data.location.chapter))
    if(!chapter)return data
    return {...data,delitzschAvailable:true,units:data.units.map(unit=>chapter[String(unit.label)]?{...unit,delitzsch:chapter[String(unit.label)]}:unit)}
  }catch(error){console.error('Delitzsch Hebrew NT unavailable',error);return data}
}
export const clearDelitzschCache=()=>chapterCache.clear()
