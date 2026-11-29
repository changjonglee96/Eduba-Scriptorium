import type {ContextToken,DocumentReaderData} from '../../../shared/types'
import './collectionSources.css'

export function CollectionTokenText({token}: {token:ContextToken}){
  return <>{token.sourceTextParts?.map((part,index)=><span key={index} className={part.kinds.map(kind=>`collection-mark-${kind}`).join(' ')}>{part.text}</span>)??token.surface}</>
}

/** Source commentary stays at document level; translations use Trans. Reader rows. */
export function CollectionSourceNotes({notes}: {notes:DocumentReaderData['sourceNotes']}){
  if(!notes?.length)return null
  return <section className="collection-source-notes">
    {notes.map(note=><details key={note.id}><summary>{note.title}</summary><p dir="auto">{note.text}</p>{note.url&&<a href={note.url} onClick={event=>{event.preventDefault();void window.ancientSources.openExternal(note.url!)}}>Source</a>}</details>)}
  </section>
}
