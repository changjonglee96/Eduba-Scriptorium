import {isDocumentFindShortcut} from '../../../shared/keyboardShortcuts'
import {useEffect,useRef,useState,type RefObject} from 'react'
import {createPortal} from 'react-dom'
import {buildDocumentFindIndex,findDocumentMatches,type DocumentFindIndex,type FindMatch} from './documentFind'

export function FindInDocument({rootRef,documentKey}:{rootRef:RefObject<HTMLElement|null>;documentKey:string}){
  const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[current,setCurrent]=useState(0),[matches,setMatches]=useState<FindMatch[]>([])
  const indexes=useRef(new Map<boolean,DocumentFindIndex>())
  const [revision,setRevision]=useState(0)
  // Invalidate only when the searchable DOM changes, not on every keystroke.
  useEffect(()=>{
    indexes.current.clear()
    if(!open)return
    const root=rootRef.current?.querySelector<HTMLElement>('.reader-text')
    if(!root)return
    const observer=new MutationObserver(()=>{indexes.current.clear();setRevision(value=>value+1)})
    observer.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','aria-hidden','style','class']})
    return()=>{observer.disconnect();indexes.current.clear()}
  },[open,documentKey,rootRef])
  const inputRef=useRef<HTMLInputElement>(null)
  const [highlightId]=useState(()=>({current:`document-find-${crypto.randomUUID()}`}))
  const [currentHighlightId]=useState(()=>({current:`document-find-current-${crypto.randomUUID()}`}))
  const clearHighlights=()=>{const registry=(globalThis as unknown as {CSS?:{highlights?:Map<string,unknown>}}).CSS?.highlights;registry?.delete(highlightId.current);registry?.delete(currentHighlightId.current)}
  const close=()=>{setOpen(false);setQuery('');setCurrent(0);setMatches([]);clearHighlights()}
  useEffect(()=>{setOpen(false);setQuery('');setCurrent(0);setMatches([]);clearHighlights()},[documentKey])
  useEffect(()=>{const handler=(event:KeyboardEvent)=>{const root=rootRef.current,pane=root?.closest('.workspace-pane');if(!root||root.closest('[hidden]'))return;const findable=[...document.querySelectorAll('.workspace-pane .document-reader.findable-document')].filter(item=>!item.closest('[hidden]'));const active=[...document.querySelectorAll('.workspace-pane.active-pane')].find(item=>!item.closest('[hidden]')),focused=document.activeElement?.closest('.workspace-pane');if(pane&&findable.length>1&&(active??focused)!==pane)return;if(event.key==='Escape'&&open){event.preventDefault();close();return}if(!isDocumentFindShortcut(event))return;event.preventDefault();setOpen(true);window.setTimeout(()=>inputRef.current?.focus(),0)};document.addEventListener('keydown',handler);return()=>document.removeEventListener('keydown',handler)},[open])
  useEffect(()=>{const root=rootRef.current;if(!root)return;const handler=()=>{setOpen(true);window.setTimeout(()=>inputRef.current?.focus(),0)};root.addEventListener('eduba-find-open',handler);return()=>root.removeEventListener('eduba-find-open',handler)},[rootRef])
  useEffect(()=>{if(!open)return;const dismiss=(event:PointerEvent)=>{const target=event.target as Element;if(!target.closest('.find-in-document,.reader-toolbar,.reader-sticky-controls'))close()};document.addEventListener('pointerdown',dismiss);return()=>document.removeEventListener('pointerdown',dismiss)},[open])
  useEffect(()=>{
    clearHighlights();if(!open||!query){setMatches([]);setCurrent(0);return}
    const root=rootRef.current?.querySelector<HTMLElement>('.reader-text');if(!root)return
    const letters=[...query].filter(character=>/\p{Letter}/u.test(character)),latinCaseInsensitive=letters.length>0&&letters.every(character=>/\p{Script=Latin}/u.test(character))
    let index=indexes.current.get(latinCaseInsensitive)
    if(!index){index=buildDocumentFindIndex(root,latinCaseInsensitive);indexes.current.set(latinCaseInsensitive,index)}
    const found=findDocumentMatches(index,query,latinCaseInsensitive)
    setMatches(found);setCurrent(value=>found.length?Math.min(value,found.length-1):0)
  },[open,query,documentKey,revision])
  useEffect(()=>{
    clearHighlights();if(!open||!matches.length)return
    const HighlightCtor=(globalThis as unknown as {Highlight?:new(...ranges:Range[])=>unknown}).Highlight,registry=(globalThis as unknown as {CSS?:{highlights?:Map<string,unknown>}}).CSS?.highlights;if(!HighlightCtor||!registry)return
    const ranges=matches.map(match=>{const range=document.createRange();range.setStart(match.start.node,match.start.start);range.setEnd(match.end.node,match.end.end);return range}),active=ranges[current]
    registry.set(highlightId.current,new HighlightCtor(...ranges.filter((_range,index)=>index!==current)));if(active){registry.set(currentHighlightId.current,new HighlightCtor(active));active.startContainer.parentElement?.scrollIntoView({block:'center',inline:'nearest'})}
    return clearHighlights
  },[open,matches,current])
  useEffect(()=>()=>clearHighlights(),[])
  const move=(delta:number)=>setCurrent(value=>matches.length?(value+delta+matches.length)%matches.length:0)
  if(!open)return null
  const control=open?<div className="find-in-document" role="search" aria-label="Find in document"><input ref={inputRef} aria-label="Find text in current document" value={query} onChange={event=>{setQuery(event.target.value);setCurrent(0)}} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();move(event.shiftKey?-1:1)}else if(event.key==='Escape'){event.preventDefault();close()}}}/><span>{matches.length?current+1:0} / {matches.length}</span><button aria-label="Previous match" onClick={()=>move(-1)}>↑</button><button aria-label="Next match" onClick={()=>move(1)}>↓</button><button aria-label="Close find in document" onClick={close}>×</button><style>{`::highlight(${highlightId.current}){background:#f5df86;color:inherit}::highlight(${currentHighlightId.current}){background:#f0a830;color:#151515}`}</style></div>:null
  const portalTarget=rootRef.current?.querySelector<HTMLElement>('.find-in-document-slot')
  return control&&portalTarget?createPortal(control,portalTarget):control
}
