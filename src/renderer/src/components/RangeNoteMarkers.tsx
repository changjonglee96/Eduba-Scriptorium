import {useLayoutEffect,useState,type RefObject} from 'react'
import type {AnnotationTarget,UserAnnotation} from '../../../shared/annotations'
import {annotationId} from '../../../shared/annotations'
import {annotationDomRanges,annotationRangeIndex} from './annotationRanges'
import {NoteIcon} from './NoteIcon'

/** Positioned outside the text: note chrome never changes saved text offsets or line wrapping. */
export function RangeNoteMarkers({reader,notes,onOpen,language}:{reader:RefObject<HTMLElement|null>;notes:UserAnnotation[];onOpen(target:AnnotationTarget,anchor:HTMLElement):void;language:'ko'|'en'}){
  const [positions,setPositions]=useState<Array<{note:UserAnnotation;left:number;top:number}>>([])
  useLayoutEffect(()=>{
    const host=reader.current,text=host?.querySelector('.reader-text')
    if(!host||!text||!notes.length){setPositions(previous=>previous.length?[]:previous);return}
    let frame=0
    const measure=()=>{
      frame=0
      if(host.closest('[hidden]'))return
      const origin=host.getBoundingClientRect(),next:Array<{note:UserAnnotation;left:number;top:number}>=[],index=annotationRangeIndex(text)
      for(const note of notes){
        if(!note.range)continue
        const ranges=annotationDomRanges(text,note.range,index),range=ranges.at(-1)?.cloneRange()
        if(!range||typeof range.getClientRects!=='function')continue
        // Measure the final selected glyph, including RTL and wrapped selections.
        if(range.endContainer.nodeType===Node.TEXT_NODE&&range.endOffset>0)range.setStart(range.endContainer,range.endOffset-1)
        const rect=[...range.getClientRects()].filter(r=>r.width||r.height).at(-1)
        if(rect)next.push({note,left:rect.left+rect.width/2-origin.left,top:rect.top-origin.top})
      }
      setPositions(previous=>previous.length===next.length&&previous.every((p,i)=>p.note===next[i].note&&Math.abs(p.left-next[i].left)<.5&&Math.abs(p.top-next[i].top)<.5)?previous:next)
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)}
    measure()
    const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule)
    resize?.observe(host);resize?.observe(text);document.fonts?.addEventListener('loadingdone',schedule)
    const mutation=new MutationObserver(schedule);mutation.observe(text,{childList:true,subtree:true,characterData:true})
    return()=>{document.fonts?.removeEventListener('loadingdone',schedule);resize?.disconnect();mutation.disconnect();if(frame)cancelAnimationFrame(frame)}
  },[reader,notes])
  return <div className="range-note-markers">{positions.map(({note,left,top})=><button key={annotationId(note)} type="button" className="annotation-note-trigger range-note-marker" style={{left,top}} aria-label={language==='ko'?`${note.range?.quote} 노트 열기`:`Open note for ${note.range?.quote}`} data-note-edition={note.range?.editionId??'source'} onMouseDown={event=>event.preventDefault()} onClick={event=>{event.stopPropagation();onOpen(note,event.currentTarget)}}><NoteIcon/></button>)}</div>
}
