import {TranslationCredits} from './TranslationCredits'
import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import type {ParallelEndpoint,UserParallelRecord} from '../../../shared/userParallels'
import type {DocumentReaderData,UiLanguage} from '../../../shared/types'
import {loadRelationPassage,loadRelationDocument,subscribeRelationCache} from './relationData'
import {BILINGUAL_POPUP_CORPORA,coveringTranslationUnits} from './readerTranslationColumns'
import {CuneiformLine,HieroglyphText,HittiteCuneiform} from './ScriptSigns'
import {dssTranslationText} from './dssTranslationText'
import './parallelComparison.css'

type Passage={text:string;translations:string[];translationLanguages?:string[];translationCredits?:Array<{attribution?:string;license?:string;sourceUrl?:string}>;data?:Pick<DocumentReaderData,'corpusId'|'metadata'|'title'>;unit?:DocumentReaderData['units'][number]}
const passageCache=new Map<string,Promise<Passage>>()
subscribeRelationCache(()=>passageCache.clear())
function load(endpoint:ParallelEndpoint):Promise<Passage>{
  const key=JSON.stringify([endpoint.corpusId,endpoint.key,endpoint.location,endpoint.referenceOnly,endpoint.excerpt,endpoint.referenceTranslations,endpoint.referenceNoteKo]),hit=passageCache.get(key)
  if(hit){passageCache.delete(key);passageCache.set(key,hit);return hit}
  const request=loadUncached(endpoint);passageCache.set(key,request);request.catch(()=>passageCache.delete(key));while(passageCache.size>24)passageCache.delete(passageCache.keys().next().value!)
  return request
}
async function loadUncached(endpoint:ParallelEndpoint):Promise<Passage>{
  if(endpoint.referenceOnly){const entries=Object.entries(endpoint.referenceTranslations??{}).filter((entry):entry is [string,string]=>Boolean(entry[1]));return {text:endpoint.excerpt??'',translations:entries.map(([,text])=>text),translationLanguages:entries.map(([code])=>code)}}
  const location=endpoint.location
  if((endpoint.corpusId==='bhs'||endpoint.corpusId==='nt')&&location.book){
    const result=await loadRelationPassage({corpus:endpoint.corpusId,book:String(location.book),chapter:Number(location.chapter),verse:Number(location.verse??endpoint.key.split(':')[2])})
    const entries='translations' in result?[['ko',result.translations.KRV],['en',result.translations.WEB]].filter((entry):entry is [string,string]=>Boolean(entry[1])):[]
    return {text:result.text,translations:entries.map(([,text])=>text),translationLanguages:entries.map(([code])=>code)}
  }
  if(endpoint.corpusId==='mishnah'){
    const result=await loadRelationPassage({corpus:'mishnah',segmentId:Number(endpoint.key)})
    const entries=[['ko','korean' in result?result.korean:undefined],['en','english' in result?result.english:undefined]].filter((entry):entry is [string,string]=>typeof entry[1]==='string'&&Boolean(entry[1]))
    return {text:result.text,translations:entries.map(([,text])=>text),translationLanguages:entries.map(([code])=>code)}
  }
  const data=await loadRelationDocument(location),unit=data.units.find(item=>String(item.id)===String(location.contextUnitId))
  if(!unit)throw Error('Passage unavailable')
  const of=(owner:typeof unit)=>{
    const sources=data.corpusId==='extra_biblical'?(data.units.find(item=>String(item.id)===`iip:${data.location.documentId}:translation:curated`)?.sourceTranslations??owner.sourceTranslations??[]):owner.sourceTranslations??[]
    return [...(owner.translation?[{languageCode:'en',text:owner.translation,attribution:owner.translationAttribution,license:owner.translationLicense,sourceUrl:owner.translationSourceUrl}]:[]),...sources,...(data.externalTranslations?.occurrences.flatMap(item=>item.translations)??[]).filter(item=>String(item.targetUnitId)===String(owner.id))].filter(item=>item.text)
  }
  // A line inside a translated block/document has no translation of its own: show the covering block/document translation.
  const own=of(unit),all=own.length?own:coveringTranslationUnits(data,unit.id).flatMap(of)
  const translations=all.filter((item,index,items)=>items.findIndex(other=>other.text===item.text&&other.languageCode===item.languageCode)===index)
  return {text:unit.primaryText,translations:translations.map(item=>item.text),translationLanguages:translations.map(item=>item.languageCode==='te.en'?'en':item.languageCode),translationCredits:translations.map(item=>({attribution:'attribution'in item?item.attribution:undefined,license:'license'in item?item.license:undefined,sourceUrl:'sourceUrl'in item?item.sourceUrl:undefined})),data:{corpusId:data.corpusId,metadata:data.metadata,title:data.title},unit:{...unit,tokens:[]}}
}
function PassageColumn({endpoint,language,label,visible}:{endpoint:ParallelEndpoint;language:UiLanguage;label:string;visible:{ko:boolean;en:boolean}}){
  const [passage,setPassage]=useState<Passage|null>(null),[error,setError]=useState(false)
  useEffect(()=>{let alive=true;setPassage(null);setError(false);void load(endpoint).then(result=>{if(alive)setPassage(result)},()=>{if(alive)setError(true)});return()=>{alive=false}},[endpoint])
  const ko=language==='ko',display={...visible,en:visible.en||BILINGUAL_POPUP_CORPORA.includes(endpoint.corpusId)}
  return <section className="parallel-comparison-column" aria-label={label}><h3>{label}</h3>{endpoint.referenceOnly&&<p className="muted">{ko?'원문은 코퍼스에 수록되지 않은 참조 표지입니다.':'Reference entry; the source text is not included in the corpus.'}</p>}{error?<p role="alert">{ko?'본문을 불러올 수 없습니다.':'Passage unavailable.'}</p>:!passage?<p role="status">{ko?'불러오는 중…':'Loading…'}</p>:<>
    {passage.unit?.cuneiform&&<CuneiformLine signs={passage.unit.cuneiform} language={language} period={passage.data?.metadata.period} documentId={passage.data?String(passage.data.metadata.oraccId??passage.data.title):undefined}/>}
    {passage.unit?.scriptText&&(passage.data?.corpusId==='egyptian'?<HieroglyphText words={passage.unit.scriptWords??[{text:passage.unit.scriptText}]} language={language}/>:<HittiteCuneiform scriptLanguage={passage.unit.scriptLanguage} text={passage.unit.scriptText} transliteration={passage.text} language={language}/>)}
    {passage.data?.corpusId==='ugaritic'&&passage.unit?.secondaryText&&<p dir="auto">{passage.unit.secondaryText}</p>}
    {passage.text&&<p className="parallel-comparison-original" dir="auto">{passage.text}</p>}
    {passage.translations.map((text,index)=>{const code=passage.translationLanguages?.[index];return (code==='ko'?!display.ko:code==='en'?!display.en:false)?null:<div key={index}><p className="parallel-comparison-translation" dir="auto" lang={code}>{endpoint.corpusId==='dss'?dssTranslationText(text):text}</p></div>})}
    <TranslationCredits credits={(passage.translationCredits??[]).filter((_,index)=>{const code=passage.translationLanguages?.[index];return code==='ko'?display.ko:code==='en'?display.en:true}).filter((item):item is NonNullable<typeof item>=>Boolean(item))}/>
    {endpoint.referenceOnly&&endpoint.referenceNoteKo&&<p className="muted">{ko?'자료 안내: ':'Source note: '}{endpoint.referenceNoteKo}</p>}
  </>}</section>
}
export function ParallelComparisonDialog({link,language,label,onClose,onPrevious,onNext,previousDisabled,nextDisabled,onDelete}:{link:UserParallelRecord;language:UiLanguage;label(endpoint:ParallelEndpoint):string;onClose():void;onPrevious():void;onNext():void;previousDisabled:boolean;nextDisabled:boolean;onDelete():Promise<void>}){
  const visible={ko:language==='ko',en:language==='en'}
  const [armed,setArmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  useEffect(()=>{setArmed(false);setError('')},[link.id])
  const remove=async()=>{if(!armed){setArmed(true);return}setBusy(true);try{await onDelete();setArmed(false)}catch(reason){setError(String(reason))}finally{setBusy(false)}}
  const dialog=useRef<HTMLDivElement>(null)
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.focus();const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.stopPropagation();onClose()}if(event.key==='Tab'){const buttons=dialog.current?.querySelectorAll<HTMLButtonElement>('button');if(buttons?.length){const available=[...buttons].filter(button=>!button.disabled),current=available.indexOf(document.activeElement as HTMLButtonElement);event.preventDefault();available[(current+(event.shiftKey?-1:1)+available.length)%available.length]?.focus()}}};window.addEventListener('keydown',escape,true);return()=>{window.removeEventListener('keydown',escape,true);previous?.focus()}},[onClose])
  return createPortal(<div className="modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}><div ref={dialog} className="modal parallel-comparison-dialog" role="dialog" aria-modal="true" aria-label={language==='ko'?'평행본문 비교':'Compare parallel passages'} tabIndex={-1}>
    <header><h2>{language==='ko'?'평행본문 비교':'Compare parallel passages'}</h2><nav><button type="button" disabled={previousDisabled||busy} aria-label={language==='ko'?'이전 평행본문':'Previous parallel'} onClick={onPrevious}>←</button><button type="button" disabled={nextDisabled||busy} aria-label={language==='ko'?'다음 평행본문':'Next parallel'} onClick={onNext}>→</button><button type="button" className={`comparison-delete${armed?' armed':''}`} disabled={busy} onClick={()=>void remove()}>{armed?(language==='ko'?'삭제 확인':'Confirm delete'):(language==='ko'?'삭제':'Delete')}</button><button type="button" aria-label={language==='ko'?'닫기':'Close'} onClick={onClose}>×</button></nav></header>{error&&<p role="alert">{error}</p>}
    <div className="parallel-comparison-columns"><PassageColumn endpoint={link.source} language={language} visible={visible} label={label(link.source)}/><PassageColumn endpoint={link.target} language={language} visible={visible} label={label(link.target)}/></div>
  </div></div>,document.body)
}
