import {claimUpdateNotification,fetchMacUpdate,macUpdateDialogOptions} from './appUpdates'
import {readCuneiformFont} from './cuneiformFonts'
import {installNativeReaderScroll} from './nativeReaderScroll'
import {loadSearchContextTranslations} from './database/searchContextTranslations'
import {isMacFullScreenShortcut} from '../shared/keyboardShortcuts'
import {egyptianTranslationDatabasePath} from './database/egyptianTranslation'
import {classicalGreekTranslationDatabasePath} from './database/classicalGreekTranslation'
import {oraccTranslationDatabasePath} from './database/oraccTranslation'
import {setConfiguredChatGptApp,setConfiguredCodexExecutable,isExecutableFile,chatGptCodexPath} from './codex/executable'
import {validateChatGptApplication,validateCodexExecutable} from './codex/chatgptApplication'
import {isDssSectarianDuplicate} from '../shared/collectionPresentation'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {parallelStorePath,legacyParallelStatePath,migrateParallelStore,parallelsForUnits,deleteParallelPair,listParallelPage,nativeMishnahIntegrated} from './database/parallelStore'
import {createUserParallels,deleteUserParallel,hideParallel,listHiddenParallels,listUserParallels,unhideParallel,userParallelsPath} from './database/userParallels'
import { app, BrowserWindow, dialog, ipcMain, shell, screen, systemPreferences } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CorpusPathRegistry, detectCorpora } from './database/detector'
import { inspectSchema,searchSchema } from './database/schemaInspector'
import { cancelQuery, closeQueryWorkers, runReadonlyQuery } from './database/readonlyExecutor'
import { executeSimpleSearch, clearSearchCaches } from './database/simpleSearch'
import {appendOraccUgaritic} from './database/ugariticOraccSearch'
import {readableUgariticMorphology} from './database/ugariticMorphology'
import {oraccTextsInUgaritCatalog} from './database/ugariticOracc'
import {searchCollectionDomain} from './database/collectionSearch'
import { enrichSearchContexts,loadDocumentReader } from './database/contextReader'
import { browseLibrary } from './database/libraryBrowser'
import { JsonSettingsStore } from './settings/store'
import { ConversationStore } from './conversations/store'
import { CURRENT_USER_DATA_NAME, LEGACY_USER_DATA_NAME, migrateLegacyUserData } from './settings/userDataMigration'
import { exportFile } from './export/exporter'
import { askCodexDirect, cancelDirectResearch } from './codex/directResearchAgent'
import { discoverCodexModels, validateCodexPreferences } from './codex/models'
import { codexBinaryPath, isCodexNotFound } from './codex/executable'
import { getCodexStatus, signInCodex, signOutCodex, type BackendHealth } from './codex/auth'
import type { AppSettings, CodexRequest, CorpusId, DocumentLocation, CorpusStatus, DocumentReaderRequest, ExportRequest, LibraryBrowseRequest, QueryRequest, SimpleSearchRequest } from '../shared/types'
import { APP_DISPLAY_NAME } from '../shared/about'
import { readSource, validateRevealPath } from './source/sourceReader'
import { loadOraccInventory } from './database/oraccInventory'
import { translationDatabasePath } from './database/translationLayer'
import {lookupGreekForm,lookupGreekToken,loadGreekLexiconArticle} from './database/greekLexicon'
import {resolveGreekReferences} from './database/greekLexiconReferences'
import {loadBhsParallels,loadParallelChapter,loadParallelPassage,loadBhsParallelLxxText} from './database/parallels'
import {attachDelitzsch,delitzschDatabasePath} from './database/delitzsch'
import {attachTargumWitness} from './database/targumWitness'
import {attachBhsWitnesses} from './database/bhsWitnesses'
import { attachOraccWordCuneiform } from './database/oraccCuneiform'
import { attachEgyptianSearchHieroglyphs,attachHittiteSearchCuneiform } from './database/scriptLayers'
import {clearResearchFileCache} from './database/researchFile'
import {dssTranslationDatabasePath} from './database/dssTranslation'
import {ugariticTranslationDatabasePaths} from './database/ugariticTranslation'
import {extraBiblicalTranslationDatabasePath} from './database/extraBiblicalTranslation'
import {cairoTranslationDatabasePath} from './database/cairoTranslation'
import {setPassageTranslationSidecars} from './database/passageTranslationStore'
import {searchVerseTranslations} from './database/verseSearch'
import {libraryTrail} from './database/libraryTrail'
import type {VerseSearchRequest} from '../shared/verseSearch'
import {loadCrossPassage} from './database/crossReferences'
import {loadBhsReferencesForMishnahChapter,loadMishnahBhsPassage,loadMishnahLinksForBhsChapter} from './database/mishnahBhsLinks'
import { getLxxGreekOccurrences, getLxxGreekProfile, getLxxHebrewOccurrences, getLxxHebrewProfile } from './database/lxxCatss'
import { runSmokeHarness } from './smokeHarness'
import { searchBooks } from './database/bookScope'
import { listAllAnnotations,listAnnotations,saveAnnotation,setAnnotationContext } from './annotations/store'
import { backfillAnnotationContexts } from './annotations/backfill'
import { closeReadonlyPool,clearFileMemo } from './database/readonlyPool'
import type { AnnotationTarget } from '../shared/annotations'

