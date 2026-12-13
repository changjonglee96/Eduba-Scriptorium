import {useEffect,useMemo,useRef,useState,type MouseEvent} from 'react'
import {biblicalBookNameFromCode,biblicalBookOrder,hebrewBibleBookOrder,resolveBibleBookName,localizeBibleLabel} from '../../../shared/biblicalBooks'
import {LIBRARY_CORPORA} from '../../../shared/corpusRegistry'
import {isDocumentTarget,isPassageBookmark,isTextHighlight,type UserAnnotation} from '../../../shared/annotations'
import {ParallelComparisonDialog} from './ParallelComparisonDialog'
import {BookmarkIcon} from './BookmarkIcon'
import {subscribeUserParallels,userParallelsChanged} from './userParallelsStore'
import type {UserParallelRecord,ParallelListResult} from '../../../shared/userParallels'
import type {DocumentLocation,UiLanguage} from '../../../shared/types'

// "My notes & highlights" Library volume: every annotation of every corpus (from Memo and Highlight.sqlite), one plain section per
// corpus; corpus TOCs can open a scoped category of this same collection. Cmd/Ctrl-click opens an item in Split.
type Filter='all'|'memo'|'highlight'|'bookmark'|'parallel'
// Text order inside a corpus: book (canonical order for Bible books, otherwise document), chapter, verse/unit; inside one verse the word
// notes come first (by word position), then selections, then the note on the whole verse. Items without a location go last.
type OrderKey=[number,number|string,number,number,number,number,number]
const KIND_RANK:Record<UserAnnotation['targetType'],number>={token:0,range:1,passage:2}
export function annotationOrderKey(item:UserAnnotation):OrderKey{
  const location=item.context?.location
  if(!location)return [1,'',0,0,0,0,0]
  const unit=String(location.contextUnitId??''),verse=/^(.+?):(\d+):(\d+)/.exec(unit)
  // BHS/Aleppo notes follow the Hebrew Bible order (as the Library); other corpora the Korean Bible order.
  const hebrew=item.corpusId==='bhs'||item.corpusId==='aleppo'
  const bookOf=(value:string)=>{const name=resolveBibleBookName(value)??biblicalBookNameFromCode(value);return name?(hebrew?hebrewBibleBookOrder(name):biblicalBookOrder(name)):Number.MAX_SAFE_INTEGER}
  const within=item.targetType==='token'?Number(location.tokenPosition)||0:item.targetType==='range'?item.range?.start.offset??0:0
  if(verse)return [0,bookOf(verse[1]),Number(verse[2]),Number(verse[3]),KIND_RANK[item.targetType],within,0]
  const book=location.book?bookOf(String(location.book)):Number.MAX_SAFE_INTEGER
  const documentKey=book!==Number.MAX_SAFE_INTEGER?book:Number(location.documentId??location.documentOccurrenceId)||String(location.documentId??location.documentOccurrenceId??'')
  return [0,documentKey,Number(location.chapter)||0,Number(unit)||0,KIND_RANK[item.targetType],within,0]
}
const compareKeys=(a:OrderKey,b:OrderKey)=>{for(let index=0;index<a.length;index++){const x=a[index],y=b[index];if(x===y)continue;if(typeof x==='number'&&typeof y==='number')return x-y;return String(x).localeCompare(String(y),undefined,{numeric:true})}return 0}
// Folded corpus sections are remembered on this machine (a viewer convenience, so localStorage; storage may be unavailable).
const FOLD_KEY='eduba-notes-collapsed-corpora'
const loadFolded=():string[]=>{try{const value=JSON.parse(localStorage.getItem(FOLD_KEY)??'[]');return Array.isArray(value)?value.filter(item=>typeof item==='string'):[]}catch{return []}}
const KIND:Record<UserAnnotation['targetType'],[string,string]>={passage:['구절','Verse'],token:['단어','Word'],range:['구간','Selection']}

