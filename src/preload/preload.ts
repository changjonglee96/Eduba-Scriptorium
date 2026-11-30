import {isNativeReaderScroll} from '../shared/nativeReaderScroll'
import { contextBridge, ipcRenderer } from 'electron'
import type { AncientSourcesApi } from '../shared/types'

ipcRenderer.on('window:full-screen', (_event, fullScreen: boolean) => {
  document.documentElement.toggleAttribute('data-native-full-screen', fullScreen)
})

ipcRenderer.on('reader:page-command',(_event,direction:unknown)=>{
  if(direction==='previous'||direction==='next')window.dispatchEvent(new CustomEvent('eduba:reader-page-command',{detail:direction}))
})

ipcRenderer.on('reader:native-scroll-ready',(_event,enabled:unknown)=>{
  document.documentElement.toggleAttribute('data-native-reader-scroll',enabled===true)
})
ipcRenderer.on('reader:native-scroll',(_event,packet:unknown)=>{
  if(isNativeReaderScroll(packet))window.dispatchEvent(new CustomEvent('eduba:native-reader-scroll',{detail:packet}))
})

const api: AncientSourcesApi = {
  lookupGreekToken:(corpus,tokenId)=>ipcRenderer.invoke('lsj:lookup',corpus,tokenId),
  lookupGreekForm:(corpus,form)=>ipcRenderer.invoke('lsj:lookup-form',corpus,form),
  connectCodexApplication:(force,kind)=>ipcRenderer.invoke('codex:connect-application',force,kind),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  readCuneiformFont: id => ipcRenderer.invoke('fonts:cuneiform', id),
  chooseResearchRoot: () => ipcRenderer.invoke('settings:choose-root'),
  saveSettings: settings => ipcRenderer.invoke('settings:save', settings),
  detectCorpora: () => ipcRenderer.invoke('corpora:detect'),
  getDatabaseSchema: corpusId => ipcRenderer.invoke('database:schema', corpusId),
  runReadonlyQuery: request => ipcRenderer.invoke('database:query', request),
  cancelQuery: queryId => ipcRenderer.invoke('database:cancel', queryId),
  simpleSearch: request => ipcRenderer.invoke('search:simple', request),
  getSearchBooks: corpusId => ipcRenderer.invoke('search:books', corpusId),
  getUserParallels:(corpusId,keys,locations)=>ipcRenderer.invoke('userParallels:forUnits',corpusId,keys,locations),
  listParallels:request=>ipcRenderer.invoke('parallels:list',request),
  deleteParallel:request=>ipcRenderer.invoke('parallels:delete',request),
  listUserParallels:()=>ipcRenderer.invoke('userParallels:list'),
  createUserParallels:(source,targets)=>ipcRenderer.invoke('userParallels:create',source,targets),
  deleteUserParallel:id=>ipcRenderer.invoke('userParallels:delete',id),
  hideParallel:request=>ipcRenderer.invoke('userParallels:hide',request),
  unhideParallel:id=>ipcRenderer.invoke('userParallels:unhide',id),
  listHiddenParallels:()=>ipcRenderer.invoke('userParallels:hidden'),
  listAnnotations: corpusId => ipcRenderer.invoke('annotations:list', corpusId),
  saveAnnotation: (target,highlight,note,style,context) => ipcRenderer.invoke('annotations:save', target,highlight,note,style,context),
  listAllAnnotations: () => ipcRenderer.invoke('annotations:all'),
  setAnnotationContext: (target,context) => ipcRenderer.invoke('annotations:context', target,context),
  getLxxHebrewProfile: (lemma, filters) => ipcRenderer.invoke('lxx:hebrew-profile', lemma, filters),
  getLxxProfileOptions: () => ipcRenderer.invoke('lxx:profile-options'),
  getDatabaseStatuses: () => ipcRenderer.invoke('database:statuses'),
  getLxxHebrewOccurrences: (lemma, filters, page, pageSize) => ipcRenderer.invoke('lxx:hebrew-occurrences', lemma, filters, page, pageSize),
  getLxxGreekProfile: (lemma, filters) => ipcRenderer.invoke('lxx:greek-profile', lemma, filters),
  getLxxGreekOccurrences: (lemma, filters, page, pageSize) => ipcRenderer.invoke('lxx:greek-occurrences', lemma, filters, page, pageSize),
  contextTranslations: request => ipcRenderer.invoke('reader:context-translations',request),
  openDocument: request => ipcRenderer.invoke('reader:open',request),
  getBhsParallels: (book,chapter)=>ipcRenderer.invoke('parallels:chapter',book,chapter),
  getParallelChapter: (corpus,book,chapter)=>ipcRenderer.invoke('parallels:corpus-chapter',corpus,book,chapter),
  getParallelPassage: (book,chapter,verse)=>ipcRenderer.invoke('parallels:passage',book,chapter,verse),
  getCrossPassage: (corpus,book,chapter,verse)=>ipcRenderer.invoke('cross:passage',corpus,book,chapter,verse),
  getMishnahLinksForBhsChapter:(book,chapter)=>ipcRenderer.invoke('mishnah-bhs:bhs-chapter',book,chapter),
  searchVerseTranslations:request=>ipcRenderer.invoke('verse-search:translations',request),
  libraryTrail:location=>ipcRenderer.invoke('library:trail',location),
  getMishnahBhsPassage:segmentId=>ipcRenderer.invoke('mishnah-bhs:passage',segmentId),
  getBhsReferencesForMishnahChapter:chapterId=>ipcRenderer.invoke('mishnah-bhs:mishnah-chapter',chapterId),
  browseLibrary: request => ipcRenderer.invoke('library:browse',request),
  getOraccInventory: () => ipcRenderer.invoke('oracc:inventory'),
  readSource: request => ipcRenderer.invoke('source:read', request),
  revealSource: path => ipcRenderer.invoke('source:reveal', path),
  openExternal: url => ipcRenderer.invoke('external:open',url),
  exportFile: request => ipcRenderer.invoke('export:file', request),
  getCodexModels:()=>ipcRenderer.invoke('codex:models'),
  getCodexPreferences:()=>ipcRenderer.invoke('codex:preferences'),
  saveCodexPreferences:preferences=>ipcRenderer.invoke('codex:save-preferences',preferences),
  listConversations:()=>ipcRenderer.invoke('conversations:list'),
  getConversation:id=>ipcRenderer.invoke('conversations:get',id),
  saveConversation:session=>ipcRenderer.invoke('conversations:save',session),
  deleteConversation:id=>ipcRenderer.invoke('conversations:delete',id),
  getActiveConversationId:()=>ipcRenderer.invoke('conversations:active'),
  setActiveConversationId:id=>ipcRenderer.invoke('conversations:set-active',id),
  getCodexStatus: checkService => ipcRenderer.invoke('codex:status', checkService),
  signInCodex: () => ipcRenderer.invoke('codex:sign-in'),
  signOutCodex: () => ipcRenderer.invoke('codex:sign-out'),
  askCodex: async (request, onProgress) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: Parameters<NonNullable<typeof onProgress>>[0]) => {
      if (progress.operationId === request.operationId) onProgress?.(progress)
    }
    if (onProgress) ipcRenderer.on('codex:progress', listener)
    try { return await ipcRenderer.invoke('codex:ask', request) }
    finally { if (onProgress) ipcRenderer.removeListener('codex:progress', listener) }
  },
  cancelCodex: operationId => ipcRenderer.invoke('codex:cancel',operationId),
  onCloseShortcut: handler => { const listener=(_event:unknown,requestId:number)=>ipcRenderer.send('shortcut:close-window-result',requestId,handler()); ipcRenderer.on('shortcut:close-window',listener); return ()=>{ipcRenderer.removeListener('shortcut:close-window',listener)} },
  getAppVersion: () => ipcRenderer.invoke('app:version'),
  ...(process.platform==='darwin'?{checkForUpdates:()=>ipcRenderer.invoke('app:check-for-updates')}:{} )
}

contextBridge.exposeInMainWorld('ancientSources', api)