const dirname = path.dirname(fileURLToPath(import.meta.url))
app.setName(APP_DISPLAY_NAME)
const configuredUserData=process.env.ANCIENT_SOURCES_USER_DATA_PATH
const applicationSupport=app.getPath('appData')
const canonicalUserData=configuredUserData||path.join(applicationSupport,CURRENT_USER_DATA_NAME)
if(!configuredUserData){
  const migration=migrateLegacyUserData(path.join(applicationSupport,LEGACY_USER_DATA_NAME),canonicalUserData)
  if(migration.state==='failed')console.error('Legacy user-data migration failed; legacy data was retained.',migration)
}
app.setPath('userData',canonicalUserData)
const corpusPaths = new CorpusPathRegistry()
let store: JsonSettingsStore
let conversations: ConversationStore
let settings: AppSettings
let corpusStatuses: CorpusStatus[] = []

const resourcesPath = () => app.isPackaged ? path.join(process.resourcesPath, 'resources') : path.resolve(dirname, '../../resources')
const databaseRoot=()=>settings.researchRoot
// EDUBA_ANNOTATION_ROOT lets smoke tests write notes/highlights to a scratch folder instead of the user's real file.
const annotationRoot=()=>process.env.EDUBA_ANNOTATION_ROOT||settings.researchRoot||app.getPath('userData')
async function refresh() { clearFileMemo(); clearSearchCaches(); clearResearchFileCache(); corpusStatuses = await detectCorpora(databaseRoot()); corpusPaths.update(corpusStatuses); {const oracc=oraccTranslationDatabasePath(databaseRoot()),extra=extraBiblicalTranslationDatabasePath(databaseRoot());setPassageTranslationSidecars({cairo_geniza:cairoTranslationDatabasePath(databaseRoot()),oracc,cdli:oracc,egyptian:egyptianTranslationDatabasePath(databaseRoot()),extra_biblical:extra,dss_extrabiblical:extra})} const storeFile=parallelStorePath(settings.researchRoot);if(storeFile&&(existsSync(storeFile)||existsSync(legacyParallelStatePath(storeFile)!)))migrateParallelStore(storeFile,legacyParallelStatePath(storeFile),corpusPaths.get('mishnah'),corpusPaths.get('nt')); return corpusStatuses }
function backendHealth(): BackendHealth {
  const availableCorpusCount = corpusStatuses.filter(status => status.state === 'available').length
  if (corpusStatuses.some(status => status.state === 'invalid')) return { state: 'sqlite_error', sqliteHealthy: false, availableCorpusCount, detail: 'One or more corpus databases failed validation.' }
  if (!availableCorpusCount) return { state: 'database_unavailable', sqliteHealthy: true, availableCorpusCount, detail: 'No corpus database is available.' }
  return { state: 'ready', sqliteHealthy: true, availableCorpusCount }
}
const codexOptions = (checkService = false) => ({ checkService, preferences:settings.codex, workingDirectory: settings.researchRoot ?? resourcesPath(), backend: backendHealth() })
const researchServices = () => ({
  resourcesPath: resourcesPath(),
  researchRoot: settings.researchRoot,
  databasePath: (id:CorpusId)=>corpusPaths.get(id),
  sourceRoots: (id: CorpusId) => corpusStatuses.find(status => status.id === id)?.sourceRoots ?? [],
  schema: (id: CorpusId) => inspectSchema(id, corpusPaths.get(id)),
  query: (id: CorpusId, sql: string, params?: unknown[], timeoutMs?:number) => runReadonlyQuery(corpusPaths.get(id), { corpusId: id, sql, params, maxRows: 500, timeoutMs }),
  readSource: (request: import('../shared/types').SourceReadRequest) => readSource(request, corpusStatuses.find(status=>status.id===request.corpusId)?.sourceRoots??[])
})

function friendly(error: unknown) {
  console.error(error)
  const message = error instanceof Error ? error.message : 'Unexpected error'
  if (/timed out/i.test(message)) throw new Error(message)
  if (/read-only|rejected|not permitted/i.test(message)) throw new Error('SQL query rejected')
  throw new Error(message)
}

function handle(channel: string, fn: (...args: any[]) => unknown) {
  ipcMain.handle(channel, async (_event, ...args) => { try { return await fn(...args) } catch (error) { return friendly(error) } })
}

const pendingClose=new Map<number,(handled:boolean)=>void>()
ipcMain.on('shortcut:close-window-result',(_event,requestId:number,handled:boolean)=>{const resolve=pendingClose.get(requestId);pendingClose.delete(requestId);resolve?.(Boolean(handled))})


/** Test/dev only: ANCIENT_SOURCES_TEST_DISPLAY=secondary (or a display index) opens the window centred on that monitor.
 * Unset in a normal launch, so the default placement is unchanged. */
function testDisplayBounds(width:number,height:number){
  const wanted=process.env.ANCIENT_SOURCES_TEST_DISPLAY
  if(!wanted)return {}
  const displays=screen.getAllDisplays(),primary=screen.getPrimaryDisplay()
  const target=wanted==='secondary'?displays.find(display=>display.id!==primary.id):displays[Number(wanted)]
  if(!target)return {}
  const area=target.workArea
  return {x:area.x+Math.max(0,Math.round((area.width-width)/2)),y:area.y+Math.max(0,Math.round((area.height-height)/2))}
}

/** Last window bounds and maximized state, restored on the next launch (ignored in test-display runs). Full screen is not restored,
 *  as in other Mac apps: a window closed in full screen reopens as the window it was before entering full screen. */
