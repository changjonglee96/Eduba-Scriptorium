import {compareParallelTargets,type ParallelSortTarget} from '../../../shared/parallelOrder'
import {TranslationCredits} from './TranslationCredits'
import {useContext,useEffect,useLayoutEffect,useReducer,useRef,useState,useSyncExternalStore,type RefObject} from 'react'
import {WorkspaceTabContext} from './WorkspaceTabContext'
import {createPortal} from 'react-dom'
import './parallels.css'
import type {DocumentLocation,DocumentReaderData,UiLanguage} from '../../../shared/types'
import {parallelLabel,parallelRailLayout,type ParallelChapter,type ParallelReference} from '../../../shared/parallels'
import type {BhsReferencesForMishnah,MishnahBhsChapter,MishnahBhsReference} from '../../../shared/mishnahBhs'
import {splitActionLabel} from '../../../shared/readerLabels'
import {curatedLinkKey,parallelGroupOf,unitLinkKey,type ParallelGroup,type UserParallelLink,type UserParallelsForUnits,type ParallelEndpoint} from '../../../shared/userParallels'
import {parallelGroupHidden,subscribeUserParallels,unitEndpoint,userParallelsChanged,userParallelsGeneration} from './userParallelsStore'
import {endpointLabel} from './ParallelLinkDialog'
import {CuneiformLine,HieroglyphText,HittiteCuneiform} from './ScriptSigns'
import {sourceTextParts} from './sourceTextParts'
import {ManuscriptToken} from './ManuscriptToken'
import {dssTranslationText} from './dssTranslationText'
import {collectionDirection} from '../../../shared/collectionPresentation'
import {biblicalBookNameFromCode,resolveBibleBookName} from '../../../shared/biblicalBooks'
import {coveringTranslationUnits} from './readerTranslationColumns'
import {EMPTY_RELATION_CHAPTER,loadRelationChapter,peekRelationChapter,prefetchRelationChapter,loadRelationPassage,loadRelationDocument,peekRelationPassage,relationCacheGeneration,subscribeRelationCache,type RelationKind,type RelationPassage,type RelationPassageTarget} from './relationData'

