import {useEffect,useRef,useState} from 'react'
import {corpusById} from '../../../shared/corpusRegistry'
import type {CorpusId,DocumentLocation,DocumentReaderData,UiLanguage} from '../../../shared/types'
import {readPreference,writePreference} from '../preferences'

type Recent=Pick<DocumentReaderData,'title'|'location'>
const storageKey=(root:string)=>'eduba-library-history-v1:'+root
const chapterBooks=new Set(['bhs','lxx','nt','aleppo','sp','syriac','targum','mishnah'])
function identity({location:l}:Recent){
  const doc=l.documentOccurrenceId??l.documentId??l.tablet??l.workId??l.book??l.contextUnitId
  return JSON.stringify([l.corpusId,String(doc),l.editionId,l.book,chapterBooks.has(l.corpusId)?String(l.chapter??''):''])
}

export function recentDocuments(root:string):Recent[]{
  try{
    const rows=JSON.parse(readPreference(storageKey(root))??'[]')
    return Array.isArray(rows)?rows.filter(row=>typeof row?.title==='string'&&row.location?.contextUnitId!=null&&corpusById(row.location.corpusId)).slice(0,10):[]
  }catch{return []}
}

export function rememberDocument(root:string,{title,location}:Recent){
  const {selectToken,...target}=location
  const item={title,location:target}
  const rest=recentDocuments(root).filter(row=>identity(row)!==identity(item))
  writePreference(storageKey(root),JSON.stringify([item,...rest.slice(0,9)]))
}

export function LibraryHistory({researchRoot,language,label,onOpen,onShow}:{
  researchRoot:string;language:UiLanguage;label:(id:CorpusId,title:string)=>string
  onOpen:(location:DocumentLocation)=>void;onShow:()=>void
}){
  const [rows,setRows]=useState<Recent[]|null>(null)
  const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null)
  const name=language==='ko'?'기록':'History'
  useEffect(()=>{
    if(!rows)return
    const outside=(event:Event)=>{
      const node=event.target as Node
      if(!trigger.current?.contains(node)&&!panel.current?.contains(node))setRows(null)
    }
    const escape=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){setRows(null);trigger.current?.focus()}
    }
    document.addEventListener('pointerdown',outside)
    document.addEventListener('focusin',outside)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',outside)
      document.removeEventListener('focusin',outside)
      document.removeEventListener('keydown',escape)
    }
  },[rows])
  return <>
    <button type="button" ref={trigger} aria-expanded={!!rows} onClick={()=>{
      if(rows)setRows(null)
      else{onShow();setRows(recentDocuments(researchRoot))}
    }}>{name}</button>
    {rows&&<div ref={panel} role="group" aria-label={name} className="library-suggestions all-corpora">
      {!rows.length&&<p style={{padding:'0 12px'}}>{language==='ko'?'최근에 본 문헌이 없습니다.':'No recently viewed documents.'}</p>}
      {rows.map(row=>{
        const {corpusId,chapter,verse}=row.location
        const reference=chapterBooks.has(corpusId)&&chapter!=null?' '+chapter+(verse!=null?':'+verse:''):''
        return <button type="button" key={identity(row)} onClick={()=>{setRows(null);onOpen(row.location)}}>
          <small className="finder-corpus-label">{corpusById(corpusId)?.label}</small>
          <span dir="auto">{label(corpusId,row.title)}{reference}</span>
        </button>
      })}
    </div>}
  </>
}
