import { createPortal } from 'react-dom'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { biblicalBookDisplayName, localizeBibleLabel } from '../../../shared/biblicalBooks'
import type { DocumentLocation, LxxCorrespondenceOccurrence } from '../../../shared/types'
export function LxxProfilePanel({lemma}:{lemma:string}){
  const [profile,setProfile]=useState<import('../../../shared/types').LxxHebrewProfile|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(''),[book,setBook]=useState(''),[edition,setEdition]=useState(''),[openLemma,setOpenLemma]=useState<string|null>(null),[occurrences,setOccurrences]=useState<import('../../../shared/types').LxxCorrespondenceOccurrence[]>([]),[occurrenceTotal,setOccurrenceTotal]=useState(0),[occurrencePage,setOccurrencePage]=useState(1),[occurrenceLoading,setOccurrenceLoading]=useState(false),[occurrenceError,setOccurrenceError]=useState(''),[filterOptions,setFilterOptions]=useState<Array<{book:string;edition:string}>>([])
  const occurrenceRequest=useRef(0)
  useEffect(()=>{let alive=true;window.ancientSources.getLxxProfileOptions?.().then(rows=>{if(alive)setFilterOptions(rows)}).catch(()=>{});return()=>{alive=false;occurrenceRequest.current++}},[])

  useEffect(()=>{let cancelled=false;setLoading(true);setError('');setOpenLemma(null);setOccurrences([]);setOccurrenceTotal(0);setOccurrenceError('');occurrenceRequest.current++;void window.ancientSources.getLxxHebrewProfile(lemma,{book:book||undefined,edition:edition||undefined}).then(value=>{if(!cancelled)setProfile(value)}).catch(error=>{if(!cancelled)setError(error instanceof Error?error.message:'Translation Profile unavailable')}).finally(()=>{if(!cancelled)setLoading(false)});return()=>{cancelled=true}},[lemma,book,edition])
  const showOccurrences=async(greekLemma:string,page=1)=>{
    const request=++occurrenceRequest.current
    setOpenLemma(greekLemma);setOccurrences([]);setOccurrenceTotal(0);setOccurrencePage(page);setOccurrenceLoading(true);setOccurrenceError('')
    try {
      const found=await window.ancientSources.getLxxHebrewOccurrences(lemma,{book:book||undefined,edition:edition||undefined,correspondenceLemma:greekLemma},page,25)
      if(request!==occurrenceRequest.current)return
      setOccurrences(found.rows);setOccurrenceTotal(found.total)
    } catch(error) {if(request===occurrenceRequest.current)setOccurrenceError(error instanceof Error?error.message:'Occurrences unavailable')}
    finally {if(request===occurrenceRequest.current)setOccurrenceLoading(false)}
  }
  if(loading)return <aside className="lxx-profile"><strong>Translation Profile</strong><p className="muted">Loading correspondence profile…</p></aside>
  if(error)return <aside className="lxx-profile"><strong>Translation Profile</strong><p className="error">{error}</p></aside>
  if(!profile)return null
  return <aside className="lxx-profile"><header><h4>Translation Profile</h4><small>Denominator: confidently mapped BHS lemma occurrences ({profile.confidentlyMappedOccurrences})</small></header><div className="lxx-profile-filters"><label>Book <select value={book} onChange={event=>{setBook(event.target.value);setEdition('')}}><option value="">All books</option>{[...new Set(filterOptions.map(row=>row.book))].map(value=><option key={value}>{value}</option>)}</select></label><label>Edition <select value={edition} onChange={event=>setEdition(event.target.value)}><option value="">All available CATSS editions</option>{[...new Set(filterOptions.filter(row=>!book||row.book===book).map(row=>row.edition))].map(value=><option key={value}>{value}</option>)}</select></label></div><dl className="lxx-profile-counts"><div><dt>Total BHS occurrences</dt><dd>{profile.totalBhsOccurrences}</dd></div><div><dt>Confidently mapped</dt><dd>{profile.confidentlyMappedOccurrences}</dd></div><div><dt>Omission</dt><dd>{profile.omissionCount}</dd></div><div><dt>Ambiguous</dt><dd>{profile.ambiguousCount}</dd></div><div><dt>Unmatched</dt><dd>{profile.unmatchedCount}</dd></div></dl>{profile.entries.length?<div className="lxx-profile-entries">{profile.entries.map(entry=><article key={`${entry.greekLemma}:${entry.meaning??''}`}><button type="button" onClick={()=>void showOccurrences(entry.greekLemma)}><strong dir="ltr">{entry.greekLemma}</strong>{entry.meaning&&<span> — {entry.meaning}</span>}<small>{entry.alignedBhsOccurrenceCount} BHS occurrences · {entry.percentage}%</small></button>{openLemma===entry.greekLemma&&<div className="lxx-profile-occurrences">{occurrenceLoading&&<p role="status">Loading occurrences…</p>}{occurrenceError&&<p role="alert">{occurrenceError}</p>}{occurrences.map((row,index)=><div key={`${row.alignmentGroupId}:${index}`}><span>{row.reference}</span> · <span dir="rtl">{row.hebrewForm}</span> → <span dir="ltr">{row.greekForm}</span>{row.edition&&<small> · {row.edition}</small>}{row.relationType&&<small> · {row.relationType}</small>}</div>)}{!occurrenceLoading&&!occurrenceError&&<footer><button disabled={occurrencePage<=1} onClick={()=>void showOccurrences(entry.greekLemma,occurrencePage-1)}>Previous occurrences</button><small>Page {occurrencePage} · {occurrenceTotal} mapped occurrences</small><button disabled={occurrencePage*25>=occurrenceTotal} onClick={()=>void showOccurrences(entry.greekLemma,occurrencePage+1)}>Next occurrences</button></footer>}</div>}</article>)}</div>:<p className="muted">No confident Greek correspondences for this lemma.</p>}</aside>
}

