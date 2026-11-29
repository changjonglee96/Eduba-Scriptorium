/** Exact modifier matching keeps document Find separate from macOS Full Screen. */
export function isDocumentFindShortcut(event:{key:string;metaKey:boolean;ctrlKey:boolean;altKey:boolean;shiftKey:boolean}):boolean{
  return event.key.toLowerCase()==='f'&&!event.altKey&&!event.shiftKey&&event.metaKey!==event.ctrlKey
}
export function isMacFullScreenShortcut(input:{type:string;key:string;meta:boolean;control:boolean;alt:boolean;shift:boolean},platform:string):boolean{
  return platform==='darwin'&&input.type==='keyDown'&&input.key.toLowerCase()==='f'&&input.meta&&input.control&&!input.alt&&!input.shift
}