type WindowState={x:number;y:number;width:number;height:number;maximized?:boolean}
const windowStatePath=()=>path.join(app.getPath('userData'),'window-state.json')
function loadWindowState():WindowState|null{
  if(process.env.ANCIENT_SOURCES_TEST_DISPLAY)return null
  try{
    const state=JSON.parse(readFileSync(windowStatePath(),'utf8')) as WindowState
    if(![state.x,state.y,state.width,state.height].every(Number.isFinite))return null
    // Only reuse bounds that still overlap a connected display (a monitor may have been unplugged).
    const visible=screen.getAllDisplays().some(({workArea:a})=>state.x<a.x+a.width&&state.x+state.width>a.x&&state.y<a.y+a.height&&state.y+state.height>a.y)
    return visible?state:null
  }catch{return null}
}
// A maximized window opens directly at its display's work area: calling maximize() after creation animates the zoom.
function initialBounds(state:WindowState){
  if(!state.maximized)return {x:state.x,y:state.y,width:state.width,height:state.height}
  const {workArea}=screen.getDisplayMatching({x:state.x,y:state.y,width:state.width,height:state.height})
  return {...workArea}
}
function trackWindowState(window:BrowserWindow,savedMaximized?:boolean){
  if(process.env.ANCIENT_SOURCES_TEST_DISPLAY)return
  // In full screen isMaximized() describes the full-screen window, so the last state outside it is kept: it starts from the saved state
  // (a window restored at work-area size is not reported maximized before it is shown) and follows maximize/unmaximize outside full screen.
  let maximized=Boolean(savedMaximized),fullScreen=false
  window.on('maximize',()=>{if(!fullScreen&&!window.isFullScreen())maximized=true})
  window.on('unmaximize',()=>{if(!fullScreen&&!window.isFullScreen())maximized=false})
  window.on('enter-full-screen',()=>{fullScreen=true})
  window.on('leave-full-screen',()=>{fullScreen=false})
  window.on('close',()=>{
    try{writeFileSync(windowStatePath(),JSON.stringify({...window.getNormalBounds(),maximized:fullScreen||window.isFullScreen()?maximized:window.isMaximized()}))}catch{/* best effort */}
  })
}

let updateLookup:ReturnType<typeof fetchMacUpdate>|undefined
let updateDialogOpen=false
async function checkForMacUpdates(window:BrowserWindow,manual:boolean){
  if(process.platform!=='darwin'||window.isDestroyed()||updateDialogOpen)return
  const ko=settings.language==='ko'
  const pending=updateLookup??=fetchMacUpdate(app.getVersion())
  try{
    const update=await pending
    if(window.isDestroyed()||updateDialogOpen)return
    updateDialogOpen=true
    try{
      if(!update){
        if(manual)await dialog.showMessageBox(window,{type:'info',message:ko?'새 버전이 없습니다.':'No new version is available.'})
        return
      }
      // Manual checks still offer the same version after dismissal.
      if(!await claimUpdateNotification(app.getPath('userData'),update.version)&&!manual)return
      if(window.isDestroyed())return
      const {response}=await dialog.showMessageBox(window,macUpdateDialogOptions(update.version,settings.language))
      if(response===0)await shell.openExternal(update.url)
    }finally{updateDialogOpen=false}
  }catch{
    if(manual&&!window.isDestroyed()&&!updateDialogOpen)
      await dialog.showMessageBox(window,{type:'warning',message:ko?'업데이트를 확인하지 못했습니다.':'Could not check for updates.',detail:ko?'인터넷 연결을 확인하고 다시 시도하세요.':'Check your internet connection and try again.'})
  }finally{if(updateLookup===pending)updateLookup=undefined}
}

