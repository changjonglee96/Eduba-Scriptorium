import {readPreference} from '../preferences'
import { useEffect, useRef } from 'react'
export const LIBRARY_FONT_SCALES=[80,90,100,110,125,150] as const
export type LibraryFontScale=(typeof LIBRARY_FONT_SCALES)[number]
export const normalizeLibraryFontScale=(value:unknown):LibraryFontScale=>LIBRARY_FONT_SCALES.includes(Number(value) as LibraryFontScale)?Number(value) as LibraryFontScale:100
export const stepLibraryFontScale=(value:unknown,direction:-1|1):LibraryFontScale=>{
  const current=normalizeLibraryFontScale(value),index=LIBRARY_FONT_SCALES.indexOf(current)
  return LIBRARY_FONT_SCALES[Math.min(LIBRARY_FONT_SCALES.length-1,Math.max(0,index+direction))]
}
export const loadLibraryFontScale=():LibraryFontScale=>normalizeLibraryFontScale(readPreference('ancient-corpus-library-library-font-scale'))
export const LIBRARY_READING_WIDTH_MIN=420
export const LIBRARY_READING_WIDTH_MAX=1280
export const LIBRARY_READING_WIDTH_DEFAULT=LIBRARY_READING_WIDTH_MAX
export const normalizeLibraryReadingWidth=(value:unknown)=>{
  const numeric=value===null||value===undefined||value===''?Number.NaN:Number(value)
  return Math.min(LIBRARY_READING_WIDTH_MAX,Math.max(LIBRARY_READING_WIDTH_MIN,Number.isFinite(numeric)?Math.round(numeric):LIBRARY_READING_WIDTH_DEFAULT))
}
export const libraryReadingWidthFromPointer=(clientX:number,trackLeft:number,trackWidth:number)=>{
  if(!Number.isFinite(trackWidth)||trackWidth<=0)return LIBRARY_READING_WIDTH_DEFAULT
  const ratio=Math.min(1,Math.max(0,(clientX-trackLeft)/trackWidth))
  return normalizeLibraryReadingWidth(LIBRARY_READING_WIDTH_MAX-ratio*(LIBRARY_READING_WIDTH_MAX-LIBRARY_READING_WIDTH_MIN))
}
export const loadLibraryReadingWidth=()=>normalizeLibraryReadingWidth(readPreference('ancient-corpus-library-library-reading-width'))


export function LibraryFontControl({scale,onChange}:{scale?:LibraryFontScale;onChange?:(value:LibraryFontScale)=>void}){
  return scale!==undefined&&onChange?<div className="library-font-control" role="group" aria-label="Library source text size"><button type="button" aria-label="Decrease Library source text size" disabled={scale===LIBRARY_FONT_SCALES[0]} onClick={()=>onChange(stepLibraryFontScale(scale,-1))}>A−</button><button type="button" aria-label="Reset Library source text size to 100%" title="Reset to 100%" onClick={()=>onChange(100)}>{scale}%</button><button type="button" aria-label="Increase Library source text size" disabled={scale===LIBRARY_FONT_SCALES.at(-1)} onClick={()=>onChange(stepLibraryFontScale(scale,1))}>A+</button></div>:null
}

export function LibraryReadingWidthSlider({width,onChange}:{width?:number;onChange?:(value:number)=>void}){
  const track=useRef<HTMLDivElement>(null),drag=useRef(false)
  const updateFromPointer=(clientX:number)=>{const bounds=track.current?.getBoundingClientRect();if(bounds&&bounds.width>0)onChange?.(libraryReadingWidthFromPointer(clientX,bounds.left,bounds.width))}
  useEffect(()=>{if(!onChange)return;const move=(event:MouseEvent)=>{if(drag.current)updateFromPointer(event.clientX)},stop=()=>{drag.current=false;document.body.classList.remove('library-reading-width-dragging')};window.addEventListener('mousemove',move);window.addEventListener('mouseup',stop);return()=>{window.removeEventListener('mousemove',move);window.removeEventListener('mouseup',stop);document.body.classList.remove('library-reading-width-dragging')}},[onChange])
  if(width===undefined||!onChange)return null
  const normalized=normalizeLibraryReadingWidth(width),position=(LIBRARY_READING_WIDTH_MAX-normalized)/(LIBRARY_READING_WIDTH_MAX-LIBRARY_READING_WIDTH_MIN)*100
  // Compact toolbar slider: dragging right widens the margins (narrower text); the travelled part is filled with the theme colour.
  return <div className="library-reading-width-slider" title={`Reading width: ${normalized}px`}><div ref={track} className="library-reading-width-track" onMouseDown={event=>{if(event.button!==0)return;event.preventDefault();drag.current=true;updateFromPointer(event.clientX);document.body.classList.add('library-reading-width-dragging')}} onDoubleClick={()=>onChange(LIBRARY_READING_WIDTH_DEFAULT)}><span className="library-reading-width-fill" style={{width:`${position}%`}}/><button type="button" role="slider" aria-label="Library reading width" aria-valuemin={LIBRARY_READING_WIDTH_MIN} aria-valuemax={LIBRARY_READING_WIDTH_MAX} aria-valuenow={normalized} aria-valuetext={`${normalized}px`} style={{left:`${position}%`}} onMouseDown={event=>{event.preventDefault();event.stopPropagation();drag.current=true;updateFromPointer(event.clientX);document.body.classList.add('library-reading-width-dragging')}} onKeyDown={event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();onChange(normalizeLibraryReadingWidth(normalized+(event.key==='ArrowLeft'?40:-40)))}}}/></div></div>
}
