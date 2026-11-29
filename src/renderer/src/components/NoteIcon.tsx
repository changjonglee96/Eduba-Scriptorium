/** Small blank memo-sheet icon (folded corner, no text lines) used wherever a note exists; replaces the old ✎ pencil. Inherits the text colour. */
export function NoteIcon({className='note-icon'}:{className?:string}){
  return <svg className={className} viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true" focusable="false">
    <path d="M3 1.75h7.25L13 4.5v9.75H3z" fill="currentColor" fillOpacity=".14" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
    <path d="M10.25 1.75V4.5H13" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round"/>
  </svg>
}
