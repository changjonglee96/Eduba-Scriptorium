import {flushSync} from 'react-dom'
import {useLayoutEffect,useRef,useState,type CSSProperties} from 'react'
export type WorkspaceTab={id:string;number:number}

/** Widths depend only on the header slot, never on the animated children. */
export function workspaceTabGeometry(available:number,count:number){
  const width=Math.max(0,available),n=Math.max(1,count)
  const perTab=(width-6)/n
  const compactWidth=Math.max(0,(width-6)/(n+.5))
  // Switch before compact labels would become number-only, not at a viewport breakpoint.
  const mode=perTab>=112?'full':compactWidth>=64?'compact':'stack'
  if(mode==='full')return {mode,activeWidth:Math.min(150,perTab),inactiveWidth:Math.min(150,perTab),overlap:0,gap:0}
  if(mode==='compact'){
    const unit=compactWidth
    return {mode,activeWidth:unit*1.5,inactiveWidth:unit,overlap:0,gap:0}
  }
  // Joined tabs gradually overlap once there is insufficient room for titles.
  // Keep useful-sized faces rather than snapping to a separate card design.
  const threshold=6+64*(n+.5)
  const desired=64+12*Math.min(1,Math.max(0,(threshold-width)/120))
  const maxOverlap=Math.min(desired*.6,width/n*.8)
  const unit=Math.max(0,Math.min(desired,(width-6+(n-1)*maxOverlap)/(n+.5)))
  const spacing=n>1?(width-6-unit*(n+.5))/(n-1):0
  return {mode,activeWidth:unit*1.5,inactiveWidth:unit,overlap:Math.max(0,-spacing),gap:Math.max(0,spacing)}
}

/** Presentation only: workspace state and navigation live in App. */
export function WorkspaceTabStrip({tabs,active,labels,titles,entering,closing,onSelect,onClose,onAdd}:{
  tabs:WorkspaceTab[];active:string;labels:boolean;titles:Record<string,string>;
  entering:string[];closing:string|null;onSelect(id:string):void;onClose(id:string):void;onAdd():void
}){
  const root=useRef<HTMLDivElement>(null),[available,setAvailable]=useState(0),[motionReady,setMotionReady]=useState(false)
  useLayoutEffect(()=>{
    const element=root.current;if(!element)return
    // A newly mounted workspace must not animate from a default/full size.
    // Count changes likewise settle immediately; only the new card fades in.
    setMotionReady(false)
    const measure = () => {
      const style = getComputedStyle(element)
      return Math.max(0, element.clientWidth - parseFloat(style.paddingLeft || '0') -
        parseFloat(style.paddingRight || '0') - (tabs.length < 5 ? 40 : 0))
    }
    let measured = measure()
    setAvailable(measured)
    let readyFrame = 0
    const resumeMotion = () => {
      cancelAnimationFrame(readyFrame)
      readyFrame = requestAnimationFrame(() => {
        readyFrame = requestAnimationFrame(() => setMotionReady(true))
      })
    }
    const resize = () => {
      const next = measure()
      if (next === measured) return
      measured = next
      // ResizeObserver runs before paint. Commit the new geometry here so
      // the plus button does not follow a second, animated tab-width change.
      flushSync(() => {
        setMotionReady(false)
        setAvailable(next)
      })
      resumeMotion()
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    if (observer) observer.observe(element)
    else window.addEventListener('resize', resize)
    resumeMotion()
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', resize)
      cancelAnimationFrame(readyFrame)
    }
  },[tabs.length])
  const geometry=workspaceTabGeometry(available,tabs.length)
  const listStyle={'--tab-gap':`${geometry.gap}px`,'--tab-overlap':`${geometry.overlap}px`} as CSSProperties
  return <div ref={root} className="workspace-tabs" data-tab-layout={geometry.mode} data-tab-motion={motionReady?'ready':'settling'} role="tablist" aria-label="Workspace tabs">
    <div className="workspace-tab-list" style={listStyle} hidden={!labels}>
      {labels&&tabs.map(tab=>{
        const title=titles[tab.id]??'Local Search'
        const selected=active===tab.id,width=selected?geometry.activeWidth:geometry.inactiveWidth
        return <div className={`workspace-tab-button${entering.includes(tab.id)?' tab-entering':''}${closing===tab.id?' tab-closing':''}`} style={{'--tab-width':`${width}px`} as CSSProperties} key={tab.id}>
          <button type="button" role="tab" data-tab-id={tab.id} title={title} aria-label={title} aria-selected={active===tab.id} onClick={()=>onSelect(tab.id)}>
            <span className="workspace-tab-title">{title}</span>
          </button>
          <button type="button" className="workspace-tab-close" aria-label={`Close tab ${tab.number}`} onClick={()=>onClose(tab.id)}>×</button>
        </div>
      })}
    </div>
    {tabs.length<5&&<button type="button" className="workspace-tab-add topbar-tool-button" aria-label="New tab" title="New tab (Cmd+T)" onClick={onAdd}><svg className="topbar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>}
  </div>
}
