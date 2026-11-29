import type {CorpusId,CorpusStatus,CorpusSearchResult,SimpleSearchRequest} from '../../../shared/types'

// ORACC and CDLI now live in one SQLite (the Akk folder). The logical corpus `cdli` is kept for the CDLI-only texts (their own reader,
// saved locations, notes and links), but it is never offered on its own: wherever ORACC (Akkadian/Sumerian) is chosen, `cdli` rides along.
let merged=false,standalone=false
export function updateCdliMerge(statuses:readonly CorpusStatus[]){
  const oracc=statuses.find(item=>item.id==='oracc'),cdli=statuses.find(item=>item.id==='cdli')
  merged=oracc?.state==='available'&&cdli?.state==='available'&&Boolean(oracc.path)&&oracc.path===cdli.path
  standalone=cdli?.state==='available'&&Boolean(cdli.path)&&cdli.path!==oracc?.path
}
/** The corpus as offered in pickers: CDLI shows only as a separate legacy cdli.sqlite. While corpora are still being detected
 *  (startup, Refresh) it stays hidden too, so "Akkadian/Sumerian (CDLI)" never flashes in beside Akkadian/Sumerian. */
export const offeredCorpus=(id:CorpusId)=>id!=='cdli'||standalone
/** Corpora to query: choosing ORACC also searches the CDLI-only texts of the merged database. */
export function withMergedCorpora(ids:readonly CorpusId[]):CorpusId[]{
  const visible=ids.filter(offeredCorpus)
  return merged&&visible.includes('oracc')?[...visible.slice(0,visible.indexOf('oracc')+1),'cdli',...visible.slice(visible.indexOf('oracc')+1)]:visible
}

/** One visible, ORACC-first paginated stream; row contexts retain their logical IDs. */
export async function searchMergedCorpora(request:SimpleSearchRequest,query:(request:SimpleSearchRequest)=>Promise<CorpusSearchResult[]>):Promise<CorpusSearchResult[]>{
  const found=await query(request)
  if(!merged||!request.corpusIds.includes('oracc')||!request.corpusIds.includes('cdli'))return found
  const oracc=found.find(r=>r.corpusId==='oracc'),cdli=found.find(r=>r.corpusId==='cdli')
  if(!oracc||!cdli)return found
  const size=request.pageSize,start=(request.page-1)*size,cdliStart=Math.max(0,start-oracc.total)
  const rows=(oracc.result?.rows??[]).map(row=>({...row,__logicalCorpusId:'oracc'})),needed=size-rows.length
  const cdliPages:CorpusSearchResult[]=[]
  if(needed>0&&cdliStart<cdli.total&&!cdli.error){
    const firstPage=Math.floor(cdliStart/size)+1,skip=cdliStart%size
    for(let page=firstPage;rows.length<size&&(page-1)*size<cdli.total;page++){
      const result=page===request.page?cdli:(await query({...request,corpusIds:['cdli'],page}))[0]
      if(!result)break
      cdliPages.push(result)
      rows.push(...(result.result?.rows??[]).slice(page===firstPage?skip:0,size-rows.length).map(row=>({...row,__logicalCorpusId:'cdli'})))
      if(result.error||!result.result?.rows.length)break
    }
  }
  const results=[oracc.result,cdli.result,...cdliPages.map(r=>r.result)].filter(r=>Boolean(r))
  const template=results[0]
  const errors=[oracc,cdli,...cdliPages].filter(r=>r.error&&r.errorCode!=='unsupported_field').map(r=>r.error)
  const combined:CorpusSearchResult={...oracc,total:oracc.total+cdli.total,error:errors.length?errors.join('; '):undefined,result:template?{...template,queryId:results.map(r=>r!.queryId).join(':'),corpusId:'oracc',columns:[...new Set(results.flatMap(r=>r!.columns))],rows,rowCount:rows.length}:undefined}
  return found.filter(r=>r.corpusId!=='cdli').map(r=>r.corpusId==='oracc'?combined:r)
}
