import {useEffect,useState} from 'react'
import type {AnnotationTarget,AnnotationContext,HighlightStyle} from '../../../shared/annotations'
import type {UiLanguage} from '../../../shared/types'
export interface MemoDraft {target:AnnotationTarget;draft:string;highlight:boolean;style?:HighlightStyle;context?:AnnotationContext}
interface FailedMemo extends MemoDraft {id:string;root:string|null;error:string}
const KEY='eduba-failed-memo-drafts-v1',EVENT='eduba-failed-memos-changed'
let fallback: FailedMemo[] | undefined
function read():FailedMemo[]{if(fallback)return fallback;try{const data=JSON.parse(localStorage.getItem(KEY)??'[]');return Array.isArray(data)?data.filter(d=>typeof d?.id==='string'&&typeof d?.draft==='string'&&d.target):[]}catch{return []}}
function write(drafts: FailedMemo[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(drafts))
    fallback = undefined
  } catch {
    fallback = drafts
  }
  window.dispatchEvent(new Event(EVENT))
}
export async function saveMemoSafely(memo:MemoDraft){
 let root:string|null=null
 try{root=(await window.ancientSources.getSettings()).researchRoot??null}catch{/* the save error is still recoverable */}
 try{await window.ancientSources.saveAnnotation(memo.target,memo.highlight,memo.draft,memo.style,memo.context);window.dispatchEvent(new CustomEvent('ancient-sources:annotations-changed', {detail: memo.target.corpusId}));return true}
 catch(error){write([...read(),{...memo,id:crypto.randomUUID(),root,error:String(error)}]);return false}
}
export function FailedMemoRecovery({language}:{language:UiLanguage}){
 const [drafts,setDrafts]=useState(read),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState(''),[discard,setDiscard]=useState<string|null>(null)
 useEffect(()=>{const refresh=()=>setDrafts(read());refresh();window.addEventListener(EVENT,refresh);return()=>window.removeEventListener(EVENT,refresh)},[])
 const ko=language==='ko'
 const retry=async(draft:FailedMemo)=>{setBusy(draft.id);setError('');try{
  const root=(await window.ancientSources.getSettings()).researchRoot??null
  if(root!==draft.root)throw new Error(ko?'메모를 작성한 연구 폴더를 먼저 열어 주세요.':'Open the research folder where this memo was written first.')
  await window.ancientSources.saveAnnotation(draft.target,draft.highlight,draft.draft,draft.style,draft.context)
  write(read().filter(d=>d.id!==draft.id));window.dispatchEvent(new CustomEvent('ancient-sources:annotations-changed', {detail: draft.target.corpusId}))
 }catch(e){setError(String(e))}finally{setBusy(null)}}
 if(!drafts.length)return null
 return <section role="alert" className="query-card failed-memo-recovery"><strong>{ko?'저장하지 못한 메모가 있습니다. 초안은 보관되어 있습니다.':'A memo could not be saved. Your draft has been kept.'}</strong>{fallback && <p>{ko?'이 창을 닫으면 미저장 초안이 사라집니다. 다시 저장하거나 복사해 주세요.':'Drafts are in memory only. Retry or copy them before closing this window.'}</p>}{drafts.map(d=><div key={d.id}><p>{d.context?.label??d.target.targetKey}</p><p>{d.error}</p><textarea aria-label={ko?'복구할 메모':'Recover memo'} value={d.draft} disabled={busy===d.id} onChange={e=>write(read().map(item=>item.id===d.id?{...item,draft:e.target.value}:item))}/><button disabled={busy!==null} onClick={()=>void retry(d)}>{ko?'다시 저장':'Retry save'}</button><button disabled={busy!==null} onClick={()=>{if(discard===d.id){write(read().filter(item=>item.id!==d.id));setDiscard(null)}else setDiscard(d.id)}}>{discard===d.id?(ko?'초안 삭제 확인':'Confirm discard'):(ko?'초안 버리기':'Discard draft')}</button></div>)}{error&&<p>{error}</p>}</section>
}