// Session-only, keyed by pane. Never restored after an app restart.
type ReverseMishnahRef=NonNullable<BhsReferencesForMishnah['bySegment'][string]>[number]
type RelationItem={kind:RelationKind;ref:ParallelReference}|{kind:'mishnah';ref:MishnahBhsReference}|{kind:'mishnah-bhs';ref:ReverseMishnahRef}|{kind:'user';ref:UserParallelLink}
const paneVisibility=new Map<string,{mishnah:boolean;parallel:boolean}>()
type Selection={refs:RelationItem[];index:number;anchor:HTMLElement;unitKey:string;unitLabel:string}
// Mishnah segments are stored one phrase per line with grid labels (1א) and markers ((א)); the popup reads them as running text.
export const mishnahPopupText=(text:string)=>text.split('\n').map(line=>line.trim()).filter(line=>line&&!/^\d+\s*[א-ת]?$/.test(line)).map(line=>line.replace(/^[A-Z]\s+/,'')).join(' ')
const itemLabel=(item:RelationItem,language:UiLanguage)=>item.kind==='user'?endpointLabel(item.ref.other,language):item.kind==='mishnah'?item.ref.tractate+' '+item.ref.chapter+':'+item.ref.mishnah:item.kind==='mishnah-bhs'?parallelLabel({corpusId:'bhs',book:item.ref.book,chapter:item.ref.chapter,verse:item.ref.verse},language):parallelLabel(item.ref,language)
const itemSortTarget=(item:RelationItem):ParallelSortTarget=>item.kind==='user'?{location:item.ref.other.location,label:item.ref.other.label}:item.kind==='mishnah'?{location:{corpusId:'mishnah',book:item.ref.tractate,chapter:item.ref.chapter,verse:item.ref.mishnah},label:item.ref.tractate}:item.kind==='mishnah-bhs'?{location:{corpusId:'bhs',book:item.ref.book,chapter:item.ref.chapter,verse:item.ref.verse},label:item.ref.book}:{location:{...item.ref,corpusId:item.ref.corpusId??'bhs'},label:item.ref.book}
const itemHasPassage=(item:RelationItem)=>item.kind!=='user'||!item.ref.other.referenceOnly||Boolean(item.ref.other.referenceTranslations?.ko||item.ref.other.referenceTranslations?.en||item.ref.other.referenceNoteKo)
const prefetchLinkedItem=(item:RelationItem)=>{if(item.kind==='user'&&!item.ref.other.referenceOnly&&itemHasPassage(item)&&!['bhs','nt','mishnah'].includes(item.ref.other.corpusId))void loadLinkedUnit(item.ref.other.location).catch(()=>undefined)}
const itemKey=(item:RelationItem)=>item.kind==='user'?'user:'+item.ref.id:item.kind==='mishnah'?'mishnah:'+item.ref.segmentId+':'+item.ref.mishnah:item.kind+':'+item.ref.book+':'+item.ref.chapter+':'+item.ref.verse
// Curated links are hidden per source unit by this key (User.parallel.sqlite › hidden); user links are deleted instead.
const hiddenKey=(item:RelationItem)=>item.kind==='user'&&item.ref.curated?curatedLinkKey(item.ref.other):item.kind==='parallel'?`p:${item.ref.corpusId??'bhs'}:${item.ref.book}:${item.ref.chapter}:${item.ref.verse}`:item.kind==='mishnah'?`m:${item.ref.segmentId}:${item.ref.mishnah}`:item.kind==='mishnah-bhs'?`b:${item.ref.book}:${item.ref.chapter}:${item.ref.verse}`:''
const itemGroup=(item:RelationItem):ParallelGroup|undefined=>item.kind==='user'?parallelGroupOf(item.ref.other.corpusId):item.kind==='mishnah'?'mishnah':item.kind==='mishnah-bhs'?'ot':item.ref.corpusId==='nt'?'nt':'ot'
// Verse-level parallels and endpoint links may represent the same Bible target.
// Keep the first visible relation in the established order, independent of its storage id.
const uniqueBibleTargets=(items:RelationItem[])=>{
  const seen=new Set<string>()
  return items.filter(item=>{
    const location=item.kind==='user'?item.ref.other.location:item.kind==='parallel'?{...item.ref,corpusId:item.ref.corpusId??'bhs'}:item.kind==='mishnah-bhs'?{...item.ref,corpusId:'bhs'}:null
    if(!location||!['bhs','nt'].includes(location.corpusId)||!location.book||location.chapter===undefined||location.verse===undefined)return true
    const book=resolveBibleBookName(location.book)??biblicalBookNameFromCode(location.book)??location.book
    const key=JSON.stringify([location.corpusId,book,String(location.chapter),String(location.verse)])
    if(seen.has(key))return false
    seen.add(key);return true
  })
}
// Linked units of other corpora (Oracc, CDLI, Hittite, Egyptian, Ugaritic, Greek) are read from their own document so the popup
// shows the script line (cuneiform / hieroglyphs) and any translation exactly as that Reader does. Small shared LRU by document.
type LinkedUnit={data:DocumentReaderData;unit:DocumentReaderData['units'][number]}
function loadLinkedUnit(location:DocumentLocation):Promise<LinkedUnit|null>{
  return loadRelationDocument(location).then(data=>{
    const unit=data.units.find(item=>String(item.id)===String(location.contextUnitId))
    return unit?{data,unit}:null
  })
}
const unitTranslations=(data:DocumentReaderData,unit:DocumentReaderData['units'][number])=>[
  ...(unit.translation?[{label:'',text:unit.translation,korean:false,english:true,attribution:unit.translationAttribution,license:unit.translationLicense,sourceUrl:unit.translationSourceUrl}]:[]),
  ...(data.corpusId==='extra_biblical'?(data.units.find(item=>String(item.id)===`iip:${data.location.documentId}:translation:curated`)?.sourceTranslations??unit.sourceTranslations??[]):unit.sourceTranslations??[]).map(item=>({label:['dss','ugaritic'].includes(data.corpusId)||(['oracc','cdli'].includes(data.corpusId)&&/^(?:te\.)?en$/i.test(item.languageCode))?'':item.languageLabel,text:item.text,korean:item.languageCode==='ko',english:/^(?:te\.)?en$/i.test(item.languageCode),curated:Boolean(item.parallelPassage),attribution:item.attribution,license:item.license,sourceUrl:item.sourceUrl})),
  ...(data.externalTranslations?.occurrences.flatMap(occurrence=>occurrence.translations)??[]).filter(item=>String(item.targetUnitId)===String(unit.id)).map(item=>({label:['oracc','cdli'].includes(data.corpusId)&&/^(?:te\.)?en$/i.test(item.languageCode)?'':item.languageLabel,text:item.text,korean:item.languageCode==='ko',english:/^(?:te\.)?en$/i.test(item.languageCode),attribution:undefined as string|undefined,license:undefined as string|undefined,sourceUrl:undefined as string|undefined}))
].filter(item=>item.text?.trim())
// A line inside a translated block/document has no translation of its own: show the covering block/document translation.
const linkedTranslations=({data,unit}:LinkedUnit)=>{
  const own=unitTranslations(data,unit),items=own.length?own:coveringTranslationUnits(data,unit.id).flatMap(item=>unitTranslations(data,item))
  return items.filter((item,index)=>items.findIndex(other=>other.text===item.text&&other.korean===item.korean)===index)
}
/** Which translation side a popup shows. Readers with translation toggles (BHS/NT/Mishnah) follow them exactly;
 * other Readers show the app language, or the only side a passage has. */
