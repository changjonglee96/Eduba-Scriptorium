import {useCuneiformFont} from '../cuneiformFonts'
import {createPortal} from 'react-dom'
import {useEffect,useLayoutEffect,useId,useMemo,useRef,useState,cloneElement,type ReactElement,type RefObject,type ReactNode} from 'react'
import {egyptianTextPresentation} from './egyptianTextMarks'
import gardinerMap from '../../../shared/egyptianGardiner.json'
import {cuneiformFontForPeriod} from '../../../shared/cuneiformScript'
import type {CuneiformSign,DssSign,ScriptWord,TargumMark,UgariticSign,UiLanguage} from '../../../shared/types'
import {ApparatusInline} from './ApparatusInline'
import type {ApparatusSiglum} from '../../../shared/aleppoSigla'
import {CatssReferenceText} from './CatssNotes'
import type {DocumentLocation} from '../../../shared/types'

// Native-script lines whose signs can be clicked to show what the source says about them: ORACC cuneiform (reading, sign name, how the
// glyph was found, breakage), Egyptian hieroglyphs (Gardiner number of the glyph and the word's MdC spelling; the AES sign inventory repeats the same codes, so it is not shown), Hittite
// TLHdig line cuneiform (no per-sign data; the line's transliteration). One popover open at a time; outside click or Escape closes it.
const GARDINER=(gardinerMap as {signs:Record<string,string>}).signs
type Row=[label:string,value:string,translationLanguage?:UiLanguage|'he']

function useOpenSign(){
  const [open,setOpen]=useState<string|null>(null),root=useRef<HTMLElement|null>(null)
  useEffect(()=>{
    if(open===null)return
    const close=(event:Event)=>{const owner=(event.target as Element)?.closest?.('[data-sign-owner]')?.getAttribute('data-sign-owner');const insidePortal=owner?root.current?.contains(document.getElementById(owner)):false;if(event instanceof KeyboardEvent?event.key==='Escape':!root.current?.contains(event.target as Node)&&!insidePortal)setOpen(null)}
    document.addEventListener('mousedown',close);document.addEventListener('keydown',close)
    return()=>{document.removeEventListener('mousedown',close);document.removeEventListener('keydown',close)}
  },[open])
  return {open,root,toggle:(key:string)=>setOpen(current=>current===key?null:key)}
}

/** Only open apparatus notes allocate viewport observers; ordinary script signs stay cheap. */
function AnchoredApparatusPopover({anchor,children}:{anchor:RefObject<HTMLSpanElement|null>;children:ReactElement}){
  const popover=useRef<HTMLSpanElement>(null)
  const [bounds,setBounds]=useState({left:12,top:12,width:360,maxHeight:400})
  useLayoutEffect(()=>{
    if(!anchor.current||!popover.current)return
    const place=()=>{
      const a=anchor.current;if(!a||!popover.current)return
      const margin=12,width=Math.min(360,Math.max(1,window.innerWidth-2*margin)),maxHeight=Math.max(1,window.innerHeight-2*margin)
      const rect=a.getBoundingClientRect(),height=Math.min(popover.current.scrollHeight,maxHeight)
      const left=Math.max(margin,Math.min(rect.left,window.innerWidth-width-margin))
      const preferred=rect.bottom+6+height<=window.innerHeight-margin?rect.bottom+6:rect.top-height-6
      const top=Math.max(margin,Math.min(preferred,window.innerHeight-height-margin))
      setBounds(old=>old.left===left&&old.top===top&&old.width===width&&old.maxHeight===maxHeight?old:{left,top,width,maxHeight})
    }
    place();window.addEventListener('resize',place);window.addEventListener('scroll',place,true)
    const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(place);observer?.observe(popover.current)
    return()=>{observer?.disconnect();window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true)}
  },[anchor])
  return createPortal(cloneElement(children as ReactElement<{ref?:RefObject<HTMLSpanElement|null>;style?:Record<string,unknown>}>,{ref:popover,style:{position:'fixed',...bounds}}),document.body)
}

