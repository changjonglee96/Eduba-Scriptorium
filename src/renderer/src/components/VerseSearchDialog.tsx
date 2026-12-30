import {useEffect,useRef,useState} from 'react'
import type {DocumentLocation,UiLanguage} from '../../../shared/types'
import type {VerseSearchCorpus,VerseSearchHit,VerseSearchRequest} from '../../../shared/verseSearch'
import {parallelLabel} from '../../../shared/parallels'
import './parallels.css'

/** A narrower search than "all of the corpus": the open book, or the open chapter/document. */
export interface VerseSearchScope{key:string;label:string;request:Partial<VerseSearchRequest>}

const PAGE=50
const hitLabel=(hit:VerseSearchHit,corpusId:VerseSearchCorpus,language:UiLanguage)=>hit.book&&hit.chapter!==undefined&&hit.verse!==undefined?parallelLabel({corpusId:corpusId==='nt'?'nt':'bhs',book:hit.book,chapter:hit.chapter,verse:hit.verse},language):hit.title??''

function marked(text:string,query:string,dss:boolean){
  // DSS: restoration brackets dropped and the unrecoverable placeholder shown as …, as in the Reader
  const plain=dss?text.replace(/\[(?:no recoverable text|복원할 수 없는 본문)\]/g,'…').replace(/[[\]]/g,''):text,needle=query.replace(/\s+/g,'')
  if(!needle)return plain
  // match ignoring spaces, as the search does
  const chars=[...plain],compact:number[]=[]
  chars.forEach((char,index)=>{if(!/\s/.test(char))compact.push(index)})
  const joined=compact.map(index=>chars[index]).join('').toLocaleLowerCase(),at=joined.indexOf(needle.toLocaleLowerCase())
  if(at<0)return plain
  const start=compact[at],end=compact[at+needle.length-1]+1
  return <>{chars.slice(0,start).join('')}<mark>{chars.slice(start,end).join('')}</mark>{chars.slice(end).join('')}</>
}

export function VerseSearchDialog({corpusId,corpusLabel,language,scopes,onOpen,onClose}:{corpusId:VerseSearchCorpus;corpusLabel:string;language:UiLanguage;scopes:VerseSearchScope[];onOpen(location:DocumentLocation):void;onClose():void}){
  const ko=language==='ko'
  const [query,setQuery]=useState(''),[scope,setScope]=useState(()=>scopes[0]?.key??'all'),[page,setPage]=useState(1)
  const [result,setResult]=useState<{hits:VerseSearchHit[];total:number;error?:string}|null>(null),[loading,setLoading]=useState(false)
  const input=useRef<HTMLInputElement>(null),request=useRef(0)
  // Paging and highlighting use the query the shown results were searched with, not text typed since.
  const [searched,setSearched]=useState('')
  useEffect(()=>{input.current?.focus()},[])
  useEffect(()=>{const close=(event:KeyboardEvent)=>{if(event.key==='Escape')onClose()};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[onClose])
  const run=(nextPage=1,value=query.trim())=>{
    if(!value){setResult(null);return}
    const id=++request.current,extra=scopes.find(item=>item.key===scope)?.request??{}
    setLoading(true);setPage(nextPage)
    void window.ancientSources.searchVerseTranslations({corpusId,query:value,page:nextPage,pageSize:PAGE,...extra}).then(found=>{if(id===request.current){setResult(found);setSearched(value)}},error=>{if(id===request.current)setResult({hits:[],total:0,error:String(error)})}).finally(()=>{if(id===request.current)setLoading(false)})
  }
  const changeScope=(key:string)=>{request.current++;setLoading(false);setScope(key);setResult(null);setPage(1)}
  const scopeOptions=[{key:'all',label:ko?`${corpusLabel} 전체`:`All of ${corpusLabel}`},...scopes]
  const pages=result?Math.max(1,Math.ceil(result.total/PAGE)):1
  return <div className="parallel-link-dialog verse-search-dialog" role="dialog" aria-label={ko?'구절 검색':'Verse search'}>
    <header><h2>{ko?'구절 검색':'Verse search'} <small className="parallel-link-source">{corpusLabel}</small></h2><button type="button" aria-label={ko?'닫기':'Close'} onClick={onClose}>×</button></header>
    <p className="verse-search-note">{corpusId==='egyptian'?(ko?'영어·한국어 번역과 원본 DB의 독일어 번역에서 단어를 찾습니다. 원문은 검색하지 않습니다.':'Searches the English and Korean translations and the original German translations, not the source text.'):corpusId==='oracc'?(ko?'Oracc 일반 번역을 검색합니다. 언어 표시는 원본 DB 분류를 따릅니다.':'Searches Oracc translations. Language labels follow the source database.'):corpusId==='classical_greek'?(ko?'영어 번역에서 단어를 찾습니다.':'Searches the English translations.'):(ko?'영어·한국어 번역에서만 단어를 찾습니다. 원문은 검색하지 않습니다.':'Searches the English and Korean translations only, not the source text.')}</p>
    <form className="verse-search-row" onSubmit={event=>{event.preventDefault();run(1)}}>
      <input ref={input} value={query} onChange={event=>setQuery(event.target.value)} placeholder={corpusId==='egyptian'?(ko?'영어/한국어/독일어 번역 검색':'English/Korean/German translation search'):corpusId==='oracc'?(ko?'영어/독일어 번역 검색':'English/German translation search'):corpusId==='classical_greek'?(ko?'영어 번역 검색':'English translation search'):(ko?'영어/한국어 번역만 검색할 수 있습니다':'English/Korean translations only')} aria-label={ko?'번역 단어':'Translation word'}/>
      <div className="verse-search-scope" role="radiogroup" aria-label={ko?'검색 범위':'Search scope'}>{scopeOptions.map(item=><button type="button" role="radio" aria-checked={scope===item.key} className={scope===item.key?'selected':''} key={item.key} onClick={()=>changeScope(item.key)}>{item.label}</button>)}</div>
      <button type="submit" className="primary" disabled={loading||!query.trim()}>{loading?(ko?'검색 중…':'Searching…'):(ko?'검색':'Search')}</button>
    </form>
    <div className="parallel-link-browser verse-search-results">
      {!result?<p className="parallel-link-empty">{ko?'검색어를 입력하세요.':'Type a word to search.'}</p>:result.error?<p className="parallel-link-empty" role="alert">{result.error}</p>:result.hits.length===0?<p className="parallel-link-empty">{ko?'일치하는 구절이 없습니다.':'No matching verse.'}</p>:<>
        <p className="verse-search-count">{ko?`${result.total}건`:`${result.total} results`}</p>
        <ul className="parallel-link-results">{result.hits.map(hit=><li key={hit.key}><button type="button" onClick={()=>onOpen(hit.location)}><em>{hitLabel(hit,corpusId,language)}</em><span className="verse-search-text" lang={hit.language}>{marked(hit.text,searched,corpusId==='dss')}</span></button></li>)}</ul>
      </>}
    </div>
    {result&&pages>1&&<nav className="verse-search-pages"><button type="button" disabled={page<=1||loading} onClick={()=>run(page-1,searched)}>←</button><span>{page} / {pages}</span><button type="button" disabled={page>=pages||loading} onClick={()=>run(page+1,searched)}>→</button></nav>}
  </div>
}
