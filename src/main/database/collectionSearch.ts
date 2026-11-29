import {executeSimpleSearch} from './simpleSearch'
import {inspectSchema} from './schemaInspector'
import {enrichSearchContexts} from './contextReader'
import type {CorpusId,CorpusSearchResult,SimpleSearchRequest} from '../../shared/types'

type Part={run(page:number):Promise<CorpusSearchResult>;finish?(rows:Record<string,unknown>[]):Promise<Record<string,unknown>[]>}

/** One visible result stream; each context retains the actual source corpus
 * so bookmarks, notes, and navigation never depend on the combined row order.
 * The requested page is cut out of the concatenated parts with ordinary per-part
 * pages (a single page is capped at 500 rows), and only the rows actually shown
 * are context-enriched. */
export async function searchCollectionDomain(paths:{dss?:string;extra?:string;iip?:string},request:SimpleSearchRequest,domain:'dss'|'extra_biblical'):Promise<CorpusSearchResult>{
  const size=request.pageSize,start=Math.max(0,request.page-1)*size,parts:Part[]=[]
  const dssPart=(file:string,scope:'dss'|'extrabiblical',documentClass?:'sectarian'|'extra'):Part=>{
    const actual:CorpusId=scope==='dss'?'dss':'dss_extrabiblical',schema=inspectSchema('dss',file)
    return {
      run:page=>executeSimpleSearch(file,schema,'dss',request.conditions,page,size,request.mode,{...request.corpusOptions,dss:{morphologySource:scope==='dss'?request.corpusOptions?.dss?.morphologySource??'preferred':'preferred',corpusScope:scope},dssDocumentClass:documentClass,bookScope:request.bookScopes?.[domain]}),
      finish:async rows=>{
        if(!rows.length)return rows
        const enriched=await enrichSearchContexts(file,actual,{queryId:'',corpusId:actual,columns:Object.keys(rows[0]),rows,rowCount:rows.length,truncated:false,durationMs:0,sql:'',params:[]})
        return enriched.rows.map(row=>{
          const ctx=row.context as {reference:string}|undefined
          if(documentClass==='sectarian'&&row.document){const old=String(row.document);row={...row,document:old+'-2',...(ctx?{context:{...ctx,reference:ctx.reference.replace(old,old+'-2')}}:{})}}
          return {...row,__logicalCorpusId:actual}
        })
      }
    }
  }
  if(domain==='dss'&&paths.dss)parts.push(dssPart(paths.dss,'dss'))
  if(paths.extra)parts.push(dssPart(paths.extra,'extrabiblical',domain==='dss'?'sectarian':'extra'))
  if(domain==='extra_biblical'&&paths.iip){const iip=paths.iip,schema=inspectSchema('extra_biblical',iip);parts.push({run:page=>executeSimpleSearch(iip,schema,'extra_biblical',request.conditions,page,size,request.mode)})}
  const outcomes:CorpusSearchResult[]=[],rows:Record<string,unknown>[]=[]
  // Usually the first part covers the whole page and the later parts only contribute
  // their totals (their first page): start those queries together instead of in turn.
  const guesses=parts.map((part,index)=>{const page=index?1:Math.floor(start/size)+1,pending=part.run(page);pending.catch(()=>undefined);return {page,pending}})
  let before=0 // total rows of the parts already passed
  for(const [index,part] of parts.entries()){
    const local=Math.max(0,start+rows.length-before),page=Math.floor(local/size)+1,first=await(guesses[index].page===page?guesses[index].pending:part.run(page))
    outcomes.push(first)
    if(!first.result){continue}
    const taken:Record<string,unknown>[]=[]
    if(rows.length<size&&local<first.total){
      taken.push(...first.result.rows.slice(local%size,local%size+size-rows.length))
      // the page may begin in the middle of this part's page: take the rest from its next page
      if(rows.length+taken.length<size&&local-local%size+size<first.total){const next=await part.run(Math.floor(local/size)+2);if(next.result)taken.push(...next.result.rows.slice(0,size-rows.length-taken.length))}
    }
    rows.push(...(part.finish?await part.finish(taken):taken))
    before+=first.total
  }
  const successful=outcomes.filter(part=>part.result),template=successful[0]?.result
  const total=successful.reduce((sum,part)=>sum+part.total,0)
  const errors=outcomes.filter(part=>part.error&&part.errorCode!=='unsupported_field').map(part=>part.error)
  if(!template)return {corpusId:domain,total:0,error:errors.join('; ')||outcomes[0]?.error||'Database unavailable',errorCode:outcomes[0]?.errorCode}
  return {corpusId:domain,total,error:errors.length?errors.join('; '):undefined,searchDescription:domain==='dss'?'DSS TF + three ETCBC Sectarian editions':'ETCBC inscriptions + IIP',result:{...template,corpusId:domain,rows,rowCount:rows.length,columns:[...new Set([...successful.flatMap(part=>part.result!.columns),...rows.flatMap(row=>Object.keys(row).filter(key=>!key.startsWith('__')))])],durationMs:successful.reduce((sum,part)=>sum+part.result!.durationMs,0)}}
}