function Sign({id,open,onToggle,rows,className,title,children,sigla,anchored,currentBook,onOpenReference,language}:{id:string;open:boolean;onToggle(id:string):void;rows:Row[];className:string;title?:string;children:ReactNode;sigla?:ReadonlyArray<ApparatusSiglum>;/** Keep the popover inside the window (portal + fixed position) even without sigla. */anchored?:boolean;currentBook?:string;onOpenReference?(location:DocumentLocation):void;language?:UiLanguage}){
  const anchor=useRef<HTMLSpanElement>(null),owner=useId(),inWindow=Boolean(sigla)||Boolean(anchored)
  const [meaning,setMeaning]=useState<string|null>(null)
  const animated=className==='manuscript-marker',[visible,setVisible]=useState(open)
  useEffect(()=>{if(open||!animated){setVisible(open);return}const timer=setTimeout(()=>setVisible(false),100);return()=>clearTimeout(timer)},[open,animated])
  const dialog=(animated?visible:open)&&rows.length>0?<span data-sign-owner={owner} className={`sign-popover${open?'':' closing'}${inWindow?' apparatus-popover anchored-apparatus-popover':''}`} role="dialog" aria-hidden={!open} onClick={event=>event.stopPropagation()}><span className="sign-note-list">{rows.map(([label,value,translationLanguage],i)=><span key={i} className={label?(sigla&&(label==='차이:'||label==='Difference:')?'apparatus-difference-row':undefined):'unlabelled'}>{label&&<span className="sign-note-label">{label}</span>}<span className="sign-note-text">{onOpenReference&&['Greek','Hebrew','Greek / Hebrew'].includes(label)?<CatssReferenceText text={value} side={label==='Hebrew'?'hebrew':'greek'} currentBook={currentBook} onOpen={onOpenReference} language={language}/>:sigla&&(label==='차이:'||label==='Difference:')?<span dir="auto">{value}</span>:sigla?<span dir={translationLanguage==='he'||!translationLanguage?'rtl':'ltr'} lang={translationLanguage??'he'} className={translationLanguage&&translationLanguage!=='he'?'apparatus-translation':undefined}><ApparatusInline text={value} sigla={sigla} onMeaning={value=>setMeaning(current=>current===value?null:value)}/></span>:<span dir="auto" lang={translationLanguage} className={translationLanguage&&translationLanguage!=='he'?'apparatus-translation':undefined}>{value}</span>}</span></span>)}</span>{meaning&&<span className="siglum-explanation" dir="ltr">{meaning}</span>}</span>:null
  return <span ref={anchor} id={owner} className={`${className} script-sign${open?' open':''}`} title={open?undefined:title} role="button" tabIndex={0} onClick={event=>{event.stopPropagation();onToggle(id)}} onKeyDown={event=>{if(event.target!==event.currentTarget)return;if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();onToggle(id)}}}>
    {children}
    {inWindow&&dialog?<AnchoredApparatusPopover anchor={anchor}>{dialog}</AnchoredApparatusPopover>:dialog}
  </span>
}

/** ORACC cuneiform: direct signs in full ink, map-derived lighter, damaged faded, unidentified as a hollow box. */
export function CuneiformLine({signs,language,compact=false,period,documentId}:{signs:CuneiformSign[];language:UiLanguage;compact?:boolean;period?:unknown;documentId?:string}){
  const ko=language==='ko',{open,root,toggle}=useOpenSign()
  const periodFont = cuneiformFontForPeriod(period, documentId)
  useCuneiformFont(periodFont, signs.length > 0)
  const rows=(sign:CuneiformSign):Row[]=>[...(sign.value?[[ko?'음가':'Reading',sign.value] as Row]:[]),...(sign.name?[[ko?'기호 이름':'Sign name',sign.name] as Row]:[]),...(sign.source==='missing'?[[ko?'쐐기문자':'Sign',ko?'미상':'not identified'] as Row]:[]),...(sign.broken?[[ko?'상태':'State',sign.broken==='missing'?(ko?'소실':'lost'):(ko?'손상':'damaged')] as Row]:[])]
  return <p ref={root as never} className={`cuneiform-line${compact?' cuneiform-compact':''}`} data-script={periodFont} lang="akk-Xsux" dir="ltr">{signs.map((sign,index)=><Sign key={index} id={String(index)} open={open===String(index)} onToggle={toggle} rows={rows(sign)} className={`cuneiform-sign cuneiform-${sign.source}${sign.broken?` cuneiform-broken-${sign.broken}`:''}${sign.wordStart?' word-start':''}`} title={sign.value??undefined}>{sign.text||'⬚'}</Sign>)}</p>
}

