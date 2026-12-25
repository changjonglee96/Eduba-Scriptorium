import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import type {CorpusId,DocumentReaderData,LibraryBrowseRequest,LibraryEntry,UiLanguage} from '../../../shared/types'
import {LINKABLE_CORPORA,parallelGroupOf,userLinkForbidden,type ParallelEndpoint} from '../../../shared/userParallels'
import {parallelLabel} from '../../../shared/parallels'
import {unitEndpoint,userParallelsChanged} from './userParallelsStore'

const CORPUS_NAME:Partial<Record<CorpusId,string>>={bhs:'BHS',aleppo:'Aleppo',lxx:'LXX',dss:'DSS',sp:'SP',targum:'Targum',syriac:'Peshitta',nt:'NT',mishnah:'Mishnah',cairo_geniza:'Cairo Geniza',extra_biblical:'Inscriptions of Israel',dss_extrabiblical:'ETCBC',ugaritic:'Ugaritic',oracc:'Oracc',cdli:'CDLI',classical_greek:'Classical Greek',hittite:'Hittite',egyptian:'Egyptian'}
type Found={corpusId:CorpusId;entry:LibraryEntry}
type Level={title:string;corpusId:CorpusId;entries:LibraryEntry[];request:LibraryBrowseRequest;page:number;total:number}
/** Bible ends show with the localized short label (창 1:1 / Gen 1:1); other corpora keep their Reader label. */
export function endpointLabel(endpoint:ParallelEndpoint,language:UiLanguage){
  const {corpusId,location}=endpoint
  if((corpusId==='bhs'||corpusId==='nt')&&location.book&&location.chapter&&location.verse!==undefined)try{return parallelLabel({corpusId,book:String(location.book),chapter:Number(location.chapter),verse:Number(location.verse)},language)}catch{/* fall back to the stored label */}
  return endpoint.label
}

