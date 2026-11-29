import {offeredCorpus} from './corpusMerge'
import {LIBRARY_CORPORA} from '../../../shared/corpusRegistry'
import type {CSSProperties} from 'react'
import {LIBRARY_VOLUME_DESIGNS} from './libraryVolumeDesigns'
import {NoteIcon} from './NoteIcon'
import type {CorpusDefinition, CorpusId, CorpusStatus, LibraryBrowseResult, LibraryEntry, UiLanguage} from '../../../shared/types'


export function LibraryVolume({definition,status,language,onOpen}:{
  definition:CorpusDefinition;status?:CorpusStatus;language:UiLanguage
  onOpen(id:CorpusId,button:HTMLButtonElement):void
}){
  const available=status?.state==='available',reference=definition.kind==='reference'
  const design=LIBRARY_VOLUME_DESIGNS[definition.id]
  const style={'--volume-paper':design.cover,'--volume-spine':design.spine,'--volume-ink':design.ink,'--volume-trim':design.trim} as CSSProperties
  const unavailable=status?.state==='missing'||status?.state==='invalid'
  return <button type="button" className={`library-volume volume-family-${design.family} ${reference?'reference-volume':''}${unavailable?' corpus-unavailable':''}`} style={style}
    data-corpus-id={definition.id} disabled={!available} aria-label={definition.label}
    onClick={event=>onOpen(definition.id,event.currentTarget)}>
    <span className="volume-spine" aria-hidden="true"><span>{design.abbreviation}</span></span>
    <span className="volume-cover">
      <span className="volume-category">{reference?(language==='ko'?'참고 사전':'REFERENCE'):(language==='ko'?'문헌 코퍼스':'TEXT CORPUS')}</span>
      <span className="volume-mark" aria-hidden="true">{design.mark}</span>
      <strong>{definition.label}</strong>
      <span className="volume-subtitle">{design.subtitle}</span>
      <span className="volume-rule" aria-hidden="true"/>
    </span>
    <span className="volume-pages" aria-hidden="true"/>
  </button>
}

// The user's own notes & highlights: a special last volume (not a corpus), opening the collection view.
const NOTES_STYLE={'--volume-paper':'#f3ead8','--volume-spine':'#7a5230','--volume-ink':'#3a2a1a','--volume-trim':'#c9a46a'} as CSSProperties
function NotesVolume({language,view,onOpen}:{language:UiLanguage;view:'book'|'list';onOpen():void}){
  const ko=language==='ko',title=ko?'메모·하이라이트':'Notes & Highlights'
  if(view==='list')return <button className="library-corpus-row notes-volume-row" data-corpus-id="notes" aria-label={title} title={title} onClick={onOpen}><span className="catalog-list-marker" aria-hidden="true" style={{background:'#f3ead8',color:'#3a2a1a'}}><NoteIcon/></span><strong>{title}</strong><span className="catalog-list-arrow" aria-hidden="true">›</span></button>
  return <button type="button" className="library-volume volume-family-notes notes-volume" style={NOTES_STYLE} data-corpus-id="notes" aria-label={title} onClick={onOpen}>
    <span className="volume-spine" aria-hidden="true"><span>MEMO</span></span>
    <span className="volume-cover">
      <span className="volume-category">{ko?'내 기록':'MY RECORDS'}</span>
      <span className="volume-mark" aria-hidden="true"><NoteIcon/></span>
      <strong>{title}</strong>
      <span className="volume-subtitle">{ko?'모든 코퍼스의 메모와 하이라이트':'Notes and highlights across all corpora'}</span>
      <span className="volume-rule" aria-hidden="true"/>
    </span>
    <span className="volume-pages" aria-hidden="true"/>
  </button>
}