async function createWindow() {
  const saved=loadWindowState()
  const window = new BrowserWindow({
    width: 1380, height: 900, ...testDisplayBounds(1380,900), ...(saved?initialBounds(saved):{}), minWidth: 600, minHeight: 400, title: APP_DISPLAY_NAME,
    ...(process.platform==='darwin'?{titleBarStyle:'hiddenInset' as const,trafficLightPosition:{x:16,y:18}}:{}),
    webPreferences: { preload: path.join(dirname, '../preload/index.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  if(process.env.ANCIENT_SOURCES_DEBUG_RENDERER==='1'){
    console.error('[renderer-debug] window created')
    window.webContents.on('console-message',event=>console.error('[renderer]',event.message))
    window.webContents.on('did-finish-load',()=>console.error('[renderer-debug] loaded',window.webContents.getURL()))
    window.webContents.on('did-fail-load',(_event,code,description)=>console.error('[renderer-debug] load failed',code,description))
    window.webContents.on('render-process-gone',(_event,details)=>console.error('[renderer-debug] process gone',details.reason))
  }
  trackWindowState(window,saved?.maximized)
  const stopNativeReaderScroll=installNativeReaderScroll(window)
  window.once('closed',stopNativeReaderScroll)
  if (process.platform === 'darwin') {
    const sendFullScreen = (fullScreen: boolean) => window.webContents.send('window:full-screen', fullScreen)
    window.on('enter-full-screen', () => sendFullScreen(true))
    window.on('leave-full-screen', () => sendFullScreen(false))
    window.webContents.on('did-finish-load', () => sendFullScreen(window.isFullScreen()))
  }
  // Links never open inside the app: https pages go to the default browser, and the app window never navigates away from itself.
  window.webContents.setWindowOpenHandler(({url})=>{try{if(new URL(url).protocol==='https:')void shell.openExternal(url)}catch{/* not a URL */}return {action:'deny'}})
  window.webContents.on('will-navigate',(event,url)=>{if(url!==window.webContents.getURL()&&!url.startsWith(process.env.ELECTRON_RENDERER_URL??'file:')){event.preventDefault();try{if(new URL(url).protocol==='https:')void shell.openExternal(url)}catch{/* not a URL */}}})
  // Some mouse drivers send an OS browser command rather than a DOM auxiliary click.
  // Electron emits app-command on Windows/Linux; macOS driver key mappings are handled in Reader.
  window.on('app-command',(_event,command)=>{
    if(command==='browser-backward'||command==='browser-forward')
      window.webContents.send('reader:page-command',command==='browser-backward'?'previous':'next')
  })
  // Cmd/Ctrl+W: close Split View first if it is open, otherwise close the window as usual. The key is intercepted here
  // because the default menu accelerator would close the window before the page could react.
  window.webContents.on('before-input-event',(event,input)=>{
    if(isMacFullScreenShortcut(input,process.platform)){event.preventDefault();if(!input.isAutoRepeat)window.setFullScreen(!window.isFullScreen());return}
    if(input.type!=='keyDown'||input.key.toLowerCase()!=='w'||!(process.platform==='darwin'?input.meta:input.control)||input.shift||input.alt)return
    event.preventDefault()
    if(input.isAutoRepeat)return // Holding W must not count as a second confirmation.
    const requestId=Date.now()
    const fallback=setTimeout(()=>{pendingClose.delete(requestId);if(!window.isDestroyed())window.close()},1500) // renderer not answering → normal close
    pendingClose.set(requestId,handled=>{clearTimeout(fallback);if(!handled&&!window.isDestroyed())window.close()})
    window.webContents.send('shortcut:close-window',requestId)
  })
  if (process.env.ELECTRON_RENDERER_URL) await window.loadURL(process.env.ELECTRON_RENDERER_URL)
  else await window.loadFile(path.join(dirname, '../renderer/index.html'))
  if(process.platform==='darwin'&&app.isPackaged&&!process.env.ANCIENT_SOURCES_USER_DATA_PATH){
    const timer=setTimeout(()=>{void checkForMacUpdates(window,false)},1500)
    window.once('closed',()=>clearTimeout(timer))
  }
}

app.whenReady().then(async () => {
  // App-domain preference: retain macOS overlay scrollbars even if the global
  // preference is Always. Set before creating any BrowserWindow.
  if (process.platform === 'darwin')
    systemPreferences.setUserDefault('AppleShowScrollBars', 'string', 'WhenScrolling')

  store = new JsonSettingsStore(path.join(app.getPath('userData'), 'settings.json'))
  conversations = new ConversationStore(path.join(app.getPath('userData'), 'codex-conversations.json'))
  settings = await store.load()
  setConfiguredChatGptApp(settings.codexAppPath)
  setConfiguredCodexExecutable(settings.codexExecutablePath)
  // Persist the generated sync device id once (the store creates one when missing), before any test override below.
  settings=await store.save(settings)
  if (process.env.ANCIENT_SOURCES_RESEARCH_ROOT) settings = { ...settings, researchRoot: process.env.ANCIENT_SOURCES_RESEARCH_ROOT }
  await refresh()

  if(await runSmokeHarness({app,corpusPaths,settings,researchServices}))return

  handle('settings:get', () => settings)
  handle('fonts:cuneiform', (id:unknown) => readCuneiformFont(databaseRoot(), id))
  handle('settings:choose-root', async () => {
    const picked = await dialog.showOpenDialog({ title: 'Select Corpus Research Root', properties: ['openDirectory'] })
    if (!picked.canceled && picked.filePaths[0]) { settings = await store.save({ ...settings, researchRoot: picked.filePaths[0] }); await refresh() }
    return settings
  })
  handle('settings:save', async (next: AppSettings) => { const rootChanged=settings.researchRoot!==next.researchRoot; settings = await store.save({...next,codex:settings.codex,codexAppPath:settings.codexAppPath,codexExecutablePath:settings.codexExecutablePath}); if(rootChanged)await refresh(); return settings })
  handle('corpora:detect', refresh)
  handle('database:schema', (id: CorpusId) => inspectSchema(id, corpusPaths.get(id)))
  handle('database:query', (request: QueryRequest) => runReadonlyQuery(corpusPaths.get(request.corpusId), request))
  handle('database:cancel', (queryId: string) => cancelQuery(queryId))
  handle('search:books',async(id:CorpusId)=>{
    const primary=await searchBooks(corpusPaths.get(id),id)
    if(id!=='dss'||!corpusStatuses.some(item=>item.id==='dss_extrabiblical'&&item.state==='available'))return primary
    const extra=await searchBooks(corpusPaths.get('dss_extrabiblical'),'dss')
    return [...primary,...extra.filter(item=>isDssSectarianDuplicate(item.label)).map(item=>({...item,label:item.label+'-2'}))].sort((a,b)=>a.label.localeCompare(b.label,undefined,{numeric:true})||(a.scope??'').localeCompare(b.scope??'')||a.id.localeCompare(b.id))
  })
  handle('userParallels:forUnits',(corpusId:CorpusId,keys:string[],locations?:import('../shared/types').DocumentLocation[])=>parallelsForUnits(parallelStorePath(settings.researchRoot),corpusId,keys,locations,corpusPaths.get('oracc')))
  handle('parallels:list',(request:import('../shared/userParallels').ParallelListRequest)=>listParallelPage(parallelStorePath(settings.researchRoot),request,corpusPaths.get('oracc')))
  handle('parallels:delete',(request:import('../shared/userParallels').DeleteParallelRequest)=>deleteParallelPair(parallelStorePath(settings.researchRoot),request))
  handle('userParallels:list',()=>listUserParallels(userParallelsPath(settings.researchRoot)))
  handle('userParallels:create',(source:import('../shared/userParallels').ParallelEndpoint,targets:import('../shared/userParallels').ParallelEndpoint[])=>{const file=parallelStorePath(settings.researchRoot),result=createUserParallels(file,source,targets);if(file)migrateParallelStore(file,legacyParallelStatePath(file),corpusPaths.get('mishnah'),corpusPaths.get('nt'));return result})
  handle('userParallels:delete',(id:number)=>deleteUserParallel(userParallelsPath(settings.researchRoot),id))
  handle('userParallels:hide',(request:import('../shared/userParallels').HideParallelRequest)=>hideParallel(userParallelsPath(settings.researchRoot),request))
  handle('userParallels:unhide',(id:number)=>unhideParallel(userParallelsPath(settings.researchRoot),id))
  handle('userParallels:hidden',()=>listHiddenParallels(userParallelsPath(settings.researchRoot)))
  handle('annotations:list',(id:CorpusId)=>listAnnotations(annotationRoot(),id))
  handle('annotations:save',(target:AnnotationTarget,highlight:boolean,note:string,style?:import('../shared/annotations').HighlightStyle,context?:import('../shared/annotations').AnnotationContext)=>saveAnnotation(annotationRoot(),target,highlight,note,style,context))
  handle('annotations:all',()=>{const root=annotationRoot(),items=listAllAnnotations(root);try{backfillAnnotationContexts(root,items,corpusPaths,settings.language)}catch(error){console.error('Annotation context backfill failed',error)};return items})
  handle('annotations:context',(target:AnnotationTarget,context:import('../shared/annotations').AnnotationContext)=>setAnnotationContext(annotationRoot(),target,context))
  handle('search:simple', (request: SimpleSearchRequest) => Promise.all(request.corpusIds.map(async id => {
    if(id==='dss'||id==='extra_biblical'){
      const available=(corpus:CorpusId)=>corpusStatuses.some(item=>item.id===corpus&&item.state==='available')?corpusPaths.get(corpus):undefined
      return searchCollectionDomain({dss:available('dss'),extra:available('dss_extrabiblical'),iip:available('extra_biblical')},request,id)
    }
    // ORACC Ugaritic texts listed in the Ugarit catalog are searched with Ugarit, not with Akkadian/Sumerian (the DB is unchanged).
    const available=(corpus:CorpusId)=>corpusStatuses.some(item=>item.id===corpus&&item.state==='available')?corpusPaths.get(corpus):undefined,ugaritPath=available('ugaritic'),oraccPath=available('oracc')
    const ugaritOracc=(id==='oracc'||id==='ugaritic')&&ugaritPath&&oraccPath?(()=>{try{return oraccTextsInUgaritCatalog(ugaritPath,oraccPath).map(item=>item.textId)}catch{return []}})():[]
    const corpusOptions=id==='oracc'&&ugaritOracc.length?{...request.corpusOptions,oracc:{projectIds:[],subprojectIds:[],languageCodes:[],periods:[],...request.corpusOptions?.oracc,excludeTextIds:ugaritOracc}}:request.corpusOptions
    const dbPath=corpusPaths.get(id);let found=await executeSimpleSearch(dbPath, searchSchema(id,dbPath), id, request.conditions, request.page, request.pageSize, request.mode,{...corpusOptions,bookScope:request.bookScopes?.[id],exactHebrewForm:request.exactHebrewForm,hittiteMorphologySource:request.corpusOptions?.hittite?.morphologySource??request.hittite?.morphologySource,hittiteLanguage:request.corpusOptions?.hittite?.language??request.hittite?.language,bhsDatabasePath:id==='lxx'&&corpusStatuses.some(item=>item.id==='bhs'&&item.state==='available')?corpusPaths.get('bhs'):undefined});if(found.result&&id!=='bdb')found.result=await enrichSearchContexts(dbPath,id,found.result,id==='oracc'?oraccTranslationDatabasePath(databaseRoot()):undefined);if(found.result&&dbPath){const rows=id==='oracc'?attachOraccWordCuneiform(dbPath,found.result.rows):id==='hittite'?attachHittiteSearchCuneiform(dbPath,found.result.rows):id==='egyptian'?attachEgyptianSearchHieroglyphs(dbPath,found.result.rows):undefined;if(rows)found.result={...found.result,rows}};if(id==='ugaritic'&&ugaritPath&&oraccPath&&ugaritOracc.length)found=await appendOraccUgaritic(found,ugaritPath,oraccPath,request.conditions,request.mode??'strict',request.page,request.pageSize,oraccTranslationDatabasePath(databaseRoot()));if(id==='ugaritic'&&found.result&&dbPath){const file=dbPath;found={...found,result:{...found.result,columns:found.result.columns.filter(column=>column!=='morphology_ids'),rows:found.result.rows.map(({morphology_ids,...row})=>row.morphology_source==='ORACC'||typeof row.morphology!=='string'?row:{...row,morphology_raw:row.morphology,morphology:readableUgariticMorphology(file,row.morphology,morphology_ids)})}}};return found
  })))
  handle('lxx:hebrew-profile', (lemma: string, filters?: import('../shared/types').LxxProfileFilters) => getLxxHebrewProfile(corpusPaths.get('lxx'), corpusPaths.get('bhs'), lemma, filters))
  handle('lxx:profile-options', async () => (await runReadonlyQuery(corpusPaths.get('lxx'), {corpusId:'lxx',sql:"SELECT DISTINCT bhs_book AS book,code AS edition FROM catss_editions WHERE bhs_book IS NOT NULL ORDER BY bhs_book,id",maxRows:200})).rows)
  handle('database:statuses',()=>corpusStatuses)
  handle('parallels:chapter',(book:string,chapter:number)=>loadBhsParallels(parallelStorePath(settings.researchRoot),book,chapter))
  handle('parallels:corpus-chapter',(corpus:'bhs'|'nt',book:string,chapter:number)=>loadParallelChapter(parallelStorePath(settings.researchRoot),corpus,book,chapter))
  handle('library:trail',(location:DocumentLocation)=>libraryTrail(corpusPaths.get(location.corpusId),location))
  handle('verse-search:translations',(request:VerseSearchRequest)=>{const available=(id:CorpusId)=>corpusStatuses.find(item=>item.id===id&&item.state==='available')?corpusPaths.get(id):undefined;return searchVerseTranslations({egyptian:request.corpusId==='egyptian'?available('egyptian'):undefined,egyptianTranslations:request.corpusId==='egyptian'?egyptianTranslationDatabasePath(databaseRoot()):undefined,classicalGreek:request.corpusId==='classical_greek'?available('classical_greek'):undefined,classicalGreekTranslations:request.corpusId==='classical_greek'?classicalGreekTranslationDatabasePath(databaseRoot()):undefined,oracc:['oracc','ugaritic'].includes(request.corpusId)?available('oracc'):undefined,oraccTranslations:['oracc','ugaritic'].includes(request.corpusId)?oraccTranslationDatabasePath(databaseRoot()):undefined,translations:translationDatabasePath(databaseRoot()),bhs:available('bhs'),nt:available('nt'),mishnah:available('mishnah'),dss:available('dss'),dssTranslation:dssTranslationDatabasePath(databaseRoot()),ugaritic:request.corpusId==='ugaritic'?available('ugaritic'):undefined,ugariticTranslations:request.corpusId==='ugaritic'?ugariticTranslationDatabasePaths(databaseRoot()):undefined,iip:request.corpusId==='extra_biblical'?available('extra_biblical'):undefined,extra:request.corpusId==='extra_biblical'?available('dss_extrabiblical'):undefined,extraTranslations:request.corpusId==='extra_biblical'?extraBiblicalTranslationDatabasePath(databaseRoot()):undefined},request)})
  handle('parallels:passage',async(book:string,chapter:number,verse:number)=>{const passage=loadParallelPassage(corpusPaths.get('bhs'),translationDatabasePath(databaseRoot()),book,chapter,verse);return {...passage,lxxText:await loadBhsParallelLxxText(corpusPaths.get('bhs'),corpusStatuses.find(item=>item.id==='lxx'&&item.state==='available')?.path,book,chapter,verse)}})
  handle('cross:passage',async(corpus:'bhs'|'nt',book:string,chapter:number,verse:number)=>{const passage=loadCrossPassage(corpusPaths.get('bhs'),corpusPaths.get('nt'),translationDatabasePath(databaseRoot()),corpus,book,chapter,verse);return corpus==='bhs'?{...passage,lxxText:await loadBhsParallelLxxText(corpusPaths.get('bhs'),corpusStatuses.find(item=>item.id==='lxx'&&item.state==='available')?.path,book,chapter,verse)}:passage})
  handle('mishnah-bhs:bhs-chapter',(book:string,chapter:number)=>nativeMishnahIntegrated(parallelStorePath(settings.researchRoot))?{available:false,byVerse:{}}:loadMishnahLinksForBhsChapter(corpusPaths.get('mishnah'),book,chapter))
  handle('mishnah-bhs:passage',(segmentId:number)=>loadMishnahBhsPassage(corpusPaths.get('mishnah'),segmentId))
  handle('mishnah-bhs:mishnah-chapter',(chapterId:number)=>nativeMishnahIntegrated(parallelStorePath(settings.researchRoot))?{available:false,bySegment:{}}:loadBhsReferencesForMishnahChapter(corpusPaths.get('mishnah'),chapterId))
  handle('lxx:hebrew-occurrences', (lemma: string, filters?: import('../shared/types').LxxProfileFilters, page?: number, pageSize?: number) => getLxxHebrewOccurrences(corpusPaths.get('lxx'), corpusPaths.get('bhs'), lemma, filters, page, pageSize))
  handle('lxx:greek-profile', (lemma: string, filters?: import('../shared/types').LxxProfileFilters) => getLxxGreekProfile(corpusPaths.get('lxx'), lemma, filters, corpusStatuses.some(item=>item.id==='bhs'&&item.state==='available')?corpusPaths.get('bhs'):undefined))
  handle('lxx:greek-occurrences', (lemma: string, filters?: import('../shared/types').LxxProfileFilters, page?: number, pageSize?: number) => getLxxGreekOccurrences(corpusPaths.get('lxx'), lemma, filters, page, pageSize, corpusStatuses.some(item=>item.id==='bhs'&&item.state==='available')?corpusPaths.get('bhs'):undefined))
  handle('lsj:lookup',(corpus:'lxx'|'nt',tokenId:string|number)=>{
    if(corpus!=='lxx'&&corpus!=='nt')throw new Error('Automatic LSJ lookup supports LXX and NT only')
    if(!corpusStatuses.some(item=>item.id==='lsj'&&item.state==='available'))return {state:'unavailable',entries:[]}
    return lookupGreekToken(corpusPaths.get('lsj'),corpusPaths.get(corpus),corpus,tokenId)
  })
  handle('lsj:lookup-form',(corpus:'lxx'|'nt',form:string)=>{
    if(corpus!=='lxx'&&corpus!=='nt')throw new Error('Automatic LSJ lookup supports LXX and NT only')
    if(!corpusStatuses.some(item=>item.id==='lsj'&&item.state==='available'))return {state:'unavailable',entries:[]}
    return lookupGreekForm(corpusPaths.get('lsj'),corpusPaths.get(corpus),corpus,form)
  })
  handle('reader:context-translations',(request:DocumentReaderRequest)=>loadSearchContextTranslations(corpusPaths.get(request.corpusId),request,databaseRoot()))
  handle('reader:open',async(request:DocumentReaderRequest)=>{const data=await (request.corpusId==='lsj'?loadGreekLexiconArticle(corpusPaths.get('lsj'),String(request.location.documentId??request.location.contextUnitId),html=>resolveGreekReferences(html,Object.fromEntries(corpusStatuses.filter(item=>item.state==='available').map(item=>[item.id,item.path])))):loadDocumentReader(corpusPaths.get(request.corpusId),request,translationDatabasePath(databaseRoot()),{egyptianTranslations:request.corpusId==='egyptian'?egyptianTranslationDatabasePath(databaseRoot()):undefined,classicalGreekTranslations:request.corpusId==='classical_greek'?classicalGreekTranslationDatabasePath(databaseRoot()):undefined,oraccTranslations:['oracc','cdli'].includes(request.corpusId)?oraccTranslationDatabasePath(databaseRoot()):undefined,cairoTranslations:request.corpusId==='cairo_geniza'?cairoTranslationDatabasePath(databaseRoot()):undefined,iip:corpusStatuses.find(item=>item.id==='extra_biblical'&&item.state==='available')?corpusPaths.get('extra_biblical'):undefined,extra:corpusStatuses.find(item=>item.id==='dss_extrabiblical'&&item.state==='available')?corpusPaths.get('dss_extrabiblical'):undefined,bdb:corpusStatuses.find(item=>item.id==='bdb'&&item.state==='available')?corpusPaths.get('bdb'):undefined,cdli:corpusStatuses.find(item=>item.id==='cdli'&&item.state==='available')?corpusPaths.get('cdli'):undefined,oracc:corpusStatuses.find(item=>item.id==='oracc'&&item.state==='available')?corpusPaths.get('oracc'):undefined,ugaritic:request.corpusId==='oracc'&&corpusStatuses.find(item=>item.id==='ugaritic'&&item.state==='available')?corpusPaths.get('ugaritic'):undefined,lxx:corpusStatuses.find(item=>item.id==='lxx'&&item.state==='available')?corpusPaths.get('lxx'):undefined,dss:corpusStatuses.find(item=>item.id==='dss'&&item.state==='available')?corpusPaths.get('dss'):undefined,bhs:corpusStatuses.find(item=>item.id==='bhs'&&item.state==='available')?corpusPaths.get('bhs'):undefined,dssTranslation:request.corpusId==='dss'?dssTranslationDatabasePath(databaseRoot()):undefined,ugariticTranslations:request.corpusId==='ugaritic'?ugariticTranslationDatabasePaths(databaseRoot()):undefined,extraTranslations:['extra_biblical','dss_extrabiblical'].includes(request.corpusId)?extraBiblicalTranslationDatabasePath(databaseRoot()):undefined,parallels:parallelStorePath(settings.researchRoot)}));const available=(id:'sp'|'dss'|'aleppo')=>corpusStatuses.find(item=>item.id===id&&item.state==='available')?corpusPaths.get(id):undefined;return attachTargumWitness(attachBhsWitnesses(attachDelitzsch(data,delitzschDatabasePath(databaseRoot())),{sp:available('sp'),dss:available('dss'),aleppo:available('aleppo'),bhs:corpusPaths.get('bhs'),translations:translationDatabasePath(databaseRoot())}),corpusStatuses.some(s=>s.id==='targum'&&s.state==='available')?corpusPaths.get('targum'):undefined)})
  handle('library:browse',(request:LibraryBrowseRequest)=>browseLibrary(corpusPaths.get(request.corpusId),request,{lxx:corpusStatuses.some(item=>item.id==='lxx'&&item.state==='available')?corpusPaths.get('lxx'):undefined,dss:corpusStatuses.some(item=>item.id==='dss'&&item.state==='available')?corpusPaths.get('dss'):undefined},corpusStatuses.some(item=>item.id==='dss_extrabiblical'&&item.state==='available')?corpusPaths.get('dss_extrabiblical'):undefined,request.corpusId==='ugaritic'&&corpusStatuses.some(item=>item.id==='oracc'&&item.state==='available')?corpusPaths.get('oracc'):undefined))
  handle('oracc:inventory',()=>loadOraccInventory(corpusPaths.get('oracc')))
  handle('source:read', (request: import('../shared/types').SourceReadRequest) => readSource(request, corpusStatuses.find(status=>status.id===request.corpusId)?.sourceRoots??[]))
  handle('source:reveal', async (file: string) => { const safe=await validateRevealPath(file,corpusStatuses.flatMap(status=>status.sourceRoots));shell.showItemInFolder(safe);return true })
  handle('external:open',async(raw:string)=>{const url=new URL(raw);if(url.protocol!=='https:')throw new Error('Only HTTPS external links are allowed.');await shell.openExternal(url.toString());return true})
  handle('export:file', (request: ExportRequest) => exportFile(request))
  const models=async()=>{const binary=codexBinaryPath();if(!binary)return [] as import('../shared/types').CodexModel[];try{return await discoverCodexModels(binary,settings.researchRoot??resourcesPath())}catch(error){if(isCodexNotFound(error)||(error as NodeJS.ErrnoException)?.code==='ENOENT')return [];throw error}} // no Codex installed: empty list, not an error
  handle('conversations:list',()=>conversations.list())
  handle('conversations:get',(id:string)=>conversations.get(String(id)))
  handle('conversations:save',(session:import('../shared/types').ChatSession)=>conversations.save(session))
  handle('conversations:delete',(id:string)=>conversations.remove(String(id)))
  handle('conversations:active',()=>conversations.activeId())
  handle('conversations:set-active',(id:string|null)=>conversations.setActiveId(id===null?null:String(id)))
  handle('codex:models',models)
  handle('codex:preferences',()=>settings.codex??{})
  handle('codex:save-preferences',async (value:import('../shared/types').CodexPreferences)=>{const codex=validateCodexPreferences(value,value.model?await models():[]);settings=await store.save({...settings,codex});return codex})
  let choosingApplication:Promise<{status:'selected'|'cancelled'|'error';appPath?:string;detail?:string}>|null=null
  handle('codex:connect-application',(force=false,kind:'application'|'cli'='application')=>{
    if(!force&&settings.codexExecutablePath&&isExecutableFile(settings.codexExecutablePath))return {status:'selected'}
    if(!force&&settings.codexAppPath&&chatGptCodexPath(settings.codexAppPath))return {status:'selected',appPath:settings.codexAppPath}
    if(choosingApplication)return choosingApplication
    choosingApplication=(async()=>{
      const ko=settings.language==='ko'
      const options:Electron.OpenDialogOptions={title:kind==='cli'?(ko?'Codex 실행 파일을 선택하세요':'Select the Codex executable'):(ko?'Codex에 연결할 ChatGPT 앱을 선택하세요':'Select the ChatGPT application for Codex'),defaultPath:kind==='cli'?app.getPath('home'):'/Applications',properties:['openFile'],...(kind==='application'?{filters:[{name:'ChatGPT / Codex Application',extensions:['app']}]}:{})}
      const parent=BrowserWindow.getFocusedWindow()
      const picked=parent?await dialog.showOpenDialog(parent,options):await dialog.showOpenDialog(options)
      if(picked.canceled||!picked.filePaths[0])return {status:'cancelled' as const}
      const selected=picked.filePaths[0]
      try{
        if(kind==='cli'){await validateCodexExecutable(selected);settings=await store.save({...settings,codexExecutablePath:selected,codexAppPath:undefined});setConfiguredCodexExecutable(selected);setConfiguredChatGptApp(undefined)}
        else {await validateChatGptApplication(selected);settings=await store.save({...settings,codexAppPath:selected,codexExecutablePath:undefined});setConfiguredChatGptApp(selected);setConfiguredCodexExecutable(undefined)}
        return {status:'selected' as const,appPath:selected}
      }catch(error){
        const code=error instanceof Error?error.message:''
        const detail=code==='CHATGPT_APP_INVALID'?(ko?'ChatGPT.app을 선택해 주세요.':'Please select ChatGPT.app.'):
          code==='CHATGPT_CODEX_MISSING'?(ko?'선택한 ChatGPT 앱에서 Codex 실행 파일을 찾지 못했습니다. ChatGPT를 업데이트하거나 별도로 설치한 Codex CLI를 선택해 주세요.':'No Codex executable was found in the selected ChatGPT application. Update ChatGPT or select an installed Codex CLI.'):
          (ko?'선택한 ChatGPT의 Codex를 실행하지 못했습니다. 앱 업데이트와 macOS 호환성을 확인해 주세요.':'The selected ChatGPT Codex executable could not run. Check its update and macOS compatibility.')
        return {status:'error' as const,detail}
      }
    })().finally(()=>{choosingApplication=null})
    return choosingApplication
  })
  handle('codex:status', (checkService = false) => getCodexStatus(codexOptions(checkService)))
  handle('codex:sign-in', () => signInCodex(codexOptions(true)))
  handle('codex:sign-out', () => signOutCodex(codexOptions(false)))
  ipcMain.handle('codex:ask', async (event, request: CodexRequest) => {
    try { return await askCodexDirect(request, {...researchServices(),preferences:settings.codex}, progress => event.sender.send('codex:progress', progress)) }
    catch (error) { return friendly(error) }
  })
  handle('codex:cancel',(operationId:string)=>cancelDirectResearch(operationId))
  handle('app:version', () => app.getVersion())
  if(process.platform==='darwin')ipcMain.handle('app:check-for-updates',event=>{
    const window=BrowserWindow.fromWebContents(event.sender)
    if(window)return checkForMacUpdates(window,true)
  })

  await createWindow()
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) void createWindow() })
})

app.on('will-quit',()=>{closeReadonlyPool();closeQueryWorkers()})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
