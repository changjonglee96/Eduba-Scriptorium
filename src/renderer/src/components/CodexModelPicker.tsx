import {useEffect,useState,useRef} from 'react'
import type {CodexModel,CodexPreferences,UiLanguage} from '../../../shared/types'

export function CodexModelPicker({language,busy,onPendingChange}:{language:UiLanguage;busy:boolean;onPendingChange?:(pending:boolean)=>void}){
  const [models,setModels]=useState<CodexModel[]>([]),[preferences,setPreferences]=useState<CodexPreferences>({})
  const loadGeneration=useRef(0)
  const [pending,setPending]=useState(false),[error,setError]=useState('')
  useEffect(()=>onPendingChange?.(pending),[pending,onPendingChange])
  useEffect(()=>{const sync=(event:Event)=>setPreferences((event as CustomEvent<CodexPreferences>).detail);window.addEventListener('acl-codex-preferences',sync);return()=>window.removeEventListener('acl-codex-preferences',sync)},[])
  const load=async()=>{
    const generation=++loadGeneration.current
    setPending(true);setError('')
    try{const [nextPreferences,nextModels]=await Promise.all([window.ancientSources.getCodexPreferences(),window.ancientSources.getCodexModels()]);if(generation===loadGeneration.current){setPreferences(nextPreferences);setModels(nextModels)}}
    catch(error){if(generation===loadGeneration.current)setError(String(error))}finally{if(generation===loadGeneration.current)setPending(false)}
  }
  useEffect(()=>{if(!window.ancientSources.getCodexModels)return;const refresh=()=>void load();refresh();window.addEventListener('codex-application-changed',refresh);return()=>{loadGeneration.current++;window.removeEventListener('codex-application-changed',refresh)}},[])
  const save=async(next:CodexPreferences)=>{
    setPending(true);setError('')
    try{const saved=await window.ancientSources.saveCodexPreferences(next);setPreferences(saved);window.dispatchEvent(new CustomEvent('acl-codex-preferences',{detail:saved}))}
    catch(error){setError(String(error))}finally{setPending(false)}
  }
  const selected=models.find(model=>model.model===preferences.model),fallback=language==='ko'?'기본값':'Default'
  return <div className="codex-model-picker">
    <label>{language==='ko'?'모델':'Model'} <select aria-label="Codex model" disabled={busy||pending} value={preferences.model??''} onChange={event=>void save(event.target.value?{model:event.target.value}:{})}>
      <option value="">{fallback}</option>
      {preferences.model&&!selected&&<option value={preferences.model} disabled>{preferences.model} ({language==='ko'?'사용 가능 여부 미확인':'unavailable'})</option>}
      {models.map(model=><option key={model.model} value={model.model}>{model.displayName}</option>)}
    </select></label>
    {selected&&selected.supportedReasoningEfforts.length>0&&<label>{language==='ko'?'추론 수준':'Reasoning'} <select aria-label="Codex reasoning" disabled={busy||pending} value={preferences.reasoningEffort??''} onChange={event=>void save({model:selected.model,...(event.target.value?{reasoningEffort:event.target.value}:{})})}>
      <option value="">{fallback}</option>{selected.supportedReasoningEfforts.map(effort=><option key={effort} value={effort}>{effort}</option>)}
    </select></label>}
    {error&&<small role="alert">{error}</small>}
  </div>
}
