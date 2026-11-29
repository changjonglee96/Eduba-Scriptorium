type TopbarIconKind='local'|'codex'|'library'|'settings'

export function TopbarIcon({kind}:{kind:TopbarIconKind}){
  const content={
    local:<><circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 5 5"/></>,
    codex:<><path d="M12 19.5c-2.6-1.7-5.7-2-9-1.2V4.5c3.3-.8 6.4-.5 9 1.2 2.6-1.7 5.7-2 9-1.2v13.8c-3.3-.8-6.4-.5-9 1.2Z"/><path d="M12 5.7v13.8"/></>,
    library:<><path d="M3 4.5h4v15H3zM9 3.5h4v16H9zM15 5h4v14.5h-4zM2 21h20"/><path d="M5 7v8m6-8v8m6-7v7"/></>,
    settings:<><path d="M10 2h4l.5 2.3 1.8.8 2-.9 2.5 2.5-.9 2 .8 1.8L23 11v2l-2.3.5-.8 1.8.9 2-2.5 2.5-2-.9-1.8.8L14 22h-4l-.5-2.3-1.8-.8-2 .9-2.5-2.5.9-2-.8-1.8L1 13v-2l2.3-.5.8-1.8-.9-2 2.5-2.5 2 .9 1.8-.8L10 2Z"/><circle cx="12" cy="12" r="3"/></>
  }[kind]
  return <svg className="topbar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{content}</svg>
}
