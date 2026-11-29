import {expect,it} from 'vitest'
import {isDocumentFindShortcut,isMacFullScreenShortcut} from '../src/shared/keyboardShortcuts'
it('separates Find from macOS full-screen with exact modifiers',()=>{
 const event={key:'f',metaKey:true,ctrlKey:false,altKey:false,shiftKey:false}
 expect(isDocumentFindShortcut(event)).toBe(true)
 expect(isDocumentFindShortcut({...event,metaKey:false,ctrlKey:true})).toBe(true)
 expect(isDocumentFindShortcut({...event,ctrlKey:true})).toBe(false)
 const input={type:'keyDown',key:'f',meta:true,control:true,alt:false,shift:false}
 expect(isMacFullScreenShortcut(input,'darwin')).toBe(true)
 for(const changed of [{control:false},{meta:false},{alt:true},{shift:true},{type:'keyUp'}])expect(isMacFullScreenShortcut({...input,...changed},'darwin')).toBe(false)
 expect(isMacFullScreenShortcut(input,'win32')).toBe(false)
})