export function LibraryCatalog({statuses,language,onOpen,onOpenNotes,view='book'}:{statuses:CorpusStatus[];language:UiLanguage;view?:'book'|'list';onOpen(id:CorpusId,button:HTMLButtonElement):void;onOpenNotes?():void}){
  const visibleCorpora=LIBRARY_CORPORA.filter(definition=>offeredCorpus(definition.id))
  const ordered=[...visibleCorpora.filter(definition=>definition.id!=='lsj'),...visibleCorpora.filter(definition=>definition.id==='lsj')]
  // Corpora whose database is missing/invalid move to the end (keeping their catalog order) and are greyed; `checking` stays in place.
  const missing=(id:CorpusId)=>{const state=statuses.find(item=>item.id===id)?.state;return state==='missing'||state==='invalid'}
  const catalogCorpora=[...ordered.filter(definition=>!missing(definition.id)),...ordered.filter(definition=>missing(definition.id))]
  return <section className="library-catalog" aria-label={language==='ko'?'코퍼스 서재':'Corpus Catalog'}>
    <div className={view==='book'?'library-volume-grid':'library-corpus-list'}>{catalogCorpora.map(definition=>{
      const status=statuses.find(item=>item.id===definition.id),design=LIBRARY_VOLUME_DESIGNS[definition.id]
      return view==='book'?<LibraryVolume key={definition.id} definition={definition} status={status} language={language} onOpen={onOpen}/>:<button key={definition.id} className={`library-corpus-row${missing(definition.id)?' corpus-unavailable':''}`} data-corpus-id={definition.id} disabled={status?.state!=='available'} aria-label={design.listTitle??definition.label} title={design.listTitle??definition.label} onClick={event=>onOpen(definition.id,event.currentTarget)}>
        <span className="catalog-list-marker" aria-hidden="true" style={{background:design.cover,color:design.ink}}>{design.listAbbreviation??design.abbreviation}</span>
        <strong>{design.listTitle??definition.label}</strong><span className="catalog-list-arrow" aria-hidden="true">›</span>
      </button>
    })}{onOpenNotes&&<NotesVolume language={language} view={view} onOpen={onOpenNotes}/>}</div>
  </section>
}

export function LibraryTableOfContents({title,result,reference,language,displayLabel,onOpen,onOpenInSplit,busy}:{
  title:string;result?:LibraryBrowseResult;reference:boolean;language:UiLanguage;displayLabel(value:string):string
  onOpen(entry:LibraryEntry):void;onOpenInSplit?:(entry:LibraryEntry)=>void;busy:boolean
}){
  return <section className={`library-toc ${reference?'reference-toc':''}`} aria-label={language==='ko'?'목차':'Table of Contents'} aria-busy={busy}>
    <h2 className="sr-only" tabIndex={-1}>{title}</h2>
    <>{result?.documentCount!==undefined&&<p className="library-document-count">{language==='ko'?`총 ${result.documentCount.toLocaleString()}개 문헌`:`${result.documentCount.toLocaleString()} documents`}</p>}</><div className="library-list" inert={busy}>{result?.entries.map(entry=><div className="library-entry" key={`${entry.kind}:${entry.key}`}>
      <button disabled={!entry.child&&!entry.location} onClick={()=>onOpen(entry)}>
        <span className="library-entry-label"><strong>{displayLabel(entry.label)}</strong>{entry.subtitle&&<small>{entry.subtitle.replace(/\b(\d[\d,]*) (?=(?:documents?|tablets?|works?|texts?|entries|books?|chapters?|authors?|inscriptions?|words?|lines?)\b)/g,(_match,count:string)=>Number(count.replaceAll(',','')).toLocaleString()+' ')}</small>}</span>
        <span aria-hidden="true">{entry.child?'›':entry.location?'↗':'—'}</span>
      </button>
      {entry.location&&onOpenInSplit&&<button className="library-split-action" onClick={()=>onOpenInSplit(entry)}>{language==='ko'?'분할 열기':'Open in Split'}</button>}
    </div>)}</div>
    {result&&!result.entries.length&&<p className="muted">{language==='ko'?'이 단계에 표시할 항목이 없습니다.':'No entries at this level.'}</p>}
  </section>
}