export const popupTranslationSides=(hasKorean:boolean,hasEnglish:boolean,want:{korean:boolean;english:boolean},fallback:boolean)=>({
  korean:hasKorean&&(want.korean||fallback&&!hasEnglish),
  english:hasEnglish&&(want.english||fallback&&!hasKorean)
})
const kindLabel=(kind:'direct'|'indirect'|'topic',ko:boolean)=>kind==='direct'?(ko?'직접 인용':'Direct citation'):kind==='indirect'?(ko?'간접 인용':'Indirect reference'):(ko?'주제 일치':'Topical link')
export function BhsParallels({rootRef,data,paneId,language,visibility:readerVisibility,reverseReferences=null,mishnahTranslations,translationSelection,onOpen,onSplit,onNavigate=onSplit,onMain=onNavigate}:{rootRef:RefObject<HTMLElement|null>;data:DocumentReaderData;paneId:string;language:UiLanguage;visibility:{KRV:boolean;WEB:boolean};reverseReferences?:BhsReferencesForMishnah|null;mishnahTranslations?:{korean:boolean;english:boolean};translationSelection?:{korean:boolean;english:boolean};onOpen():void;onSplit(location:DocumentLocation):void;onNavigate?(location:DocumentLocation):void;onMain?(location:DocumentLocation):void}){
  // The Reader passes its active translation switches when available; standalone callers fall back to UI language.
  const visibility=['bhs','nt','mishnah'].includes(data.corpusId)?readerVisibility:{KRV:language==='ko',WEB:language!=='ko'}
  const resourceGeneration=useSyncExternalStore(subscribeRelationCache,relationCacheGeneration),userGeneration=useSyncExternalStore(subscribeUserParallels,userParallelsGeneration)
  const isMishnahReader=data.corpusId==='mishnah',corpus=data.corpusId==='nt'?'nt':'bhs',curated=data.corpusId==='bhs'||data.corpusId==='nt'
  const tab=useContext(WorkspaceTabContext),paneKey=`${tab.id}:${paneId}`
  const [enabled,setEnabled]=useState(()=>paneVisibility.get(paneKey)??{mishnah:false,parallel:true})
  const [,rerender]=useReducer((count:number)=>count+1,0)
  // Results that are not cacheable (resource unavailable / failed) for the chapter currently shown.
  const outcomes=useRef(new Map<string,ParallelChapter>())
  const [selection,setSelection]=useState<Selection|null>(null)
  const [expandedRails,setExpandedRails]=useState<Set<string>>(()=>new Set())
  const [closing,setClosing]=useState(false)
  const closeTimer=useRef<number|undefined>(undefined)
  const [passage,setPassage]=useState<RelationPassage|null>(null),[error,setError]=useState(''),[linkedUnit,setLinkedUnit]=useState<LinkedUnit|null>(null)
  const [mishnahData,setMishnahData]=useState<MishnahBhsChapter|null>(null)
  const [rails,setRails]=useState<{element:HTMLElement;refs:RelationItem[];height:number;width:number;left:number;top:number;itemWidth:number;unitKey:string;unitLabel:string}[]>([])
  const [bounds,setBounds]=useState({left:0,top:0,width:400,height:440})
  const popup=useRef<HTMLDivElement>(null),layerRef=useRef<HTMLDivElement>(null)
  const close=()=>{if(closing)return;setClosing(true);closeTimer.current=window.setTimeout(()=>{setSelection(null);setClosing(false)},180)}
  useEffect(()=>()=>window.clearTimeout(closeTimer.current),[])
  // rootRef and the toggle slot are DOM lookups: the ref is attached after this component's own layout effects, so render (and measure) once more right after mount, before paint.
  // Previously the async chapter reply implied that second render; cached data arrives synchronously.
  const [mounted,setMounted]=useState(false)
  useLayoutEffect(()=>{setMounted(true)},[])
  const root=rootRef.current,book=data.location.book,chapterNumber=Number(data.location.chapter)
  useEffect(()=>{
    // an older preload (or a test double) may lack the Mishnah API: then there is simply no Mishnah layer
    if(data.corpusId!=='bhs'||!book||typeof window.ancientSources?.getMishnahLinksForBhsChapter!=='function'){setMishnahData({available:false,byVerse:{}});return}
    let cancelled=false
    setMishnahData(null)
    void window.ancientSources.getMishnahLinksForBhsChapter(book,chapterNumber).then(result=>{if(!cancelled)setMishnahData(result)},()=>{if(!cancelled)setMishnahData({available:false,byVerse:{},error:'unavailable'})})
    return()=>{cancelled=true}
  },[book,chapterNumber,corpus,isMishnahReader,resourceGeneration])
  // The merged runtime stores former Parallels first and qualifying former Cross references after them.
  // The Reader now loads that one ordered relation set; it does not query a separate Cross database.
  const outcomeKey=(kind:RelationKind)=>`${kind}:${corpus}:${book}:${chapterNumber}`
  const lookup=(kind:RelationKind)=>curated&&book?peekRelationChapter(kind,corpus,book,chapterNumber)??outcomes.current.get(outcomeKey(kind)):EMPTY_RELATION_CHAPTER
  const parallelData=lookup('parallel')
  // The BHS [미쉬나] toggle is a saved preference (all panes); [평행본문] stays pane-local.
  // One [평행본문] toggle shows every relation kind (Mishnah, curated parallels, user links); Settings › Parallels filters groups.
  const mishnahEnabled=enabled.parallel&&!parallelGroupHidden(isMishnahReader?'ot':'mishnah')
  // User links of every unit in this document (either end of the link) and the curated links hidden per unit.
  const [userData,setUserData]=useState<UserParallelsForUnits|null>(null)
  const unitKeys=data.units.map(unit=>unitLinkKey(data.location,unit.id)).join('\u0000')
  useEffect(()=>{
    const keys=unitKeys?unitKeys.split('\u0000'):[]
    if(!keys.length||typeof window.ancientSources?.getUserParallels!=='function'){setUserData(null);return}
    let cancelled=false
    void window.ancientSources.getUserParallels(data.corpusId,keys,data.units.map(unit=>unitEndpoint(data,unit).location)).then(result=>{if(!cancelled)setUserData(result)},()=>{if(!cancelled)setUserData(null)})
    return()=>{cancelled=true}
  },[data.corpusId,unitKeys,userGeneration])
  const hasUserLinks=Boolean(userData&&Object.keys(userData.byKey).length)
  const settled=(!mishnahEnabled||isMishnahReader||mishnahData!==null)&&(!enabled.parallel||!curated||Boolean(parallelData))
  const chapter=settled&&parallelData||EMPTY_RELATION_CHAPTER
  const active=enabled.parallel&&(hasUserLinks||(isMishnahReader?mishnahEnabled&&Boolean(reverseReferences?.available):(data.corpusId==='bhs'&&mishnahEnabled&&Boolean(mishnahData?.available)||chapter.available)))
  const ko=language==='ko'
  useEffect(()=>setSelection(null),[data.location.contextUnitId])
  useEffect(()=>{
    setSelection(null);outcomes.current.clear()
    if(!curated||!book)return
    let cancelled=false
    for(const kind of ['parallel'] as const){
      if(peekRelationChapter(kind,corpus,book,chapterNumber))continue
      // The chapter query was probably started already (prefetch on navigation); this joins the in-flight request. A late reply for an earlier chapter is dropped by `cancelled`.
      loadRelationChapter(kind,corpus,book,chapterNumber).then(result=>{if(cancelled)return;if(!result.available||result.error)outcomes.current.set(outcomeKey(kind),result);rerender()},()=>{if(cancelled)return;outcomes.current.set(outcomeKey(kind),{available:false,byVerse:{},error:'unavailable'});rerender()})
    }
    // Once the chapter has been stable for a moment, warm the neighbouring chapters (cheap indexed lookups, bounded LRU).
    const idle=window.setTimeout(()=>{prefetchRelationChapter(corpus,book,chapterNumber+1);if(chapterNumber>1)prefetchRelationChapter(corpus,book,chapterNumber-1)},300)
    return()=>{cancelled=true;window.clearTimeout(idle)}
  },[book,chapterNumber,corpus,curated,resourceGeneration])
  useLayoutEffect(()=>{
    const element=rootRef.current
    if(!element)return
    element.classList.toggle('parallels-enabled',active)
    if(!active){setRails([]);setSelection(null);return()=>element.classList.remove('parallels-enabled')}
    const units=Array.from(element.querySelectorAll<HTMLElement>('.reader-unit'))
    const readerText=element.querySelector<HTMLElement>('.reader-text')
    const pane=element.closest<HTMLElement>('.workspace-pane-scroll')
    // BHS unit ids are `Book:chapter:verse`, but NT ids are numeric verse_id values; use the verse label for both.
    const verseByUnit=new Map(data.units.map(unit=>[`reader-unit-${unit.id}`,String(unit.label)]))
    const unitByElement=new Map(data.units.map(unit=>[`reader-unit-${unit.id}`,unit]))
    // One canvas/font lookup per effect run and a per-label width cache: measure() runs on every resize/scroll-layout change.
    const canvasContext=typeof window.CanvasRenderingContext2D==='undefined'?null:document.createElement('canvas').getContext('2d')
    if(canvasContext)canvasContext.font=`12px ${getComputedStyle(element).fontFamily}`
    const labelWidths=new Map<string,number>()
    const measureItemWidth=(refs:RelationItem[])=>{
      if(!canvasContext)return 104
      let longest=0
      for(const item of refs){
        const label=itemLabel(item,language)
        let width=labelWidths.get(label)
        if(width===undefined){width=canvasContext.measureText(label).width;labelWidths.set(label,width)}
        if(width>longest)longest=width
      }
      return Math.max(76,Math.ceil(longest+20))
    }
    const measure=()=>{
      const rootRect=element.getBoundingClientRect(),paneRect=pane?.getBoundingClientRect()??rootRect
      const paneRight=pane?paneRect.left+pane.clientLeft+pane.clientWidth:paneRect.right
      const contentRight=readerText?.getBoundingClientRect().right??Math.max(...units.map(unit=>unit.getBoundingClientRect().right),rootRect.left)
      const railWidth=Math.max(0,paneRight-contentRight-12)
      const next=units.map(unit=>{
        const rect=unit.getBoundingClientRect(),verse=verseByUnit.get(unit.id)||unit.id.split(':').at(-1)||''
        const readerUnit=unitByElement.get(unit.id),unitKey=readerUnit?unitLinkKey(data.location,readerUnit.id):'',hidden=new Set(userData?.hidden[unitKey]??[])
        const curatedRefs:RelationItem[]=isMishnahReader?(mishnahEnabled?(reverseReferences?.bySegment[unit.id.replace(/^reader-unit-/,'')]??[]).map(ref=>({kind:'mishnah-bhs' as const,ref})):[]):[
          ...(data.corpusId==='bhs'&&mishnahEnabled?(mishnahData?.byVerse[verse]??[]).map(ref=>({kind:'mishnah' as const,ref})):[]),
          ...(enabled.parallel&&curated?chapter.byVerse[verse]??[]:[]).map(ref=>({kind:'parallel' as const,ref}))]
        // Merge every source before sorting: new links obey the same destination order.
        const refs=uniqueBibleTargets([...curatedRefs.filter(item=>!hidden.has(hiddenKey(item))),...(enabled.parallel?userData?.byKey[unitKey]??[]:[]).map(ref=>({kind:'user' as const,ref}))].filter(item=>!parallelGroupHidden(itemGroup(item)))).sort((a,b)=>compareParallelTargets(itemSortTarget(a),itemSortTarget(b)))
        return {element:unit,refs,height:rect.height,width:railWidth,left:Math.max(0,contentRight-rootRect.left+8),top:rect.top-rootRect.top+4,itemWidth:measureItemWidth(refs),unitKey,unitLabel:readerUnit?endpointLabel(unitEndpoint(data,readerUnit),language):''}
      }).filter(item=>item.refs.length)
      // Resize/scroll-layout bursts often measure identical geometry; keep the previous array so React does not re-render the rail.
      setRails(previous=>previous.length===next.length&&previous.every((item,index)=>{const other=next[index];return item.element===other.element&&item.height===other.height&&item.width===other.width&&item.left===other.left&&item.top===other.top&&item.itemWidth===other.itemWidth&&item.refs.length===other.refs.length&&item.refs.every((ref,i)=>ref.ref===other.refs[i].ref&&ref.kind===other.refs[i].kind)})?previous:next)
    }
    // The rail layer shares the Reader's scroll viewport; its top edge is clipped at the bottom of the sticky
    // toolbar/controls, i.e. the same y-coordinate where the opaque toolbar hides the main text.
    const clip=()=>{
      const layer=layerRef.current
      if(!layer)return
      const boundary=(element.querySelector('.reader-sticky-controls')??element.querySelector('.reader-toolbar'))?.getBoundingClientRect().bottom??0
      layer.style.setProperty('--parallel-rail-clip-top',`${Math.max(0,boundary-layer.getBoundingClientRect().top)}px`)
    }
    const remeasure=()=>{measure();clip()}
    // Coalesce ResizeObserver/resize bursts (every verse unit is observed) into one measurement per frame.
    let frame=0
    const schedule=()=>{if(frame)return;frame=window.requestAnimationFrame(()=>{frame=0;remeasure()})}
    measure();clip()
    document.addEventListener('scroll',clip,{capture:true,passive:true})
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule)
    observer?.observe(element);if(readerText)observer?.observe(readerText);if(pane)observer?.observe(pane);units.forEach(unit=>observer?.observe(unit))
    window.addEventListener('resize',schedule)
    return()=>{window.cancelAnimationFrame(frame);observer?.disconnect();document.removeEventListener('scroll',clip,{capture:true});window.removeEventListener('resize',schedule);element.classList.remove('parallels-enabled')}
  },[active,chapter,enabled,mishnahData,mishnahEnabled,reverseReferences,isMishnahReader,curated,data,rootRef,language,mounted,userData,userGeneration])
  const current=selection?.refs[selection.index]
  const want=translationSelection??(isMishnahReader?{korean:mishnahTranslations?.korean??false,english:mishnahTranslations?.english??false}:{korean:ko&&visibility.KRV,english:visibility.WEB})
  const fallback=!translationSelection&&!['bhs','nt','mishnah'].includes(data.corpusId)
  const sides=(hasKorean:boolean,hasEnglish:boolean)=>popupTranslationSides(hasKorean,hasEnglish,want,fallback)
  const passageSides=passage&&'translations' in passage?sides(Boolean(passage.translations.KRV),Boolean(passage.translations.WEB)):passage&&'tractate' in passage?sides(Boolean(passage.korean),Boolean(passage.english)):{korean:false,english:false}
  // Curated bilingual additions (endpoint reference translations, or parallel-passage translations
  // read from the corpus sidecars) follow the active Reader's translation switches.
  // Keep unrelated existing editions/languages and the legacy uncurated passage behavior.
  // Every English/Korean translation of a linked passage follows the active Reader's translation switches;
  // other source languages (e.g. Egyptian German) stay visible.
  const linkedItems=linkedUnit?linkedTranslations(linkedUnit).filter(item=>item.korean?want.korean:item.english?want.english:true):[]
  useEffect(()=>{
    setError('');setLinkedUnit(null)
    if(!current){setPassage(null);return}
    let cancelled=false
    let target:RelationPassageTarget
    if(current.kind==='user'){
      // BHS/NT/Mishnah ends load live (translations); other corpora show the text stored with the link.
      const other=current.ref.other,location=other.location
      if((other.corpusId==='bhs'||other.corpusId==='nt')&&location.book&&location.chapter&&location.verse!==undefined)target={corpus:other.corpusId,book:String(location.book),chapter:Number(location.chapter),verse:Number(location.verse)}
      else if(other.corpusId==='mishnah'&&Number.isSafeInteger(Number(location.contextUnitId)))target={corpus:'mishnah',segmentId:Number(location.contextUnitId)}
      else if(other.referenceOnly){setPassage({text:'',translations:{},location} as RelationPassage);return}
      else{setPassage(null);let stale=false;void loadLinkedUnit(location).then(found=>{if(stale)return;setLinkedUnit(found);setPassage({text:found?.unit.primaryText??other.excerpt??'',translations:{},location} as RelationPassage)},()=>{if(!stale)setError('unavailable')});return()=>{stale=true}}
    }else target=current.kind==='mishnah'?{corpus:'mishnah',segmentId:current.ref.segmentId}:{corpus:current.kind==='parallel'?(current.ref.corpusId??'bhs'):'bhs',book:current.ref.book,chapter:current.ref.chapter,verse:current.ref.verse}
    const cached=peekRelationPassage(target)
    setPassage(cached??null)
    if(cached)return
    void loadRelationPassage(target).then(result=>{if(!cancelled)setPassage(result)},()=>{if(!cancelled)setError('unavailable')})
    return()=>{cancelled=true}
  },[current])
  useEffect(()=>{
    if(!selection)return
    const reader=rootRef.current,boundary=reader?.closest<HTMLElement>('.workspace-pane-scroll')??reader
    if(!boundary)return
    const position=()=>{
      const pane=(reader?.closest('.workspace-pane')??boundary).getBoundingClientRect(),anchor=selection.anchor.getBoundingClientRect()
      const left=Math.max(8,pane.left+8),right=Math.min(window.innerWidth-8,pane.right-8),bottom=Math.min(window.innerHeight-8,pane.bottom-8),width=Math.min(440,right-left)
      const top=Math.max(8,pane.top+8,Math.min(anchor.top,bottom-300))
      setBounds({left:Math.max(left,Math.min(anchor.left,right-width)),top,width,height:Math.max(80,Math.min(480,bottom-top))})
    }
    position()
    let down:{x:number;y:number}|null=null
    const pointer=(event:PointerEvent)=>{down=event.button===0?{x:event.clientX,y:event.clientY}:null}
    const dismiss=(event:MouseEvent)=>{
      const target=event.target as Element
      if(event.button!==0||target.closest('.parallel-rail,.parallel-popup,.reader-toolbar,.reader-sticky-controls,.annotation-menu,.annotation-editor,.reader-navigation')||window.getSelection()?.toString())return
      if(down&&Math.hypot(event.clientX-down.x,event.clientY-down.y)>4)return
      if(target.closest('button,a,input,select,textarea')&&!target.closest('.word-token,.source-token,.catss-token'))return
      close()
    }
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!document.querySelector('.annotation-editor,.annotation-menu')){close();selection.anchor.focus({preventScroll:true})}}
    boundary.addEventListener('pointerdown',pointer);boundary.addEventListener('click',dismiss)
    boundary.addEventListener('scroll',position);window.addEventListener('resize',position)
    popup.current?.addEventListener('keydown',escape)
    const dialog=popup.current
    dialog?.focus({preventScroll:true})
    const hidden=new MutationObserver(()=>{if(reader?.closest('[hidden],[inert]'))setSelection(null)})
    hidden.observe(boundary,{attributes:true,attributeFilter:['hidden','inert']})
    const pane=reader?.closest('.workspace-pane')
    if(pane)hidden.observe(pane,{attributes:true,attributeFilter:['hidden','inert']})
    return()=>{hidden.disconnect();boundary.removeEventListener('pointerdown',pointer);boundary.removeEventListener('click',dismiss);boundary.removeEventListener('scroll',position);window.removeEventListener('resize',position);dialog?.removeEventListener('keydown',escape)}
  },[selection,rootRef])
  const open=(refs:RelationItem[],index:number,anchor:HTMLElement,unitKey='',unitLabel='')=>{if(!itemHasPassage(refs[index]))return;const selected=refs[index],readable=refs.filter(itemHasPassage);window.clearTimeout(closeTimer.current);setClosing(false);onOpen();setItemMenu(null);setSelection({refs:readable,index:readable.indexOf(selected),anchor,unitKey,unitLabel})}
  // Every rail entry is a physical pair in Parallels.sqlite; removal is bidirectional.
  const [itemMenu,setItemMenu]=useState<{x:number;y:number;item:RelationItem;unitKey:string;unitLabel:string}|null>(null)
  useEffect(()=>{if(!itemMenu)return;const dismiss=(event:MouseEvent)=>{if(!(event.target as Element).closest('.parallel-item-menu'))setItemMenu(null)};const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setItemMenu(null)};document.addEventListener('mousedown',dismiss,true);window.addEventListener('keydown',escape);return()=>{document.removeEventListener('mousedown',dismiss,true);window.removeEventListener('keydown',escape)}},[itemMenu])
  const removeItem=async(item:RelationItem,unitKey:string,unitLabel:string)=>{
    setItemMenu(null)
    const unit=data.units.find(unit=>unitLinkKey(data.location,unit.id)===unitKey);if(!unit)return
    const source=unitEndpoint(data,unit)
    let target:ParallelEndpoint
    if(item.kind==='user')target=item.ref.other
    else if(item.kind==='mishnah')target={corpusId:'mishnah',key:String(item.ref.segmentId),label:itemLabel(item,language),location:{corpusId:'mishnah',contextUnitId:item.ref.segmentId,tokenId:0,tokenPosition:1}}
    else{const ref=item.ref,corpusId=item.kind==='parallel'?(item.ref.corpusId??'bhs'):'bhs';target={corpusId,key:`${ref.book}:${ref.chapter}:${ref.verse}`,label:itemLabel(item,language),location:{corpusId,book:ref.book,chapter:ref.chapter,verse:ref.verse,contextUnitId:`${ref.book}:${ref.chapter}:${ref.verse}`,tokenId:0,tokenPosition:1}}}
    if(!window.confirm(ko?`${unitLabel} ↔ ${itemLabel(item,language)} 연결을 삭제할까요? 양쪽 구절에서 모두 사라집니다.`:`Delete the link ${unitLabel} ↔ ${itemLabel(item,language)}? It disappears from both passages.`))return
    try{await window.ancientSources.deleteParallel({source,target});setSelection(null);userParallelsChanged()}catch(reason){setError(String(reason))}
  }
  const toggle=()=>{const next={...enabled,parallel:!enabled.parallel};paneVisibility.set(paneKey,next);setEnabled(next);setSelection(null)}
  const slot=root?.querySelector('.bhs-parallels-toggle-slot')
  const sourceElement=root?.querySelector('.reader-line .source-context')
  const targetIsGreek=passage&&'location' in passage?passage.location.corpusId==='nt':current?.kind==='parallel'&&current.ref.corpusId==='nt'
  const passageLocation=(location:DocumentLocation):DocumentLocation=>({...location,selectToken:false})
  // Hebrew targets use the BHS family even when opened from a Greek NT Reader.
  const sourceFont=targetIsGreek&&sourceElement?getComputedStyle(sourceElement).fontFamily:'Georgia, "Times New Roman", serif'
  return <>
    {slot&&createPortal(<div className="relation-toolbar-controls"><div className="relation-toggles"><button type="button" className="parallels-toggle" aria-pressed={enabled.parallel} onClick={toggle}>{ko?'평행본문':'Parallels'}</button></div></div>,slot)}
    {active&&root&&createPortal(<div className="parallel-rail-layer" ref={layerRef}>{rails.map(({element,refs,height,width,left,top,itemWidth,unitKey,unitLabel})=>{
      const baseLayout=parallelRailLayout(height,width,refs.length,itemWidth),expanded=expandedRails.has(unitKey),layout=expanded?{...baseLayout,shown:refs.length,remaining:0,rows:Math.ceil(refs.length/baseLayout.columns)}:baseLayout
      if(width<48&&refs.every(item=>!itemHasPassage(item)))return createPortal(<div className="parallel-rail-fallback" key={element.id}>{refs.map(item=><span key={itemKey(item)} title={ko?'본문 미수록':'Passage not available'}><span aria-hidden="true" className={`relation-dot relation-dot-group-${itemGroup(item)}`}/>{itemLabel(item,language)}</span>)}</div>,element,element.id)
      if(width<48)return createPortal(<div className="parallel-rail-fallback" key={element.id}><button type="button" onClick={event=>{event.stopPropagation();open(refs,0,event.currentTarget,unitKey,unitLabel)}}>{ko?`참고 구절 +${refs.length}`:`References +${refs.length}`}</button></div>,element,element.id)
      return <aside key={element.id} className="parallel-rail" data-source-unit={element.id} aria-label={ko?'본문 참조':'Text references'} dir="ltr" style={{left,top,width:Math.max(0,width),maxHeight:expanded?undefined:Math.max(24,height-8),gridTemplateColumns:`repeat(${layout.columns},${Math.min(itemWidth,Math.max(0,width))}px)`,gridTemplateRows:`repeat(${layout.rows},24px)`}}>
        {refs.slice(0,layout.shown).map((item,index)=>{const mishnahKind=item.kind==='mishnah'||item.kind==='mishnah-bhs',targetCorpus=item.kind==='parallel'?(item.ref.corpusId??'bhs'):undefined;return <button className={`${layout.remaining>0&&index===layout.shown-1?'parallel-last-visible ':''}${mishnahKind?'parallel-mishnah-item':''}${item.kind==='user'?' parallel-user-item':''}`} key={itemKey(item)} aria-disabled={!itemHasPassage(item)||undefined} title={!itemHasPassage(item)?(ko?'본문 미수록 · 참조만 표시':'Reference only · passage not available'):undefined} onMouseEnter={()=>prefetchLinkedItem(item)} onFocus={()=>prefetchLinkedItem(item)} onClick={event=>{event.stopPropagation();open(refs,index,event.currentTarget,unitKey,unitLabel)}} onContextMenu={event=>{event.preventDefault();event.stopPropagation();setItemMenu({x:event.clientX,y:event.clientY,item,unitKey,unitLabel})}}><span aria-hidden="true" className={item.kind==='user'?`relation-dot relation-dot-group-${itemGroup(item)}`:`relation-dot relation-dot-${mishnahKind?'mishnah':'parallel'}${targetCorpus?` relation-dot-testament-${targetCorpus}`:''}`}/>{itemLabel(item,language)}</button>})}
        {layout.remaining>0&&<button className="parallel-overflow" aria-label={ko?`참고 구절 ${layout.remaining}개 더 보기`:`Show ${layout.remaining} more references`} onClick={event=>{event.stopPropagation();refs.slice(layout.shown).some(item=>!itemHasPassage(item))?setExpandedRails(previous=>new Set([...previous,unitKey])):open(refs,layout.shown,event.currentTarget,unitKey,unitLabel)}}>+{layout.remaining}</button>}
      </aside>
    })}</div>,root)}
    {tab.active&&selection&&current&&createPortal(<div ref={popup} className={`parallel-popup anchored-relation-popup${closing?' closing':''}`} role="dialog" aria-label={current.kind==='mishnah'?(ko?'미쉬나 본문':'Mishnah passage'):(ko?'평행본문':'Parallel passage')} tabIndex={-1} style={{left:bounds.left,top:bounds.top,width:bounds.width,maxHeight:bounds.height,transformOrigin:`${Math.max(0,selection.anchor.getBoundingClientRect().left-bounds.left)}px ${Math.max(0,selection.anchor.getBoundingClientRect().top-bounds.top)}px`}}>
      <nav className="parallel-popup-navigation"><select aria-label={ko?'현재 참고 구절':'Current reference'} value={selection.index} onChange={event=>setSelection({...selection,index:Number(event.target.value)})}>{selection.refs.map((item,index)=><option value={index} key={index}>{itemLabel(item,language)}</option>)}</select><button type="button" aria-label={ko?'이전 참고 구절':'Previous reference'} disabled={selection.index===0} onClick={()=>setSelection({...selection,index:selection.index-1})}>←</button><button type="button" aria-label={ko?'다음 참고 구절':'Next reference'} disabled={selection.index>=selection.refs.length-1} onClick={()=>setSelection({...selection,index:selection.index+1})}>→</button><button type="button" aria-label={ko?'닫기':'Close'} onClick={()=>{close();selection.anchor.focus({preventScroll:true})}}>×</button></nav>
      <div className="parallel-popup-body" key={itemKey(current)}>
        {current.kind==='user'&&current.ref.basis&&<p className="mishnah-link-basis">{kindLabel(current.ref.basis.kind,ko)} · {current.ref.basis.evidence}</p>}{error?<p role="alert">{ko?'본문을 불러올 수 없습니다.':'Passage unavailable.'}</p>:!passage?<p role="status">{ko?'불러오는 중…':'Loading…'}</p>:current.kind==='user'&&current.ref.other.referenceOnly?<div className="parallel-user-passage"><p className="muted">{ko?'원문은 코퍼스에 수록되지 않은 참조 표지입니다.':'Reference entry; source text is not included in the corpus.'}</p>{want.korean&&current.ref.other.referenceTranslations?.ko&&<p lang="ko">{current.ref.other.referenceTranslations.ko}</p>}{want.english&&current.ref.other.referenceTranslations?.en&&<p lang="en">{current.ref.other.referenceTranslations.en}</p>}{current.ref.other.referenceNoteKo&&<p lang="ko"><small>{ko?'자료 안내':'Source note'}</small><br/>{current.ref.other.referenceNoteKo}</p>}</div>:current.kind==='user'&&!['bhs','nt','mishnah'].includes(current.ref.other.corpusId)?<div className="parallel-user-passage">
          {linkedUnit?.unit.cuneiform&&<CuneiformLine signs={linkedUnit.unit.cuneiform} language={language} period={linkedUnit.data.metadata.period} documentId={String(linkedUnit.data.metadata.oraccId??linkedUnit.data.title)}/>}
          {linkedUnit?.unit.scriptText&&<p className="script-line-text">{linkedUnit.data.corpusId==='egyptian'?<HieroglyphText words={linkedUnit.unit.scriptWords??[{text:linkedUnit.unit.scriptText}]} language={language}/>:<HittiteCuneiform scriptLanguage={linkedUnit.unit.scriptLanguage} text={linkedUnit.unit.scriptText} transliteration={linkedUnit.unit.primaryText} language={language}/>}</p>}
          {linkedUnit?.data.corpusId==='ugaritic'&&linkedUnit.unit.secondaryText&&<p className="ugaritic-script" dir="auto">{linkedUnit.unit.secondaryText}</p>}
          <p className={`parallel-user-text${linkedUnit&&['dss','dss_extrabiblical','sp','aleppo','targum'].includes(linkedUnit.data.corpusId)?' parallel-hebrew':''}`} dir={linkedUnit?collectionDirection(linkedUnit.unit.primaryText,linkedUnit.data.metadata.language):'auto'}>{linkedUnit?sourceTextParts(linkedUnit.unit.primaryText,linkedUnit.unit.tokens).map((part,index)=>part.token?<span className="manuscript-popup-token has-manuscript-marker" key={index}><ManuscriptToken text={part.text} token={part.token} language={language} sigla={linkedUnit.data.aleppoSigla} book={linkedUnit.data.location.book} onOpenReference={onSplit}/></span>:part.text):('text' in passage?passage.text:'')}</p>
          {linkedUnit&&<>{linkedItems.map((item,index)=><p key={index} className="parallel-user-translation">{linkedUnit.data.corpusId==='dss'?dssTranslationText(item.text):item.text}</p>)}<TranslationCredits credits={linkedItems}/></>}
        </div>:(current.kind==='mishnah'||current.kind==='user')&&'tractate' in passage?<>{current.kind==='mishnah'&&<p className="mishnah-link-basis">{kindLabel(current.ref.kind,ko)} · {current.ref.evidence}</p>}<p className="parallel-hebrew mishnah-reference-text" style={{fontFamily:sourceFont}} lang="he" dir="rtl">{mishnahPopupText(passage.text)}</p>{passageSides.korean&&passage.korean&&<p lang="ko">{passage.korean}</p>}{passageSides.english&&passage.english&&<p lang="en">{passage.english}</p>}</>:<>{(current.kind==='mishnah-bhs')&&<p className="mishnah-link-basis">{kindLabel(current.ref.kind,ko)} · {current.ref.evidence}</p>}<p className={targetIsGreek?'parallel-greek':'parallel-hebrew'} style={{fontFamily:sourceFont}} lang={targetIsGreek?'grc':'he'} dir={targetIsGreek?'ltr':'rtl'}>{'text' in passage?passage.text:''}</p>{passageSides.korean&&'translations' in passage&&passage.translations.KRV&&<p lang="ko">{passage.translations.KRV}</p>}{passageSides.english&&'translations' in passage&&passage.translations.WEB&&<p lang="en">{passage.translations.WEB}</p>}</>}
      </div>
      <footer>{current.kind==='user'&&!current.ref.other.referenceOnly&&<button onClick={()=>{onMain(passageLocation(passage&&'location' in passage?passage.location:current.ref.other.location));close()}}>{ko?'열기':'Open'}</button>}{current.kind==='parallel'&&<button disabled={!passage} onClick={()=>{if(passage){onMain(passageLocation(passage.location));close()}}}>{ko?'열기':'Open'}</button>}{current.kind==='mishnah'&&passage&&'location' in passage&&<button onClick={()=>{onNavigate(passageLocation(passage.location));close()}}>{ko?'열기':'Open'}</button>}{current.kind==='mishnah-bhs'&&passage&&'location' in passage&&<button onClick={()=>{onNavigate(passageLocation(passage.location));close()}}>{ko?'열기':'Open'}</button>}{!(current.kind==='user'&&current.ref.other.referenceOnly)&&<button disabled={!passage} onClick={()=>{if(passage){onSplit(passageLocation(passage.location));close()}}}>{splitActionLabel(language)}</button>}<button type="button" className="parallel-remove-button" onClick={()=>void removeItem(current,selection.unitKey,selection.unitLabel)}>{ko?'삭제':'Delete'}</button></footer>
    </div>,document.body)}
    {tab.active&&itemMenu&&createPortal(<div className="parallel-item-menu annotation-menu" role="menu" style={{left:itemMenu.x,top:itemMenu.y}}><button type="button" role="menuitem" onClick={()=>void removeItem(itemMenu.item,itemMenu.unitKey,itemMenu.unitLabel)}>{ko?'삭제':'Delete'}</button></div>,document.body)}
  </>
}