// [평행본문 연결]: search every linkable corpus like the Library finder; a reference ("창 1:1") opens its document at that
// unit, a name ("창", "KTU") opens the catalog to drill into. Units are picked one at a time (no ranges) and linked both ways.
export function ParallelLinkDialog({source,language,onClose}:{source:ParallelEndpoint;language:UiLanguage;onClose():void}){
  const ko=language==='ko'
  const [query,setQuery]=useState(''),[found,setFound]=useState<Found[]>([]),[searching,setSearching]=useState(false)
  const [levels,setLevels]=useState<Level[]>([]),[documentData,setDocumentData]=useState<DocumentReaderData|null>(null)
  const [pending,setPending]=useState<ParallelEndpoint[]>([]),[message,setMessage]=useState(''),[busy,setBusy]=useState(false)
  const request=useRef(0),input=useRef<HTMLInputElement>(null),unitList=useRef<HTMLDivElement>(null)
  const corpora=LINKABLE_CORPORA.filter(corpusId=>!userLinkForbidden(source.corpusId,corpusId))
  useEffect(()=>{input.current?.focus()},[])
  useEffect(()=>{const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')onClose()};window.addEventListener('keydown',escape);return()=>window.removeEventListener('keydown',escape)},[onClose])
  useEffect(()=>{
    const value=query.trim(),id=++request.current
    if(!value){setFound([]);setSearching(false);return}
    setSearching(true)
    const timer=window.setTimeout(async()=>{
      const results:Found[][]=Array(corpora.length).fill([]);let cursor=0
      await Promise.all(Array.from({length:3},async()=>{while(cursor<corpora.length){const index=cursor++,corpusId=corpora[index]
        try{const result=await window.ancientSources.browseLibrary({corpusId,query:value,page:1,pageSize:8});results[index]=result.entries.slice(0,6).map(entry=>({corpusId,entry}))}catch{results[index]=[]}
        if(id===request.current)setFound(results.flat())}}))
      if(id===request.current)setSearching(false)
    },250)
    return()=>window.clearTimeout(timer)
  },[query]) // eslint-disable-line react-hooks/exhaustive-deps
  const openEntry=async(corpusId:CorpusId,entry:LibraryEntry,title=entry.label)=>{
    setMessage('')
    try{
      if(entry.location){const data=await window.ancientSources.openDocument({corpusId:entry.location.corpusId,location:entry.location});setDocumentData(data);return}
      if(entry.child){const request={...entry.child,page:1,pageSize:100} as LibraryBrowseRequest,result=await window.ancientSources.browseLibrary(request);setDocumentData(null);setLevels(current=>[...current,{title,corpusId,entries:result.entries,request,page:1,total:result.total??result.entries.length}])}
    }catch(error){setMessage(error instanceof Error?error.message:String(error))}
  }
  // A reference opens the document scrolled to its unit; the unit is marked so it can be added with one click.
  useLayoutEffect(()=>{if(!documentData)return;const target=unitList.current?.querySelector<HTMLElement>('[data-target-unit="true"]');target?.scrollIntoView({block:'center'})},[documentData])
  const add=(endpoint:ParallelEndpoint)=>{
    if(endpoint.corpusId===source.corpusId&&endpoint.key===source.key){setMessage(ko?'같은 구절끼리는 연결할 수 없습니다.':'A passage cannot be linked to itself.');return}
    if(userLinkForbidden(source.corpusId,endpoint.corpusId)){setMessage(ko?'같은 구약 본문(BHS·Aleppo·SP·LXX·Peshitta)끼리는 연결할 수 없습니다.':'Old Testament witnesses (BHS, Aleppo, SP, LXX, Peshitta) are not linked to each other.');return}
    setMessage('');setPending(current=>current.some(item=>item.corpusId===endpoint.corpusId&&item.key===endpoint.key)?current:[...current,endpoint])
  }
  const link=async()=>{
    if(!pending.length)return
    setBusy(true)
    try{
      const result=await window.ancientSources.createUserParallels(source,pending)
      userParallelsChanged()
      if(result.skipped.length){setMessage((ko?'연결하지 않은 항목: ':'Not linked: ')+result.skipped.map(item=>`${item.label} (${item.reason==='duplicate'?(ko?'이미 연결됨':'already linked'):item.reason==='same'?(ko?'같은 구절':'same passage'):(ko?'허용되지 않음':'not allowed')})`).join(', '));setPending([]);return}
      onClose()
    }catch(error){setMessage(error instanceof Error?error.message:String(error))}finally{setBusy(false)}
  }
  // Catalog levels are paged (100 per request, the browser's cap): [더 보기] appends the next page.
  const more=async()=>{const current=levels.at(-1);if(!current)return;try{const page=current.page+1,result=await window.ancientSources.browseLibrary({...current.request,page});setLevels(all=>all.map(item=>item===current?{...item,page,entries:[...item.entries,...result.entries],total:result.total??item.total}:item))}catch(error){setMessage(error instanceof Error?error.message:String(error))}}
  const level=levels.at(-1)
  const targetUnit=documentData?.location.contextUnitId===undefined?undefined:String(documentData.location.contextUnitId)
  return createPortal(<div className="modal-backdrop parallel-link-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}>
    <section className="parallel-link-dialog" role="dialog" aria-label={ko?'평행본문 연결':'Link parallel'}>
      <header><h2>{ko?'평행본문 연결':'Link parallel'}</h2><span className="parallel-link-source">{endpointLabel(source,language)}</span><button type="button" aria-label={ko?'닫기':'Close'} onClick={onClose}>×</button></header>
      <input ref={input} type="search" value={query} placeholder={ko?'예) 마 6:6 · Berakhot 2:3 · KTU 1.3 · 창':'e.g. Matt 6:6 · Berakhot 2:3 · KTU 1.3 · Gen'} onChange={event=>{setQuery(event.target.value);setLevels([]);setDocumentData(null)}}/>
      <div className="parallel-link-browser">
        {(levels.length>0||documentData)&&<nav className="parallel-link-crumbs"><button type="button" onClick={()=>{if(documentData)setDocumentData(null);else setLevels(current=>current.slice(0,-1))}}>← {ko?'뒤로':'Back'}</button><span>{documentData?documentData.title:level?.title}</span></nav>}
        {documentData?<div className="parallel-link-units" ref={unitList}>{documentData.units.map(unit=>{const endpoint=unitEndpoint(documentData,unit),added=pending.some(item=>item.corpusId===endpoint.corpusId&&item.key===endpoint.key),target=String(unit.id)===targetUnit;return <div key={String(unit.id)} className={`parallel-link-unit${target?' target':''}`} data-target-unit={target||undefined}><span className="parallel-link-unit-label">{endpointLabel(endpoint,language)}</span><span className="parallel-link-unit-text" dir="auto">{endpoint.excerpt}</span><button type="button" disabled={added} onClick={()=>add(endpoint)}>{added?(ko?'추가됨':'Added'):(ko?'추가':'Add')}</button></div>})}</div>
          :level?<ul className="parallel-link-results">{level.entries.map(entry=><li key={entry.key}><button type="button" onClick={()=>void openEntry(level.corpusId,entry)}><strong>{entry.label}</strong>{entry.subtitle&&<small>{entry.subtitle}</small>}{entry.child&&!entry.location&&<span aria-hidden="true">›</span>}</button></li>)}{level.entries.length<level.total&&<li><button type="button" className="parallel-link-more" onClick={()=>void more()}>{ko?`더 보기 (${level.entries.length}/${level.total})`:`More (${level.entries.length}/${level.total})`}</button></li>}</ul>
          :<ul className="parallel-link-results">{found.map(({corpusId,entry})=><li key={corpusId+':'+entry.key}><button type="button" onClick={()=>void openEntry(corpusId,entry)}><span className={`relation-dot relation-dot-group-${parallelGroupOf(corpusId)}`} aria-hidden="true"/><em>{CORPUS_NAME[corpusId]}</em><strong>{entry.label}</strong>{entry.subtitle&&<small>{entry.subtitle}</small>}{entry.child&&!entry.location&&<span aria-hidden="true">›</span>}</button></li>)}{query.trim()&&!searching&&!found.length&&<li className="parallel-link-empty">{ko?'결과 없음':'No results'}</li>}{searching&&<li className="parallel-link-empty">{ko?'검색 중…':'Searching…'}</li>}</ul>}
      </div>
      {pending.length>0&&<ul className="parallel-link-pending" aria-label={ko?'연결할 본문':'Passages to link'}>{pending.map(item=><li key={item.corpusId+':'+item.key}><span className={`relation-dot relation-dot-group-${parallelGroupOf(item.corpusId)}`} aria-hidden="true"/>{endpointLabel(item,language)}<button type="button" aria-label={ko?'빼기':'Remove'} onClick={()=>setPending(current=>current.filter(other=>other!==item))}>×</button></li>)}</ul>}
      {message&&<p className="parallel-link-message" role="status">{message}</p>}
      <footer><span>{ko?'양쪽 구절 모두에 표시됩니다.':'Shown on both passages.'}</span><button type="button" onClick={onClose}>{ko?'취소':'Cancel'}</button><button type="button" className="primary" disabled={!pending.length||busy} onClick={()=>void link()}>{ko?'연결':'Link'}</button></footer>
    </section>
  </div>,document.body)
}
