import {useEffect,useRef,useState} from 'react'
import type {UiLanguage} from '../../../shared/types'

/** Return true to intercept close; a second independent request within 2s may close. */
export function useCloseConfirmation(){
  const [notice,setNotice]=useState<UiLanguage|null>(null)
  const expires=useRef(0),timer=useRef<ReturnType<typeof setTimeout>|null>(null)
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current)},[])
  const reset=()=>{expires.current=0;setNotice(null);if(timer.current)clearTimeout(timer.current);timer.current=null}
  const request=(language:UiLanguage)=>{
    if(Date.now()<expires.current){reset();return false}
    reset();expires.current=Date.now()+2000;setNotice(language)
    timer.current=setTimeout(reset,2000)
    return true
  }
  return {request,reset,notice}
}
