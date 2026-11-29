import {useEffect,useState} from 'react'
import type {ReaderPreferences} from '../../../shared/types'

export const READER_PRESENTATION_EVENT='reader-presentation-change'
export function readerPresentation(reader?:Partial<ReaderPreferences>){
  return {verseStyle:reader?.verseStyle==='selection'?'selection' as const:'separators' as const,verseClickHighlight:reader?.verseClickHighlight??(reader?.verseStyle==='selection')}
}
export function useReaderPresentation(){
  const [value,setValue]=useState(()=>readerPresentation())
  useEffect(()=>{
    let alive=true,changed=false
    const sync=(event:Event)=>{changed=true;setValue(readerPresentation((event as CustomEvent<ReaderPreferences>).detail))}
    window.addEventListener(READER_PRESENTATION_EVENT,sync)
    if(typeof window.ancientSources?.getSettings==='function')void window.ancientSources.getSettings().then(settings=>{if(alive&&!changed)setValue(readerPresentation(settings.reader))},()=>undefined)
    return()=>{alive=false;window.removeEventListener(READER_PRESENTATION_EVENT,sync)}
  },[])
  return value
}
