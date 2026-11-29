import {useLayoutEffect,type RefObject} from 'react'

export const READER_VIEWPORT_WILL_CHANGE='reader-viewport-will-change'
export interface ReaderViewportAnchor {element:HTMLElement;offset:number}
function boundary(reader:HTMLElement,pane:HTMLElement){
  return Math.max(pane.getBoundingClientRect().top,reader.querySelector('.reader-sticky-controls')?.getBoundingClientRect().bottom??pane.getBoundingClientRect().top)
}
/** Snapshot source identity + its offset below sticky controls, not a scrollTop invalidated by reflow. */
export function captureReaderViewportAnchor(reader:HTMLElement,pane:HTMLElement):ReaderViewportAnchor|null{
  if(reader.closest('[hidden]'))return null
  const top=boundary(reader,pane),sources=reader.querySelectorAll<HTMLElement>('.reader-unit .source-context'),lines=sources.length?sources:reader.querySelectorAll<HTMLElement>('.reader-unit .parallel-translation')
  // Source rows are vertically ordered; avoid measuring every verse on each scroll.
  let lo=0,hi=lines.length
  while(lo<hi){const mid=(lo+hi)>>>1;if(lines[mid].getBoundingClientRect().bottom>top+2)hi=mid;else lo=mid+1}
  const element=lines[lo]
  return element?{element,offset:element.getBoundingClientRect().top-top}:null
}
export function restoreReaderViewportAnchor(reader:HTMLElement,pane:HTMLElement,anchor:ReaderViewportAnchor){
  if(!anchor.element.isConnected||!reader.contains(anchor.element)||reader.closest('[hidden]'))return false
  const delta=anchor.element.getBoundingClientRect().top-boundary(reader,pane)-anchor.offset
  if(Math.abs(delta)>.5)pane.scrollTop+=delta
  return true
}
/** Covers toolbar/popup/search Split entry, close, divider, sidebar and window resize for either Reader origin. */
export function useReaderViewportAnchor(ref:RefObject<HTMLElement|null>,documentKey:string){
  useLayoutEffect(()=>{
    const reader=ref.current,pane=reader?.closest<HTMLElement>('.workspace-pane-scroll')
    if(!reader||!pane||typeof ResizeObserver==='undefined')return
    let anchor=captureReaderViewportAnchor(reader,pane),pending:ReaderViewportAnchor|null=null
    let width=pane.clientWidth,frame=0,scrollFrame=0,stable=0,lastHeight=0,attempts=0
    const capture=()=>{if(!pending)anchor=captureReaderViewportAnchor(reader,pane)}
    const settle=()=>{
      frame=0
      if(!pending||!restoreReaderViewportAnchor(reader,pane,pending)){pending=null;return}
      const height=reader.getBoundingClientRect().height
      stable=height===lastHeight?stable+1:0;lastHeight=height
      if(stable>=2||++attempts>=12){pending=null;capture();return}
      frame=requestAnimationFrame(settle)
    }
    const resize=new ResizeObserver(()=>{
      const next=pane.clientWidth
      if(next===0)return // Hidden Split/tab panes must not overwrite the last visible snapshot.
      if(next!==width){width=next;pending=pending??anchor;stable=0;attempts=0}
      if(pending){restoreReaderViewportAnchor(reader,pane,pending);if(!frame)frame=requestAnimationFrame(settle)}
      else capture()
    })
    const scroll=()=>{if(pending||scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;capture()})}
    // Never fight intentional user scrolling while a resize is settling.
    const input=()=>{pending=null;if(frame)cancelAnimationFrame(frame);frame=0;capture()}
    const prepare=(event:Event)=>{const scope=event.target;if(!(scope instanceof Element)||!scope.contains(reader)||reader.closest('[hidden]'))return;if(scrollFrame)cancelAnimationFrame(scrollFrame);scrollFrame=0;anchor=captureReaderViewportAnchor(reader,pane);pending=anchor;stable=0;attempts=0}
    window.addEventListener(READER_VIEWPORT_WILL_CHANGE,prepare)
    resize.observe(pane);resize.observe(reader)
    pane.addEventListener('scroll',scroll,{passive:true})
    const inputs=['wheel','touchstart','keydown','pointerdown'] as const
    for(const name of inputs)pane.addEventListener(name,input,{passive:true})
    return()=>{window.removeEventListener(READER_VIEWPORT_WILL_CHANGE,prepare);resize.disconnect();pane.removeEventListener('scroll',scroll);for(const name of inputs)pane.removeEventListener(name,input);if(frame)cancelAnimationFrame(frame);if(scrollFrame)cancelAnimationFrame(scrollFrame)}
  },[ref,documentKey])
}
