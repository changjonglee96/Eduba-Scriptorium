import type {ContextToken,DocumentLocation,UiLanguage} from '../../../shared/types'
import type {ApparatusSiglum} from '../../../shared/aleppoSigla'
import {catssNoteText} from './CatssNotes'
import {CollectionTokenText} from './CollectionSourceNotes'
import {aleppoMasorahRows,aleppoMasorahSymbols} from '../../../shared/aleppoNotes'
import {DssWordText,EgyptianWordText,NoteMarker,UgariticWordText,dssNotes,targumNotes,ugariticNotes} from './ScriptSigns'

export const ALEPPO_TYPE:Record<string,[string,string]>={consonantal:['자음','Consonantal'],orthographic:['철자','Orthographic'],vocalization:['모음','Vocalization'],accent:['악센트','Accent'],dagesh:['다게쉬','Dagesh'],maqaf:['마케프','Maqaf'],paseq:['파섹','Paseq'],word_division:['단어 구분','Word division'],ketiv_qere:['크티브/크레','Ketiv/Qere'],layout:['배치','Layout'],meteg:['메텍(가야)','Meteg (gaʿya)'],paragraph:['단락 구분','Paragraph division'],other:['기타','Other']}

/** Shared by the Reader and linked-passage popups; never strip editorial notation by regexp. */
export function manuscriptTokenNotes(token:ContextToken,language:UiLanguage){
  const dss=token.dssSigns?dssNotes(token.dssSigns,language):undefined,ug=token.ugSigns?ugariticNotes(token.ugSigns,language):undefined,tg=token.targumMarks?targumNotes(token.targumMarks,language):undefined
  const apparatus=token.apparatus??[],masorah=token.masorahNotes??[],catss=token.catssNotes??[],collectionMarks=token.sourceTextMarks??[]
  const symbols=(dss?.symbols??'')+(ug?.symbols??'')+(tg?.symbols??'')+[...new Set([...apparatus.filter(note=>note.wordIds[0]===Number(token.id)).map(note=>note.marker),...aleppoMasorahSymbols(masorah)])].join('')+catss.map(note=>note.symbol).filter(Boolean).join('')+collectionMarks.map(mark=>mark.symbol).join('')+(token.editorialNote?(token.editorialNote.kind==='addition'?'+':'V'):'')
  const ko=language==='ko'
  const rows:Array<[string,string,(UiLanguage|'he')?]>=[...collectionMarks.map(mark=>[mark.title,[mark.text,...Object.entries(mark.attributes).map(([key,value])=>`${key}: ${value}`)].filter(Boolean).join(' · ')] as [string,string]),...(dss?.rows??[]),...(ug?.rows??[]),...(tg?.rows??[]),...apparatus.flatMap(note=>{
    const difference=(ALEPPO_TYPE[note.variantType??'other']??ALEPPO_TYPE.other)[ko?0:1],translation=ko?note.translationKo:note.translationEn
    return [[ko?'차이:':'Difference:',difference],[ko?'각주:':'Note:',note.apparatusOriginal],...(translation?[[ko?'번역:':'Translation:',translation,language]]:[])] as Array<[string,string,UiLanguage?]>
  }),...aleppoMasorahRows(masorah,language),...catss.map(note=>[note.side==='both'?'Greek / Hebrew':note.side==='greek'?'Greek':'Hebrew',catssNoteText(note)] as [string,string]),...(token.editorialNote?[[token.editorialNote.kind==='addition'?'+':'V',token.editorialNote.kind==='addition'?(ko?'추가':'Added text'):(ko?'이문 · 다른 독법':'Variant reading')] as [string,string]]:[])]
  return {symbols,rows,language:apparatus.length||masorah.length?language:catss.length?'en' as const:language,className:apparatus.length||masorah.length?'aleppo-marker':token.ugSigns?'manuscript-marker-wrap ug-marker':undefined}
}
export function ManuscriptToken({text,token,language,sigla,book,onOpenReference,notes:providedNotes}:{text:string;token:ContextToken;language:UiLanguage;sigla?:ReadonlyArray<ApparatusSiglum>;book?:string;onOpenReference?(location:DocumentLocation):void;notes?:ReturnType<typeof manuscriptTokenNotes>}){
  const notes=providedNotes??manuscriptTokenNotes(token,language),deleted=token.targumMarks?.some(mark=>mark.endsWith('_deletion'))
  return <>{notes.symbols&&<NoteMarker currentBook={book} onOpenReference={onOpenReference} rows={notes.rows} symbols={notes.symbols} language={notes.language} sigla={sigla} className={notes.className}/>}{token.sourceTextParts?<CollectionTokenText token={token}/>:token.dssSigns?<DssWordText signs={token.dssSigns}/>:token.ugSigns?<UgariticWordText signs={token.ugSigns}/>:token.egyptianTeiRawXml?<EgyptianWordText text={text} rawXml={token.egyptianTeiRawXml} language={language}/>:deleted?<span className="targum-deleted">{text}</span>:text}</>
}
