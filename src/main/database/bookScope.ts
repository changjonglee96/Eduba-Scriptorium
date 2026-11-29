import type { CorpusId,SearchBook } from '../../shared/types'
import { biblicalBookDisplayName,biblicalBookOrder } from '../../shared/biblicalBooks'
import { runReadonlyQuery } from './readonlyExecutor'

export const BOOK_SCOPED_CORPORA = new Set<CorpusId>(['bhs','lxx','targum','sp','syriac','nt','dss'])

export async function searchBooks(dbPath:string,corpusId:CorpusId):Promise<SearchBook[]>{
  if(!BOOK_SCOPED_CORPORA.has(corpusId))return []
  if(corpusId==='dss'){
    const result=await runReadonlyQuery(dbPath,{corpusId,sql:'SELECT o.id,d.canonical_designation,c.corpus_name FROM document_occurrences o JOIN documents d ON d.id=o.document_id JOIN corpora c ON c.id=o.corpus_id ORDER BY d.canonical_designation,o.id',maxRows:2000})
    return result.rows.map(row=>({id:String(row.id),label:String(row.canonical_designation),scope:String(row.corpus_name)})).sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true})||a.id.localeCompare(b.id))
  }
  const relation=['targum','sp','syriac'].includes(corpusId)?'word_context':'words'
  // BHS keeps the Hebrew Bible order of its words (Chronicles last), as the Library lists it.
  const result=await runReadonlyQuery(dbPath,{corpusId,sql:corpusId==='bhs'?"SELECT book,MIN(id) AS ord FROM words WHERE book IS NOT NULL AND book<>'' GROUP BY book":`SELECT DISTINCT book FROM ${relation} WHERE book IS NOT NULL AND book<>''`,maxRows:100})
  if(corpusId==='targum'){
    const present=await runReadonlyQuery(dbPath,{corpusId,sql:"SELECT name FROM sqlite_master WHERE name='sefaria_documents'",maxRows:1})
    if(present.rows.length){const extra=await runReadonlyQuery(dbPath,{corpusId,sql:'SELECT DISTINCT canonical_name AS book FROM sefaria_documents',maxRows:100});for(const row of extra.rows)if(!result.rows.some(r=>r.book===row.book))result.rows.push(row)}
  }
  const names=new Map<string,string>(),order=new Map<string,number>()
  if(corpusId==='bhs')for(const row of result.rows)order.set(String(row.book),Number(row.ord))
  if(corpusId==='nt'||corpusId==='lxx'){
    const rows=await runReadonlyQuery(dbPath,{corpusId,sql:corpusId==='nt'?'SELECT code,name,book_number AS ord FROM books':'SELECT code,book_order AS ord FROM books',maxRows:100})
    for(const row of rows.rows){names.set(String(row.code),String(row.name??row.code));order.set(String(row.code),Number(row.ord))}
  }
  return result.rows.map(row=>{const id=String(row.book);return{id,label:corpusId==='bhs'||corpusId==='lxx'||corpusId==='nt'?biblicalBookDisplayName(corpusId,id,names.get(id)):id}})
    .sort((a,b)=>(order.get(a.id)??biblicalBookOrder(a.label))-(order.get(b.id)??biblicalBookOrder(b.label))||a.label.localeCompare(b.label))
}
