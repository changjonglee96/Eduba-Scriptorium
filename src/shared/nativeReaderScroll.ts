/** AppKit NSEvent phase flags. Momentum is never a new finger gesture. */
export interface NativeReaderScroll {x:number;y:number;dx:number;dy:number;phase:number;momentum:number;modifiers:number}
export const isNativeReaderScroll=(value:unknown):value is NativeReaderScroll=>{
 if(!value||typeof value!=='object')return false
 const packet=value as Record<string,unknown>
 return ['x','y','dx','dy','phase','momentum','modifiers'].every(key=>typeof packet[key]==='number'&&Number.isFinite(packet[key]))&&[packet.phase,packet.momentum].every(value=>Number.isInteger(value)&&Number(value)>=0&&Number(value)<=63)
}
export interface NativeScrollStroke {active:boolean;committed:boolean;x:number;y:number}
export const newNativeScrollStroke=():NativeScrollStroke=>({active:false,committed:false,x:0,y:0})
export function advanceNativeScroll(stroke:NativeScrollStroke,event:NativeReaderScroll,eligible:boolean):'previous'|'next'|undefined{
 if(event.phase&32)return // A finger landing is not yet a scroll gesture.
 if(event.momentum)return // Neither momentum-ended nor momentum-spikes unlock the next chapter.
 if(event.phase&1)Object.assign(stroke,{active:eligible,committed:false,x:0,y:0})
 if(event.phase&16){stroke.active=false;return}
 let direction:'previous'|'next'|undefined
 if(stroke.active&&!stroke.committed&&eligible){
  stroke.x+=event.dx;stroke.y+=Math.abs(event.dy)
  if(Math.abs(stroke.x)>=48&&Math.abs(stroke.x)>stroke.y*1.5){stroke.committed=true;direction=stroke.x>0?'next':'previous'}
 }
 if(event.phase&8)stroke.active=false
 return direction
}