/** Egyptian hieroglyphs, word by word; each glyph shows its Gardiner number and the word's own codes from the source. */
export function HieroglyphText({words,language,className=''}:{words:ScriptWord[];language:UiLanguage;className?:string}){
  const ko=language==='ko',{open,root,toggle}=useOpenSign()
  return <span ref={root as never} className={`hieroglyph-text ${className}`} lang="egy-Egyp" dir="ltr">{words.map((word,wordIndex)=><span key={wordIndex} className="hieroglyph-word">{Array.from(word.text).map((glyph,glyphIndex)=>{
    const id=`${wordIndex}:${glyphIndex}`,code=GARDINER[glyph]
    if(!code&&!/\p{Script=Egyptian_Hieroglyphs}/u.test(glyph))return <span key={id}>{glyph}</span>
    const rows:Row[]=[...(code?[[ko?'가디너 부호':'Gardiner',code] as Row]:[]),...(word.word?[[ko?'단어':'Word',word.word] as Row]:[]),...(word.gardiner?[[ko?'단어 전체':'Whole word',word.gardiner] as Row]:[])]
    return <Sign key={id} id={id} open={open===id} onToggle={toggle} rows={rows} className="hieroglyph-sign" title={code}>{glyph}</Sign>
  })}{wordIndex<words.length-1?' ':''}</span>)}</span>
}

/** Hittite TLHdig line cuneiform: the source has no per-sign data, so a click shows the line's transliteration. */
export function HittiteCuneiform({text,transliteration,language,line=false,className='',scriptLanguage}:{text:string;transliteration?:string;language:UiLanguage;line?:boolean;className?:string;scriptLanguage?:string}){
  const ko=language==='ko',{open,root,toggle}=useOpenSign()
  const font = /^(?:hit|hitt|hittite)$/i.test(scriptLanguage?.trim() ?? '') ? 'ullikummiA' : 'noto'
  useCuneiformFont(font, Boolean(text))
  const rows:Row[]=[...(transliteration?[['',transliteration] as Row]:[]),...(line?[[ko?'범위':'Scope',ko?'이 단어가 있는 행 전체':'Whole line of this word'] as Row]:[])]
  return <span ref={root as never} className={`cuneiform-text ${className}`} data-script={font} lang="hit-Xsux" dir="ltr"><Sign id="line" open={open==='line'} onToggle={toggle} rows={rows} className="hittite-line-sign">{text}</Sign></span>
}

// ── Manuscript marks (DSS letters, Targum segments) ────────────────────────────────────────────────────────────────────────────
// Each kind of note has its own symbol, shown at the word's top-left like the Aleppo apparatus marks (several notes → several symbols).
// Reconstructed letters and lacunae are shown by colour/ellipsis only and get no symbol.
export const DSS_MARKS:Array<{key:keyof DssSign;symbol:string;ko:string;en:string;fallback?:[string,string]}>=[
  {key:'u',symbol:'?',ko:'판독 불확실',en:'Uncertain reading'},
  {key:'c',symbol:'*',ko:'필사자 수정',en:'Scribal correction'},
  {key:'x',symbol:'×',ko:'필사자 삭제',en:'Removed by the scribe'},
  {key:'alt',symbol:'/',ko:'대체 판독',en:'Alternative reading'},
  {key:'paleo',symbol:'P',ko:'고대 히브리 문자',en:'Paleo-Hebrew script'},
  {key:'v',symbol:'v',ko:'빈칸(vacat)',en:'Vacat',fallback:['필사자가 비워 둔 자리','space left by the scribe']},
]
const DSS_UNMARKED:typeof DSS_MARKS=[
  {key:'ill',symbol:'',ko:'판독 불가 흔적',en:'Illegible trace',fallback:['글자 흔적만 남음','only a trace of a letter']},
  {key:'r',symbol:'',ko:'편집자 복원',en:'Reconstructed by the editor'},
  {key:'lac',symbol:'',ko:'결락',en:'Lacuna',fallback:['사본이 떨어져 나간 자리','lost in the manuscript']},
]
export function dssNotes(signs:DssSign[],language:UiLanguage):{rows:Row[];symbols:string}{
  const ko=language==='ko',rows:Row[]=[];let symbols=''
  for(const mark of [...DSS_MARKS,...DSS_UNMARKED]){
    const found=signs.filter(sign=>sign[mark.key]);if(!found.length)continue
    if(mark.symbol)symbols+=mark.symbol
    rows.push([`${mark.symbol?mark.symbol+' ':''}${ko?mark.ko:mark.en}`,found.map(sign=>sign.g).join('')||(mark.fallback?.[ko?0:1]??'')])
  }
  return {rows,symbols}
}
export const TARGUM_MARK_INFO:Record<TargumMark,{symbol:string;ko:string;en:string}>={
  variant:{symbol:'V',ko:'이문 · 다른 독법',en:'Variant reading'},
  addition:{symbol:'+',ko:'추가',en:'Added text'},
  editorial_deletion:{symbol:'−',ko:'편집자 삭제',en:'Editorial deletion'},
  scribal_deletion:{symbol:'×',ko:'필사자 삭제',en:'Scribal deletion'},
  interlinear:{symbol:'^',ko:'행간 삽입',en:'Interlinear text'},
  marked_text:{symbol:'!',ko:'원자료의 별도 표지',en:'Marked text'},
  broken_text:{symbol:'#',ko:'손상',en:'Damaged text'},
  incomplete:{symbol:'~',ko:'불완전',en:'Incomplete text'},
}
export function targumNotes(marks:TargumMark[],language:UiLanguage):{rows:Row[];symbols:string}{
  // These describe the retained source segment type, not the authority of a reading.
  // Keep the source wording/details in the DTO; the popup only needs symbol + meaning.
  const info=[...new Set(marks)].map(mark=>TARGUM_MARK_INFO[mark]).filter(Boolean)
  return {rows:info.map(item=>[item.symbol,language==='ko'?item.ko:item.en,language] as Row),symbols:info.map(item=>item.symbol).join('')}
}