export function LxxReverseProfilePanel({lemma,language='en',onOpenDocument,onOpenInSplit}:{lemma:string;language?:'en'|'ko';onOpenDocument?(location:DocumentLocation):void;onOpenInSplit?(location:DocumentLocation):void}){
  const [profile,setProfile]=useState<import('../../../shared/types').LxxGreekProfile|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('')
  useEffect(()=>{let cancelled=false;setLoading(true);setError('');void window.ancientSources.getLxxGreekProfile(lemma).then(value=>{if(!cancelled)setProfile(value)}).catch(error=>{if(!cancelled)setError(error instanceof Error?error.message:'Reverse profile unavailable')}).finally(()=>{if(!cancelled)setLoading(false)});return()=>{cancelled=true}},[lemma])
  const [selected,setSelected] = useState<string>()
  const [page,setPage] = useState(1)
  const [details,setDetails] = useState<{rows:LxxCorrespondenceOccurrence[];total:number}>()
  const [detailError,setDetailError] = useState(false)
  const popup = useRef<HTMLDivElement>(null)
  const closeTimer = useRef<number | undefined>(undefined)
  const [anchor,setAnchor] = useState<HTMLButtonElement>()
  const [closing,setClosing] = useState(false)
  const [bounds,setBounds] = useState({left:0,top:0,maxHeight:360,transformOrigin:'left top'})
  const close = () => {
    if (closeTimer.current !== undefined) return
    setClosing(true)
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = undefined
      setAnchor(undefined)
      setSelected(undefined)
      setClosing(false)
    },180)
  }
  useEffect(() => () => window.clearTimeout(closeTimer.current),[])
  useLayoutEffect(() => {
    const element = popup.current
    if (!anchor || !element) return
    const position = () => {
      const rect = anchor.getBoundingClientRect()
      const width = element.offsetWidth
      const right = rect.right+8
      const fitsRight = right+width <= window.innerWidth-8
      const fitsLeft = rect.left-8-width >= 8
      const left = fitsRight ? right : fitsLeft ? rect.left-8-width : Math.max(8,Math.min(rect.left,window.innerWidth-width-8))
      const preferredTop = fitsRight || fitsLeft ? rect.top : rect.bottom+8
      const top = Math.max(8,Math.min(preferredTop,window.innerHeight-220))
      setBounds({left,top,maxHeight:Math.min(360,window.innerHeight-top-8),
        transformOrigin:`${left<rect.left?'right':'left'} ${Math.max(0,rect.top-top)}px`})
    }
    const dismiss = (event: PointerEvent) => {
      if (event.button===0 && event.target instanceof Node && !anchor.contains(event.target) && !popup.current?.contains(event.target)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key!=='Escape') return
      event.stopPropagation()
      close()
      anchor.focus({preventScroll:true})
    }
    position()
    element.focus({preventScroll:true})
    const resize = new ResizeObserver(position)
    resize.observe(element)
    window.addEventListener('resize',position)
    window.addEventListener('scroll',position,true)
    document.addEventListener('pointerdown',dismiss)
    document.addEventListener('keydown',escape,true)
    return () => {
      resize.disconnect()
      window.removeEventListener('resize',position)
      window.removeEventListener('scroll',position,true)
      document.removeEventListener('pointerdown',dismiss)
      document.removeEventListener('keydown',escape,true)
    }
  },[anchor])
  const pageSize = 25
  useEffect(() => {
    if (!selected) return
    let active = true
    void window.ancientSources.getLxxGreekOccurrences(lemma,{correspondenceLemma:selected},page,pageSize)
      .then(result => { if (active) setDetails(result) })
      .catch(() => { if (active) setDetailError(true) })
    return () => { active = false }
  },[lemma,selected,page])
  const show = (target: string | undefined, nextPage = 1) => {
    setDetails(undefined)
    setDetailError(false)
    setSelected(target)
    setPage(nextPage)
  }
  const open = (target: string, trigger: HTMLButtonElement) => {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = undefined
    setClosing(false)
    setAnchor(trigger)
    if (selected !== target) show(target)
  }
  if(loading)return <aside className="lxx-profile"><strong>MT Correspondence Profile</strong><p className="muted">Loading reverse correspondence…</p></aside>
  if(error||!profile)return error?<aside className="lxx-profile"><strong>MT Correspondence Profile</strong><p className="error">{error}</p></aside>:null
  const ko = language === 'ko'
  const total = profile.entries.reduce((count, entry) => count + entry.alignedOccurrenceCount, 0)
  const slices = profile.entries.slice(0, 7).map(entry => ({label: entry.hebrewLemma, count: entry.alignedOccurrenceCount}))
  const other = total - slices.reduce((count, slice) => count + slice.count, 0)
  if (other) slices.push({label: ko ? '기타' : 'Other', count: other})
  const colors = ['#267c9d', '#bc671e', '#3a8057', '#985791', '#a48b24', '#5e64ae', '#aa5058', '#767a82']
  let cursor = 0
  const segments = slices.map((slice, index) => {
    const start = cursor
    cursor += slice.count
    const percentage = slice.count * 100 / total
    return {...slice, color: colors[index], start, end: cursor, percentage}
  })
  return <aside className="lxx-profile">
    <header><h4>MT Correspondence Profile</h4><small><bdi>{lemma}</bdi> · {ko ? '대응 용례' : 'Mapped occurrences'} {profile.confidentlyMappedOccurrences} / {profile.totalGreekOccurrences}</small></header>
    {total ? <div className="lxx-reverse-chart">
      <div className="lxx-reverse-pie" aria-hidden="true" style={{background: `conic-gradient(${segments.map(segment => `${segment.color} ${segment.start * 100 / total}% ${segment.end * 100 / total}%`).join(', ')})`}}/>
      <div>
        <small>{ko ? '표제어별 대응 건수 기준' : 'Share of lemma correspondences'}</small>
        <ul className="lxx-reverse-legend">{segments.slice(0,7).map(segment => <li key={segment.label}>
          <span aria-hidden="true" style={{backgroundColor: segment.color}}/><button type="button" className="catss-reference-link" aria-haspopup="dialog" onClick={event=>open(segment.label,event.currentTarget)}><bdi>{segment.label}</bdi></button>
          <small>{segment.count} · {segment.percentage.toFixed(1)}%</small>
        </li>)}</ul>
        {other > 0 && <details className="lxx-reverse-other">
          <summary>
            <span className="lxx-reverse-disclosure" aria-hidden="true"/>
            <span className="catss-reference-link">{ko ? '기타' : 'Other'}</span>
            <small>{other} · {(other*100/total).toFixed(1)}%</small>
          </summary>
          <ul className="lxx-reverse-legend">{profile.entries.slice(7).map(entry => <li key={entry.hebrewLemma}>
            <span aria-hidden="true" style={{backgroundColor:colors[7]}}/>
            <button type="button" className="catss-reference-link" aria-haspopup="dialog" onClick={event=>open(entry.hebrewLemma,event.currentTarget)}><bdi>{entry.hebrewLemma}</bdi></button>
            <small>{entry.alignedOccurrenceCount} · {(entry.alignedOccurrenceCount*100/total).toFixed(1)}%</small>
          </li>)}</ul>
        </details>}
      </div>
    </div> : <p className="muted">{ko ? '확인된 MT 대응이 없습니다.' : 'No confident MT correspondences for this lemma.'}</p>}
    {selected && anchor && createPortal(<div ref={popup}
      className={`parallel-popup anchored-relation-popup lxx-occurrence-popup${closing?' closing':''}`}
      role="dialog" tabIndex={-1} style={bounds}
      aria-label={ko ? '대응 용례' : 'Correspondence occurrences'}>
      <section>
      <header>
        <h4><bdi>{selected}</bdi>{details && <> · {details.total}</>}</h4>
        <button type="button" aria-label={ko ? '닫기' : 'Close'} onClick={()=>{close();anchor.focus({preventScroll:true})}}>×</button>
      </header>
      {detailError ? <p role="alert">{ko ? '용례를 불러오지 못했습니다.' : 'Could not load occurrences.'}</p>
        : !details ? <p role="status">{ko ? '용례 불러오는 중…' : 'Loading occurrences…'}</p>
        : <>
          {details.rows.map((row,index) => {
            const location = row.hebrewLocation ?? row.greekLocation
            const corpus = row.hebrewLocation ? 'bhs' : 'lxx'
            const reference = location?.book
              ? localizeBibleLabel(`${biblicalBookDisplayName(corpus,location.book)} ${location.chapter}:${location.verse}`,language)
              : row.mtReference ?? row.reference
            return <div key={index} className="lxx-reverse-occurrence">
              <span>{reference}</span>
              <span><bdi lang="grc">{row.greekForm}</bdi> · <bdi lang="he">{row.hebrewForm}</bdi></span>
              <span className="lxx-occurrence-actions">
                {location && onOpenInSplit && <button type="button" onClick={()=>{close();onOpenInSplit(location)}}>{ko ? 'Split에서 열기' : 'Open in Split'}</button>}
                {location && onOpenDocument && <button type="button" onClick={()=>{close();onOpenDocument(location)}}>{ko ? '열기' : 'Open'}</button>}
              </span>
            </div>
          })}
          <footer>
            <button type="button" disabled={page===1} onClick={()=>show(selected,page-1)}>{ko ? '이전' : 'Previous'}</button>
            <small>{page} / {Math.max(1,Math.ceil(details.total/pageSize))}</small>
            <button type="button" disabled={page*pageSize>=details.total} onClick={()=>show(selected,page+1)}>{ko ? '다음' : 'Next'}</button>
          </footer>
        </>}
      </section>
    </div>,document.body)}
  </aside>
}
