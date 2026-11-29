import {advanceNativeScroll,isNativeReaderScroll,newNativeScrollStroke} from '../../../shared/nativeReaderScroll'
import {useEffect,useLayoutEffect,useRef,type RefObject} from 'react'
import type {DocumentLocation} from '../../../shared/types'

type Direction='previous'|'next'
const interactive='input,textarea,select,button,a,[contenteditable]:not([contenteditable="false"]),[role="slider"],[role="menu"],[role="dialog"],.reader-word-detail,.word-detail,.annotation-menu,.annotation-editor'
export function readerNavigationBlocked(root:HTMLElement,target:EventTarget|null,keyboard=false,allowTextSelection=false){
  if(root.closest('[hidden],[inert],[aria-hidden="true"]'))return true
  const pane=root.closest('.workspace-pane')
  if(keyboard&&pane&&!pane.classList.contains('active-pane'))return true
  if(target instanceof Element&&target.closest(interactive))return true
  if([...document.querySelectorAll('[aria-modal="true"],.annotation-menu,.annotation-editor')].some(node=>!node.closest('[hidden],[inert],[aria-hidden="true"]')))return true
  return !allowTextSelection&&Boolean(window.getSelection()?.toString())
}
export function horizontalScrollOwnsGesture(target:Element,body:HTMLElement){
  for(let node:Element|null=target;node&&node!==body;node=node.parentElement){
    if(node instanceof HTMLElement&&node.scrollWidth>node.clientWidth+2&&/auto|scroll/.test(getComputedStyle(node).overflowX))return true
  }
  return false
}