// ── Ugaritic (CUC) letter marks: same look as the DSS marks. Restored/missing letters are lighter, uncertain letters are italic like KTU,
// excised/redundant letters are struck; a symbol at the word's top-left opens the notes. Restored letters and missing ones get no symbol.
const UG_MARKS:Array<{key:'u'|'x'|'red'|'rem'|'alt'|'cont';symbol:string;ko:string;en:string}>=[
  {key:'u',symbol:'?',ko:'판독 불확실',en:'Uncertain reading'},
  {key:'x',symbol:'×',ko:'삭제된 기호',en:'Excised sign'},
  {key:'red',symbol:'‖',ko:'불필요한 기호',en:'Redundant sign'},
  {key:'rem',symbol:'!',ko:'편집자 주',en:'Editorial remark'},
  {key:'alt',symbol:'/',ko:'대체 판독',en:'Alternative reading'},
  {key:'cont',symbol:'↵',ko:'다음 줄로 이어짐',en:'Continued across lines'},
]
// emendation values: restored = a damaged/broken sign the editor reconstructs; missing = a sign absent from the text (e.g. omitted by the scribe) that the editor supplies
const UG_UNMARKED:Array<{key:'r'|'lac';ko:string;en:string}>=[{key:'r',ko:'복원 (훼손된 글자)',en:'Restored (damaged sign)'},{key:'lac',ko:'누락 (보충한 글자)',en:'Missing (supplied sign)'}]
export function ugariticNotes(signs:UgariticSign[],_language:UiLanguage):{rows:Row[];symbols:string}{
  const ko=false,rows:Row[]=[];let symbols=''
  for(const mark of UG_MARKS){
    const found=signs.filter(sign=>sign[mark.key]);if(!found.length)continue
    symbols+=mark.symbol
    rows.push([`${mark.symbol} ${ko?mark.ko:mark.en}`,mark.key==='alt'?found.map(sign=>`${sign.g} → ${sign.alt}`).join(', '):found.map(sign=>sign.g).join('')])
  }
  for(const mark of UG_UNMARKED){const found=signs.filter(sign=>sign[mark.key]);if(found.length)rows.push([ko?mark.ko:mark.en,found.map(sign=>sign.g).join('')])}
  return {rows,symbols}
}
// Restored letters are lighter (in the cuneiform line only when they are also uncertain: certain letters look like ordinary ones);
// missing (supplied) letters get the accent colour and a dashed underline, so the two never look alike.
const ugClass=(sign:UgariticSign,script:boolean)=>[sign.r&&(!script||sign.u)&&'dss-recon',sign.lac&&'ug-missing',sign.u&&'ug-uncertain',sign.x&&'dss-removed',sign.red&&'ug-redundant',sign.rem&&'ug-remark'].filter(Boolean).join(' ')||undefined
/** A Ugaritic word letter by letter (transliteration, or the script glyphs when `script`); unmarked letters stay plain text. */
export function UgariticWordText({signs,script=false}:{signs:UgariticSign[];script?:boolean}){
  return <>{signs.map((sign,index)=>{const text=script?(sign.s??sign.g):sign.g,className=ugClass(sign,script);return className?<span key={index} className={className}>{text}</span>:text})}</>
}

