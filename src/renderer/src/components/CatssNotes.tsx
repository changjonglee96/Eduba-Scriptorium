import type {CatssNote} from '../../../shared/catssNotes'
import {catssReferenceRuns} from '../../../shared/catssReferences'
import type {DocumentLocation,UiLanguage} from '../../../shared/types'
import {splitActionLabel} from '../../../shared/readerLabels'

export function catssNoteText(note:CatssNote){
  return note.description
}

export function CatssReferenceText({text,side,currentBook,onOpen,language='en'}:{text:string;side:'greek'|'hebrew';currentBook?:string;onOpen?(location:DocumentLocation):void;language?:UiLanguage}){
  return <>{catssReferenceRuns(text,side,currentBook).map((run,index)=>run.location&&onOpen?<a key={index} className="catss-reference-link" href="#catss-reference" title={splitActionLabel(language)} onClick={event=>{event.preventDefault();event.stopPropagation();onOpen(run.location!)}}>{run.text}</a>:<span key={index}>{run.text}</span>)}</>
}

export function CatssNoteRows({notes,currentBook,onOpen,language}:{notes?:CatssNote[];currentBook?:string;onOpen?(location:DocumentLocation):void;language?:UiLanguage}){
  return <>{notes?.map((note,index)=><div className="catss-note-row" key={index}>
    <dt>{note.side==='greek'?'Greek':note.side==='hebrew'?'Hebrew':note.side==='both'?'Greek / Hebrew':'CATSS note'}</dt>
    <dd><CatssReferenceText text={catssNoteText(note)} side={note.side==='hebrew'?'hebrew':'greek'} currentBook={currentBook} onOpen={onOpen} language={language}/></dd>
  </div>)}</>
}