/** Group records inside the Notes volume, not inside each corpus's textual TOC. */
export function annotationDocuments(items:UserAnnotation[],language:UiLanguage){
  const groups=new Map<string,{key:string;title:string;items:UserAnnotation[]}>()
  for(const item of items){
    const location=item.context?.location
    const book=location?.book?biblicalBookNameFromCode(String(location.book))??resolveBibleBookName(String(location.book)):undefined
    const key=location?JSON.stringify([item.corpusId,book??location.documentOccurrenceId??location.documentId??null]):'unknown'
    const title=book?localizeBibleLabel(book,language):item.context?.label?.replace(/\s+\d+(?::\d+)?$/,'')??(location?.documentId?String(location.documentId):language==='ko'?'위치 미상':'Unknown location')
    if(!groups.has(key))groups.set(key,{key,title,items:[]})
    groups.get(key)!.items.push(item)
  }
  return [...groups.values()]
}

export function AnnotationCollection({language,onOpen,onBack,corpusId,initialFilter='all'}:{corpusId?:DocumentLocation['corpusId'];initialFilter?:Filter;language:UiLanguage;onOpen(location:DocumentLocation,split:boolean):void;onBack():void}){
  const ko=language==='ko'
  const comparisonPending=useRef<'first'|'last'|null>(null)
  const [comparison,setComparison]=useState<UserParallelRecord|null>(null)
  const [linkGroups,setLinkGroups]=useState<NonNullable<ParallelListResult['groups']>>([]),[activeLinkGroup,setActiveLinkGroup]=useState<string|null>(null)
  const [links,setLinks]=useState<UserParallelRecord[]>([]),[linkTotal,setLinkTotal]=useState(0),[linkPage,setLinkPage]=useState(1),[linksLoading,setLinksLoading]=useState(false),[armedLink,setArmedLink]=useState<number|null>(null)
  const [folded,setFolded]=useState<string[]>(loadFolded),[items,setItems]=useState<UserAnnotation[]|null>(null),[error,setError]=useState(''),[filter,setFilter]=useState<Filter>(initialFilter),[query,setQuery]=useState('')
  useEffect(()=>{setLinkPage(1);setActiveLinkGroup(null)},[query,corpusId,filter])
  useEffect(()=>{
    if(filter!=='parallel'){setLinks([]);setLinkTotal(0);setLinksLoading(false);return}
    let alive=true,generation=0
    const load=()=>{
      const request=++generation;setLinksLoading(true)
      const api=window.ancientSources
      const found=typeof api?.listParallels==='function'?api.listParallels({page:linkPage,pageSize:50,query,corpusId,includeGroups:true,...(activeLinkGroup?{groupKey:activeLinkGroup}:{})}):typeof api?.listUserParallels==='function'?api.listUserParallels().then(records=>({records,total:records.length,page:1,pageSize:records.length})):Promise.resolve({records:[],total:0,page:1,pageSize:50})
      void found.then(result=>{if(!alive||request!==generation)return;setLinks(result.records);if(comparisonPending.current){setComparison(result.records[comparisonPending.current==='first'?0:result.records.length-1]??null);comparisonPending.current=null}const sections=(result as ParallelListResult).groups??[];setLinkGroups(sections);setLinkTotal((result as ParallelListResult).collectionTotal??(sections.length?sections.reduce((sum,group)=>sum+group.total,0):result.total));const last=Math.max(1,Math.ceil(result.total/50));if(linkPage>last)setLinkPage(last)},reason=>{if(alive&&request===generation)setError(String(reason))}).finally(()=>{if(alive&&request===generation)setLinksLoading(false)})
    }
    const timer=window.setTimeout(load,query?150:0),unsubscribe=subscribeUserParallels(load)
    return()=>{alive=false;window.clearTimeout(timer);unsubscribe()}
  },[linkPage,query,corpusId,filter,activeLinkGroup])
  const removeLink=async(link:UserParallelRecord)=>{
    if(armedLink!==link.id){setArmedLink(link.id);return}
    setArmedLink(null)
    try{await window.ancientSources.deleteParallel({source:link.source,target:link.target});userParallelsChanged()}catch(reason){setError(String(reason))}
  }
  useEffect(()=>{
    if(typeof window.ancientSources?.listAllAnnotations!=='function'){setItems([]);return}
    let generation = 0
    const load = async () => {
      const request = ++generation
      try {
        const list = await window.ancientSources.listAllAnnotations()
        if (request !== generation) return
        setItems(list)
        setError('')
      } catch (reason) {
        if (request === generation) setError(String(reason))
      }
    }
    void load()
    window.addEventListener('ancient-sources:annotations-changed', load)
    return () => {
      generation++
      window.removeEventListener('ancient-sources:annotations-changed', load)
    }
  },[])
  const groups=useMemo(()=>{
    const needle=query.trim().toLowerCase()
    const shown=(items??[]).filter(item=>filter!=='parallel'&&(!corpusId||item.corpusId===corpusId)&&(filter==='all'||(filter==='memo'?Boolean(item.note):filter==='bookmark'?isPassageBookmark(item):isTextHighlight(item)))&&(!needle||[item.note,item.context?.label,item.context?.excerpt].some(text=>text?.toLowerCase().includes(needle))))
    const ordered=shown.map(item=>({item,key:annotationOrderKey(item)})).sort((a,b)=>compareKeys(a.key,b.key)).map(entry=>entry.item)
    return LIBRARY_CORPORA.map(definition=>({definition,items:ordered.filter(item=>item.corpusId===definition.id)})).filter(group=>group.items.length)
  },[items,filter,query,corpusId])
  const toggleFold=(id:string)=>setFolded(current=>{const next=current.includes(id)?current.filter(item=>item!==id):[...current,id];try{localStorage.setItem(FOLD_KEY,JSON.stringify(next))}catch{/** storage unavailable */};return next})
  // Delete removes the note and its highlight (the whole entry); two-step like the note popup.
  const [armed,setArmed]=useState<string|null>(null)
  const itemKey=(item:UserAnnotation)=>`${item.corpusId}:${item.targetType}:${item.targetKey}`
  const remove=async(item:UserAnnotation)=>{
    if(armed!==itemKey(item)){setArmed(itemKey(item));return}
    setArmed(null)
    try{await window.ancientSources.saveAnnotation({corpusId:item.corpusId,targetType:item.targetType,targetKey:item.targetKey,...(item.range?{range:item.range}:{})},false,'');setItems(current=>current?.filter(other=>itemKey(other)!==itemKey(item))??current);window.dispatchEvent(new CustomEvent('ancient-sources:annotations-changed', {detail: item.corpusId}))}catch(reason){setError(String(reason))}
  }
  const open=(event:MouseEvent,item:UserAnnotation)=>{if(item.context)onOpen(item.context.location,event.metaKey||event.ctrlKey)}
  const parallelLabel=(endpoint:UserParallelRecord['source'])=>{
    const location=endpoint.location,book=location.book?biblicalBookNameFromCode(String(location.book))??resolveBibleBookName(String(location.book)):undefined
    const verse=location.verse??/^.+:(\d+):(\d+)$/.exec(endpoint.key)?.[2]
    return localizeBibleLabel(book&&location.chapter&&verse?`${book} ${location.chapter}:${verse}`:endpoint.label,language)
  }
  // Parallels are listed only under [평행구절], never in [전체].
  const shownLinks=filter==='parallel'?links:[]
  const activeLinkTotal=linkGroups.find(group=>group.key===activeLinkGroup)?.total??linkTotal
  const total=groups.reduce((sum,group)=>sum+group.items.length,0)+(filter==='parallel'?linkTotal:0)
  const activateGroup=(key:string)=>{setLinks([]);setLinkPage(1);setActiveLinkGroup(current=>current===key?null:key)}
  const comparisonIndex=comparison?links.findIndex(link=>link.id===comparison.id):-1
  const navigateComparison=(direction:number)=>{const next=links[comparisonIndex+direction];if(next)setComparison(next);else{comparisonPending.current=direction>0?'first':'last';setLinkPage(page=>page+direction)}}
  const deleteComparison=async()=>{if(!comparison)return;try{await window.ancientSources.deleteParallel({source:comparison.source,target:comparison.target});setComparison(links[comparisonIndex+1]??links[comparisonIndex-1]??null);userParallelsChanged()}catch(reason){setError(String(reason))}}
  const linkContents=<>
<ul>{shownLinks.map(link=><li key={link.id} className="annotation-collection-item">
        <div className="annotation-parallel-endpoints">{[link.source,link.target].map((endpoint,index)=><span key={index}>
          {index>0&&' ↔ '}<button type="button" onClick={()=>setComparison(link)}>{parallelLabel(endpoint)}</button>
        </span>)}</div>
        <span className="annotation-collection-actions"><button type="button" className={armedLink===link.id?'armed':''} onClick={()=>void removeLink(link)}>{armedLink===link.id?(ko?'삭제 확인':'Confirm delete'):(ko?'삭제':'Delete')}</button><button type="button" disabled={link.source.referenceOnly} onClick={()=>onOpen(link.source.location,true)}>{ko?'분할 열기':'Open in Split'}</button></span>
      </li>)}</ul>
{activeLinkTotal>50&&<nav className="library-pagination" aria-label={ko?'평행구절 페이지':'Parallel pages'}><button type="button" disabled={linkPage<=1||linksLoading} onClick={()=>setLinkPage(page=>page-1)}>{ko?'이전':'Previous'}</button><span>{linkPage} / {Math.ceil(activeLinkTotal/50)} · {activeLinkTotal}</span><button type="button" disabled={linkPage*50>=activeLinkTotal||linksLoading} onClick={()=>setLinkPage(page=>page+1)}>{ko?'다음':'Next'}</button></nav>}</>
  return <section className="annotation-collection" aria-label={ko?'내 메모·하이라이트':'My notes & highlights'}>
    <header className="annotation-collection-header">
      <button type="button" onClick={onBack}>← {ko?'Library로 돌아가기':'Back to Library'}</button>
      <h1>{corpusId&&<>{LIBRARY_CORPORA.find(item=>item.id===corpusId)?.label??corpusId} / </>}{ko?'메모·하이라이트·북마크':'Notes, Highlights & Bookmarks'}</h1>
      <div className="annotation-collection-controls">
        <div className="catalog-view-toggle" role="group" aria-label={ko?'보기':'Show'}>{(['all','memo','highlight','bookmark','parallel'] as const).map(value=><button key={value} type="button" aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value==='all'?(ko?'전체':'All'):value==='memo'?(ko?'메모':'Notes') :value==='bookmark'?(ko?'북마크':'Bookmarks'):value==='parallel'?(ko?'평행구절':'Parallels'):(ko?'하이라이트':'Highlights')}</button>)}</div>
        <label className="annotation-collection-search"><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder={ko?'메모·본문에서 찾기…':'Search notes and text…'} aria-label={ko?'메모 검색':'Search notes'}/></label>
      </div>
    </header>
    {error&&<p role="alert" className="error-banner">{error}</p>}
    {items===null?<p className="muted">{ko?'불러오는 중…':'Loading…'}</p>:!total&&!linksLoading?<p className="muted annotation-collection-empty">{items.length?(ko?'조건에 맞는 항목이 없습니다.':'Nothing matches.'):(ko?'아직 메모나 하이라이트가 없습니다. 본문에서 오른쪽 클릭하거나 [메모] 토글을 켜고 구절 왼쪽을 더블클릭해 추가하세요.':'No notes or highlights yet.')}</p>:groups.map(({definition,items:list})=>{const isFolded=folded.includes(definition.id);return <section key={definition.id} className={`annotation-collection-group${isFolded?' folded':''}`}>
      <h2><button type="button" className="annotation-collection-fold" aria-expanded={!isFolded} onClick={()=>toggleFold(definition.id)}><span aria-hidden="true">{isFolded?'▸':'▾'}</span>{definition.label} <small>{list.length}</small></button></h2>
      {!isFolded&&annotationDocuments(list,language).map(document=><details key={document.key} className="annotation-document"><summary>{document.title}<small>{document.items.length}</small></summary><ul>{document.items.map(item=><li key={`${item.targetType}:${item.targetKey}`} className="annotation-collection-item">
        <button type="button" disabled={!item.context} onClick={event=>open(event,item)} title={item.context?(ko?'클릭: 본문 열기 · ⌘클릭: 분할 열기':'Click: open · ⌘-click: open in Split'):(ko?'위치 정보가 아직 없습니다. 해당 본문을 한 번 열면 채워집니다.':'No location yet; open that text once to fill it in.')}>
          <span className="annotation-collection-line">
            {isPassageBookmark(item)?<span className="annotation-collection-bookmark" aria-label={ko?'북마크':'Bookmark'}><BookmarkIcon compact/></span>:isTextHighlight(item)&&<span className="annotation-collection-dot" data-highlight-style={item.highlightStyle} aria-label={ko?'하이라이트':'Highlight'}/>}
            <strong>{item.context?.label??(ko?'위치 미상':'Unknown location')}</strong>
            <small className="annotation-collection-kind">{isDocumentTarget(item)?(ko?'문헌':'Document'):ko?KIND[item.targetType][0]:KIND[item.targetType][1]}</small>
            {item.context?.excerpt&&<span className="annotation-collection-excerpt" dir="auto">{item.context.excerpt}</span>}
            <time dateTime={item.updatedAt}>{item.updatedAt.slice(0,10)}</time>
          </span>
          {item.note&&<span className="annotation-collection-note">{item.note}</span>}
        </button>
        <span className="annotation-collection-actions">
          <button type="button" className={armed===itemKey(item)?'armed':''} onClick={()=>void remove(item)}>{armed===itemKey(item)?(ko?'삭제 확인':'Confirm delete'):(ko?'삭제':'Delete')}</button>
          <button type="button" disabled={!item.context} onClick={()=>item.context&&onOpen(item.context.location,true)}>{ko?'분할 열기':'Open in Split'}</button>
        </span>
      </li>)}</ul></details>)}
    </section>})}
    {filter==='parallel'&&(shownLinks.length>0||linkGroups.length>0||linksLoading)&&<div className="annotation-parallel-corpora">
      <>
      {linksLoading&&<p role="status">{ko?'불러오는 중…':'Loading…'}</p>}
      {linkGroups.length?LIBRARY_CORPORA.map(definition=>{const sections=linkGroups.filter(group=>group.corpusId===definition.id);if(!sections.length)return null;const key='parallel:'+definition.id,single=sections.length===1&&!sections[0].book,isFolded=single?activeLinkGroup!==sections[0].key:folded.includes(key);return <section key={key} className="annotation-collection-group">
        <h2><button type="button" className="annotation-collection-fold" aria-expanded={!isFolded} onClick={()=>single?activateGroup(sections[0].key):toggleFold(key)}><span aria-hidden="true">{isFolded?'▸':'▾'}</span>{definition.label}<small>{sections.reduce((sum,group)=>sum+group.total,0)}</small></button></h2>
        {!isFolded&&single&&linkContents}
        {!isFolded&&!single&&sections.map(group=><details key={group.key} className="annotation-document" open={activeLinkGroup===group.key} onToggle={event=>{if(event.currentTarget.open&&activeLinkGroup!==group.key){setLinks([]);setLinkPage(1);setActiveLinkGroup(group.key)}else if(!event.currentTarget.open&&activeLinkGroup===group.key)setActiveLinkGroup(current=>current===group.key?null:current)}}><summary>{group.book?localizeBibleLabel(biblicalBookNameFromCode(group.book)??group.book,language):definition.label}<small>{group.total}</small></summary>{activeLinkGroup===group.key&&<>
{linkContents}
        </>}</details>)}
      </section>}):<>
{linkContents}
      </>}
      </>
    </div>}
    {comparison&&<ParallelComparisonDialog link={comparison} language={language} label={parallelLabel} onPrevious={()=>navigateComparison(-1)} onNext={()=>navigateComparison(1)} previousDisabled={linksLoading||(comparisonIndex<=0&&linkPage<=1)} nextDisabled={linksLoading||(comparisonIndex>=links.length-1&&linkPage*50>=activeLinkTotal)} onDelete={deleteComparison} onClose={()=>setComparison(null)}/> }
  </section>
}
