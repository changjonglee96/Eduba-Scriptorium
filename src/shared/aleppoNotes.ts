import type {UiLanguage} from './types'

/** MAM notes on Aleppo words beyond its apparatus (`aleppo_notes` in aleppo.sqlite): ketiv/qere notes the apparatus
 *  does not already give, with their Hebrew original and a literal Korean/English translation. Paragraph breaks (פ/ס)
 *  are part of the text itself (word trailers), not notes. */
export type AleppoNoteKind='special_letter'|'ketiv_qere'|'accent_meteg'
export interface AleppoNote {id:number; kind:AleppoNoteKind; marker:string; hebrew:string; original?:string; translationKo?:string; translationEn?:string}

export const ALEPPO_NOTE_KIND:Record<AleppoNoteKind,readonly [string,string]>={special_letter:['특수 글자','Special letter'],ketiv_qere:['케티브/케레','Ketiv/Qere'],accent_meteg:['악센트·메테그','Accent/meteg']}

export const aleppoNoteKindLabel=(note:AleppoNote,language:UiLanguage)=>(ALEPPO_NOTE_KIND[note.kind]??[note.kind,note.kind])[language==='ko'?0:1]
export const aleppoNoteTranslation=(note:AleppoNote,language:UiLanguage)=>language==='ko'?note.translationKo:note.translationEn

/** Popover rows like the MAM apparatus: kind, Hebrew original, literal translation. */
export function aleppoMasorahRows(notes:readonly AleppoNote[],language:UiLanguage):Array<[string,string,UiLanguage?]>{
  const ko=language==='ko'
  return notes.flatMap(note=>{
    const translation=aleppoNoteTranslation(note,language)
    return [[ko?'종류:':'Kind:',aleppoNoteKindLabel(note,language)] as [string,string],...(note.original?[[ko?'각주:':'Note:',note.original] as [string,string]]:[]),...(translation?[[ko?'번역:':'Translation:',translation,language] as [string,string,UiLanguage]]:[])]
  })
}
/** All MAM notes use the apparatus asterisk. */
export const aleppoMasorahSymbols=(notes:readonly AleppoNote[])=>notes.length?'*':''