export function useReaderPageNavigation(rootRef:RefObject<HTMLElement|null>,key:string,previous:DocumentLocation|undefined,next:DocumentLocation|undefined,onNavigate:(location:DocumentLocation)=>void){
  const latest=useRef({key,previous,next,onNavigate});latest.current={key,previous,next,onNavigate}
  const pending=useRef<{key:string;timer:number}|null>(null)
  const wheel=useRef({x:0,y:0,last:-Infinity,timer:0,committed:false})
  const clear=()=>{if(pending.current){clearTimeout(pending.current.timer);pending.current=null}}
  useLayoutEffect(()=>{if(pending.current&&pending.current.key!==key)clear()},[key])
  useEffect(()=>{
    const root=rootRef.current;if(!root)return
    // Include the reading pane's padding and document margins, not just .reader-text.
    const host=root.closest<HTMLElement>('.workspace-pane-scroll')??root
    const resetWheel=()=>{wheel.current.x=0;wheel.current.y=0;clearTimeout(wheel.current.timer)}
    const go=(direction:Direction)=>{
      const current=latest.current,location=current[direction]
      if(!location||pending.current)return false
      resetWheel()
      pending.current={key:current.key,timer:window.setTimeout(clear,5000)}
      try{current.onNavigate({...location,selectToken:false})}catch(error){clear();throw error}
      return true
    }
    const keydown=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||event.repeat||event.isComposing||event.shiftKey)return
      // Mouse utilities on macOS often emit navigation keys instead of DOM mouse buttons.
      let direction:Direction|undefined
      if(!event.metaKey&&!event.ctrlKey&&!event.altKey){
        if(event.key==='ArrowLeft'||event.key==='BrowserBack')direction='previous'
        if(event.key==='ArrowRight'||event.key==='BrowserForward')direction='next'
      }else if(event.altKey&&!event.ctrlKey&&!event.metaKey){
        if(event.key==='ArrowLeft')direction='previous'
        if(event.key==='ArrowRight')direction='next'
      }else if(event.metaKey&&!event.ctrlKey&&!event.altKey){
        if(event.key==='[')direction='previous'
        if(event.key===']')direction='next'
      }
      if(!direction||readerNavigationBlocked(root,event.target,true))return
      if(latest.current[direction]&&(pending.current||go(direction)))event.preventDefault()
    }
    const pressed=new Set<number>()
    let lastMouseNavigation=-Infinity
    const mouse=(event:MouseEvent)=>{
      if(event.button!==3&&event.button!==4)return
      if(readerNavigationBlocked(root,event.target)||!(event.target instanceof Node)||!host.contains(event.target))return
      event.preventDefault();event.stopPropagation()
      const down=event.type==='pointerdown'||event.type==='mousedown'
      if(down&&pressed.has(event.button))return
      if(down)pressed.add(event.button)
      else if(event.type==='mouseup'||event.type==='pointerup'){
        const handledDown=pressed.delete(event.button)
        if(handledDown){lastMouseNavigation=performance.now();return}
      }
      // pointerdown/mousedown/mouseup/auxclick can all describe one physical click.
      const now=performance.now()
      if(now-lastMouseNavigation<500)return
      if(go(event.button===3?'previous':'next'))lastMouseNavigation=now
    }
    const nativeCommand=(event:Event)=>{
      const direction=(event as CustomEvent<string>).detail
      if(direction!=='previous'&&direction!=='next')return
      if(readerNavigationBlocked(root,document.activeElement,true))return
      if(performance.now()-lastMouseNavigation<500)return
      if(go(direction))lastMouseNavigation=performance.now()
    }
    const nativeStroke=newNativeScrollStroke()
    const scroll=(event:WheelEvent,targetOverride?:Element,nativeLegacy=false)=>{
      // A zero-horizontal momentum tail still belongs to the current gesture.
      if(event.deltaX===0){if(wheel.current.committed)wheel.current.last=performance.now();return}
      const target=targetOverride??event.target
      if(!(target instanceof Element)||!host.contains(target)||readerNavigationBlocked(root,target,false,true)||target.closest('.reader-toolbar,.reader-sticky-controls,.library-navigation-bar')||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||horizontalScrollOwnsGesture(target,host))return
      if(document.documentElement.hasAttribute('data-native-reader-scroll')&&!nativeLegacy){if(Math.abs(event.deltaX)>Math.abs(event.deltaY))event.preventDefault();return}
      const state=wheel.current,now=performance.now()
      const scale=event.deltaMode===1?16:event.deltaMode===2?host.clientWidth:1
      const dx=event.deltaX*scale
      // DOM wheel has no reliable native finger/momentum phase. Keep one latch for
      // the whole event stream; never infer a second stroke from a spike or sign change.
      // The next stroke starts after a quiet gap, not after a cooldown from navigation.
      if(now-state.last>240){state.x=0;state.y=0;state.committed=false}
      state.last=now
      if(state.committed){event.preventDefault();return}
      if(pending.current){if(Math.abs(event.deltaX)>Math.abs(event.deltaY))event.preventDefault();return}
      state.x+=dx;state.y+=Math.abs(event.deltaY*scale)
      if(Math.abs(state.x)<12||Math.abs(state.x)<state.y*1.5)return
      const direction=state.x>0?'next':'previous'
      if(!latest.current[direction]){resetWheel();return}
      event.preventDefault()
      clearTimeout(state.timer)
      // Magic Mouse may keep sending momentum for a long time. Commit in the wheel
      // event itself: waiting for silence can postpone navigation until a click stops it.
      if(Math.abs(state.x)>=48){
        if(go(direction))state.committed=true
        return
      }
      state.timer=window.setTimeout(resetWheel,100)
    }
    const nativeScroll=(event:Event)=>{
      const packet=(event as CustomEvent<unknown>).detail
      if(!isNativeReaderScroll(packet))return
      const target=document.elementFromPoint(packet.x,packet.y)
      const modifiers=packet.modifiers&((1<<17)|(1<<18)|(1<<19)|(1<<20))
      const eligible=Boolean(target&&host.contains(target)&&!modifiers&&!readerNavigationBlocked(root,target,false,true)&&!target.closest('.reader-toolbar,.reader-sticky-controls,.library-navigation-bar')&&!horizontalScrollOwnsGesture(target,host))
      if(!packet.phase&&!packet.momentum){
        if(eligible&&target)scroll(new WheelEvent('wheel',{deltaX:packet.dx,deltaY:packet.dy}),target,true)
        return
      }
      const direction=advanceNativeScroll(nativeStroke,packet,eligible)
      if(direction)go(direction)
    }
    const interrupt=()=>{resetWheel();wheel.current.committed=false;wheel.current.last=-Infinity;nativeStroke.active=false;nativeStroke.committed=false;pressed.clear();clear()}
    const mouseEvents=['pointerdown','mousedown','pointerup','mouseup','auxclick'] as const
    document.addEventListener('keydown',keydown)
    window.addEventListener('eduba:reader-page-command',nativeCommand)
    window.addEventListener('eduba:native-reader-scroll',nativeScroll)
    mouseEvents.forEach(type=>host.addEventListener(type,mouse,true))
    host.addEventListener('wheel',scroll,{passive:false})
    window.addEventListener('resize',interrupt);window.addEventListener('blur',interrupt)
    return()=>{interrupt();document.removeEventListener('keydown',keydown);window.removeEventListener('eduba:reader-page-command',nativeCommand);window.removeEventListener('eduba:native-reader-scroll',nativeScroll);mouseEvents.forEach(type=>host.removeEventListener(type,mouse,true));host.removeEventListener('wheel',scroll);window.removeEventListener('resize',interrupt);window.removeEventListener('blur',interrupt)}
  },[rootRef])
}
