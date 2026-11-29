import {app,type BrowserWindow} from 'electron'
import {createRequire} from 'node:module'
import path from 'node:path'
import {isNativeReaderScroll,type NativeReaderScroll} from '../shared/nativeReaderScroll'
interface NativeMonitor {start(handle:Buffer,callback:(event:NativeReaderScroll)=>void):unknown;stop(token:unknown):void}
/** An app-local event monitor; never installs a global hook or requests Accessibility access. */
export function installNativeReaderScroll(window:BrowserWindow):()=>void{
 if(process.platform!=='darwin')return()=>{}
 try{
  const filename=`reader-scroll-darwin-${process.arch}.node`
  const file=app.isPackaged?path.join(process.resourcesPath,'resources/native',filename):path.join(app.getAppPath(),'resources/native',filename)
  const module=createRequire(import.meta.url)(file) as NativeMonitor
  // BrowserWindow.webContents throws after the window's closed event. Capture it
  // while alive, and stop accepting queued native events as soon as teardown starts.
  const contents=window.webContents
  let stopped=false
  const token=module.start(window.getNativeWindowHandle(),event=>{
   if(!stopped&&!window.isDestroyed()&&!contents.isDestroyed()&&isNativeReaderScroll(event)){
    if(process.env.ANCIENT_SOURCES_DEBUG_READER_GESTURES==='1')console.error('[reader-scroll]',JSON.stringify(event))
    contents.send('reader:native-scroll',event)
   }
  })
  if(process.env.ANCIENT_SOURCES_DEBUG_READER_GESTURES==='1')console.error('[reader-scroll] native monitor installed')
  const ready=()=>{if(!stopped&&!contents.isDestroyed())contents.send('reader:native-scroll-ready',true)}
  const stop=()=>{
   if(stopped)return
   stopped=true
   contents.removeListener('did-finish-load',ready)
   contents.removeListener('destroyed',stop)
   module.stop(token)
  }
  contents.on('did-finish-load',ready)
  contents.once('destroyed',stop)
  return stop
 }catch(error){console.warn('Native Reader scroll phase unavailable; using wheel fallback:',error);return()=>{}}
}