/** A DSS word letter by letter: reconstructed letters lighter (no brackets), lacunae as a light ellipsis, removed letters struck. */
export function DssWordText({signs}:{signs:DssSign[]}){
  return <>{signs.map((sign,index)=>sign.lac?<span key={index} className="dss-lacuna">…</span>:sign.ill?<span key={index} className="dss-lacuna">◦</span>:<span key={index} className={[sign.r&&'dss-recon',sign.u&&'dss-uncertain',sign.x&&'dss-removed',sign.paleo&&'dss-paleo'].filter(Boolean).join(' ')||undefined}>{sign.g}</span>)}</>
}

/** AES uses bracketed ellipses for gaps, including tokens without TEI apparatus. */
export function EgyptianGapText({text}:{text:string}){
  return <>{text.split(/(\[(?:\.{3}|…)\])/).map((part,index)=>/^\[(?:\.{3}|…)\]$/.test(part)?<span key={index} className="dss-lacuna" data-egyptian-copy={part}>…</span>:part)}</>
}

/** Styles exact TEI spans and preserves the source spelling for Reader copy. */
export function EgyptianWordText({text,rawXml,language}:{text:string;rawXml:string;language:UiLanguage}){
  const presentation=useMemo(()=>egyptianTextPresentation(text,rawXml),[text,rawXml])
  const display=presentation.runs.map(run=>run.text).join('')
  return <>{presentation.symbols&&<NoteMarker rows={presentation.rows} symbols={presentation.symbols} language={language} className="manuscript-marker-wrap egyptian-marker"/>}<span data-egyptian-copy={display!==text?text:undefined}>{presentation.runs.map((run,index)=>run.faded||run.deleted?<span key={index} className={[run.faded&&'egyptian-critical-faded',run.deleted&&'dss-removed'].filter(Boolean).join(' ')}>{run.text}</span>:run.text)}</span></>
}

/** Mark symbols placed inside the word (which must be position:relative) at its top-left, like `.aleppo-marker`; a click opens the notes. */
export function NoteMarker({rows,symbols,language,className,sigla,currentBook,onOpenReference}:{rows:Row[];symbols:string;language:UiLanguage;className?:string;sigla?:ReadonlyArray<ApparatusSiglum>;currentBook?:string;onOpenReference?(location:DocumentLocation):void}){
  const {open,root,toggle}=useOpenSign()
  return <span ref={root as never} className={className??'manuscript-marker-wrap'}><Sign id="m" open={open==='m'} onToggle={toggle} rows={rows} sigla={sigla} anchored={!className?.includes('egyptian-marker')} currentBook={currentBook} onOpenReference={onOpenReference} language={language} className="manuscript-marker" title={language==='ko'?'사본 표기 보기':'Manuscript notes'}>{Array.from(symbols).map((symbol,index)=>symbol==='^'?<span className="note-marker-caret" key={index}>{symbol}</span>:symbol)}</Sign></span>
}

/** Word-detail rows (dt/dd) for DSS letters or Targum marks. */
export function ManuscriptDetail({dssSigns,targumMarks,ugSigns,egyptianTeiRawXml,language}:{dssSigns?:DssSign[];targumMarks?:TargumMark[];ugSigns?:UgariticSign[];egyptianTeiRawXml?:string;language:UiLanguage}){
  const egyptian=useMemo(()=>egyptianTextPresentation('',egyptianTeiRawXml),[egyptianTeiRawXml])
  const rows=[...(dssSigns?dssNotes(dssSigns,language).rows:[]),...(targumMarks?targumNotes(targumMarks,language).rows:[]),...(ugSigns?ugariticNotes(ugSigns,language).rows:[]),...egyptian.rows]
  return <>{rows.map(([label,value,valueLanguage],index)=><div key={index} className="manuscript-detail-row"><dt>{label}</dt><dd lang={valueLanguage??(dssSigns?'he':undefined)} dir={valueLanguage==='he'?'rtl':'auto'}>{value}</dd></div>)}</>
}
