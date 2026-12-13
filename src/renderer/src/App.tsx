import {writePreference} from './preferences'
import {FailedMemoRecovery} from './components/FailedMemoRecovery'
import {READER_VIEWPORT_WILL_CHANGE} from './components/readerViewportAnchor'
import { updateCdliMerge } from './components/corpusMerge'
import { setParallelHiddenGroups,userParallelsChanged } from './components/userParallelsStore'
import {useContext,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {CORPUS_REGISTRY,isSelectableCorpus} from '../../shared/corpusRegistry'
import type {AppSettings,CodexStatus,CorpusId,CorpusOptions,CorpusStatus,DocumentLocation,UiLanguage} from '../../shared/types'
import {AboutDialog} from './components/AboutDialog'
import {loadLibraryFontScale,loadLibraryReadingWidth,type LibraryFontScale} from './components/LibraryControls'
import {READER_PRESENTATION_EVENT} from './components/ReaderPresentation'
import {normalizeSplitRatio} from './components/workspaceLayout'
import {TopbarIcon} from './components/TopbarIcons'
import {WorkspaceTabContext} from './components/WorkspaceTabContext'
import {useCloseConfirmation} from './components/useCloseConfirmation'
import {WorkspaceTabStrip} from './components/WorkspaceTabStrip'
import {Chat,cloneCorpusOptions,DEFAULT_CORPUS_OPTIONS,Library,LocalSearch,Onboarding,SettingsDialog,Sidebar,t,uid,type PaneId,type WorkspaceMode,type WorkspacePaneState} from './components/WorkspaceComponents'

export * from './components/WorkspaceComponents'
export * from './components/LibraryControls'
export {formatBdbArticleHtml} from './components/bdbPresentation'

export function App() {
  const [tabs,setTabs]=useState([{id:'workspace-1',number:1}]),[active,setActive]=useState('workspace-1')
  const windowClose=useCloseConfirmation()
  const [tabLabels,setTabLabels]=useState(false)
  const [titles,setTitles]=useState<Record<string,string>>({})
  const updateTitle=(id:string,title:string)=>setTitles(current=>current[id]===title?current:{...current,[id]:title})
  const [pendingTab,setPendingTab]=useState<string|null>(null)
  const [closing,setClosing]=useState<string|null>(null)
  const [entering,setEntering]=useState<string[]>([])
  useEffect(()=>{if(!entering.length)return;const timer=setTimeout(()=>setEntering([]),180);return()=>clearTimeout(timer)},[entering])
  const nextNumber=useRef(2),closeTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
  useEffect(()=>()=>{if(closeTimer.current)clearTimeout(closeTimer.current)},[])
  const select=(id:string)=>{windowClose.reset();setPendingTab(null);setActive(id)}
  useEffect(()=>{
    const selectTab=(event:KeyboardEvent)=>{if(!event.metaKey||event.altKey||event.ctrlKey||event.shiftKey||!tabLabels||!['1','2','3','4','5'].includes(event.key))return;const target=tabs[Number(event.key)-1];if(target){event.preventDefault();select(target.id)}}
    window.addEventListener('keydown',selectTab)
    return()=>window.removeEventListener('keydown',selectTab)
  },[tabs,tabLabels])
  const add=()=>{if(closing||pendingTab||tabs.length>=5)return;windowClose.reset();setTabLabels(true);const number=nextNumber.current++,tab={id:`workspace-${number}`,number};setEntering(tabLabels?[tab.id]:[tabs[0].id,tab.id]);setTabs(current=>current.length<5?[...current,tab]:current);setPendingTab(tab.id)}
  useEffect(()=>{const newTab=(event:KeyboardEvent)=>{if(event.metaKey&&!event.ctrlKey&&!event.altKey&&!event.shiftKey&&event.key.toLowerCase()==='t'){event.preventDefault();add()}};window.addEventListener('keydown',newTab);return()=>window.removeEventListener('keydown',newTab)},[tabs,tabLabels,closing,pendingTab])
  const finishClose=(id:string)=>{setClosing(null);if(tabs.length===1){setTabLabels(false);return}const index=tabs.findIndex(tab=>tab.id===id),next=tabs.filter(tab=>tab.id!==id);setTabs(next);setTabLabels(next.length>1);setActive(current=>current===id?next[Math.min(index,next.length-1)].id:current);if(pendingTab===id)setPendingTab(null)}
  const close=(id:string)=>{if(closing)return;setClosing(id);closeTimer.current=setTimeout(()=>{closeTimer.current=null;finishClose(id)},160)}
  return <>{windowClose.notice&&<div className="window-close-notice" role="status">{windowClose.notice==='ko'?'창을 닫으려면 Cmd+W를 한 번 더 누르세요':'Press Cmd+W again to close this window'}</div>}{tabs.map(tab=>{
    const isActive=active===tab.id
    return <WorkspaceTabContext.Provider key={tab.id} value={{id:tab.id,active:isActive,setTitle:title=>updateTitle(tab.id,title)}}>
      <div className="workspace-tab-host" data-workspace-tab={tab.id} hidden={!isActive} inert={!isActive}>
        <WorkspaceApp
          singleTab={tabs.length===1}
          onRequestWindowClose={windowClose.request}
          onReady={()=>{if(pendingTab===tab.id){setActive(tab.id);setPendingTab(null)}}}
          onCloseTab={()=>{if(!tabLabels)return false;close(tab.id);return true}}
          tabActive={isActive}
          tabControls={<WorkspaceTabStrip tabs={tabs} active={active} labels={tabLabels} titles={titles} entering={entering} closing={closing} onSelect={select} onClose={close} onAdd={add}/>}
        />
      </div>
    </WorkspaceTabContext.Provider>
  })}</>
}

function WorkspaceApp({singleTab,tabActive,tabControls,onCloseTab,onReady,onRequestWindowClose}:{singleTab:boolean;onRequestWindowClose(language:UiLanguage):boolean;onReady():void;onCloseTab():boolean;tabActive:boolean;tabControls:import('react').ReactNode}) {
  const appRoot=useRef<HTMLDivElement>(null),activeTab=useRef(tabActive)
  const tabContext=useContext(WorkspaceTabContext),titleReporter=useRef(tabContext.setTitle)
  titleReporter.current=tabContext.setTitle
  activeTab.current=tabActive
  const initialSelected=useMemo(()=>{try{const saved=JSON.parse(localStorage.getItem('ancient-corpus-library-selected-corpora')??'[]') as CorpusId[];return saved.filter(id=>isSelectableCorpus(id)&&CORPUS_REGISTRY.some(corpus=>corpus.id===id))}catch{return []}},[])
  const initialOptions=useMemo(()=>{try{return {...DEFAULT_CORPUS_OPTIONS,...JSON.parse(localStorage.getItem('ancient-corpus-library-corpus-options')??'{}')}}catch{return DEFAULT_CORPUS_OPTIONS}},[])
  const [settings,setSettings]=useState<AppSettings|null>(null), [statuses,setStatuses]=useState<CorpusStatus[]>(CORPUS_REGISTRY.map(c=>({id:c.id,label:c.label,expectedFilename:c.filename,state:'checking',sourceRoots:c.sourceRoots.map(relativePath=>({relativePath,path:relativePath,available:false}))}))), [about,setAbout]=useState(false), [settingsOpen,setSettingsOpen]=useState(false), [version,setVersion]=useState(''), [codex,setCodex]=useState<CodexStatus|null>(null)
  const settingsSaveGeneration=useRef(0),settingsSnapshot=useRef<AppSettings|null>(null)
  useEffect(()=>{const openSettings=(event:KeyboardEvent)=>{if(!tabActive||!event.metaKey||event.ctrlKey||event.altKey||event.shiftKey||event.key!==',')return;event.preventDefault();setSettingsOpen(true)};window.addEventListener('keydown',openSettings);return()=>window.removeEventListener('keydown',openSettings)},[tabActive])
  useLayoutEffect(()=>{if(settings)onReady()},[settings,onReady])
  const [settingsError,setSettingsError]=useState('')

  useEffect(()=>{
    const sync=(event:Event)=>{const next=(event as CustomEvent<AppSettings>).detail;settingsSnapshot.current=next;setSettings(next)}
    window.addEventListener('eduba-settings-saved',sync)
    return()=>window.removeEventListener('eduba-settings-saved',sync)
  },[])
  const persistSettings=async(next:AppSettings)=>{const generation=++settingsSaveGeneration.current;settingsSnapshot.current=next;setSettings(next);try{const saved=await window.ancientSources.saveSettings(next);if(generation===settingsSaveGeneration.current){settingsSnapshot.current=saved;setSettings(saved);setSettingsError('');window.dispatchEvent(new CustomEvent('eduba-settings-saved',{detail:saved}))}}catch(error){if(generation===settingsSaveGeneration.current)setSettingsError(`Settings could not be saved: ${String(error)}`)}}
  // Reader toggles that save settings themselves (NT Hebrew, BHS LXX) announce the change here, so later saves from this snapshot never revert them.
  // must run before children read it in this render: Sidebar/Library/Local Search hide merged CDLI
  if(tabActive)updateCdliMerge(statuses)
  useEffect(()=>{
    const sync=(key:'bhsOriginal'|'ntOriginal'|'ntDelitzsch'|'bhsCatssLxx'|'bhsAleppo'|'bhsSp'|'bhsDss'|'bhsTg'|'memoMargin'|'mishnahEnglish'|'mishnahKorean'|'mishnahBhs'|'bhsMishnah')=>(event:Event)=>{const value=Boolean((event as CustomEvent<boolean>).detail),current=settingsSnapshot.current;if(!current)return;const next={...current,reader:{...current.reader,[key]:value}};settingsSnapshot.current=next;setSettings(next)}
    const bhsOriginal=sync('bhsOriginal'),ntOriginal=sync('ntOriginal'),delitzsch=sync('ntDelitzsch'),lxx=sync('bhsCatssLxx'),aleppo=sync('bhsAleppo'),sp=sync('bhsSp'),dss=sync('bhsDss'),tg=sync('bhsTg'),memo=sync('memoMargin'),mishnahEnglish=sync('mishnahEnglish'),mishnahKorean=sync('mishnahKorean'),mishnahBhs=sync('mishnahBhs'),bhsMishnah=sync('bhsMishnah')
    window.addEventListener('bhs-original-visibility',bhsOriginal);window.addEventListener('nt-original-visibility',ntOriginal);window.addEventListener('nt-delitzsch-visibility',delitzsch);window.addEventListener('bhs-catss-lxx-visibility',lxx);window.addEventListener('bhs-aleppo-visibility',aleppo);window.addEventListener('bhs-sp-visibility',sp);window.addEventListener('bhs-dss-visibility',dss);window.addEventListener('memo-margin-visibility',memo);window.addEventListener('bhs-tg-visibility',tg);window.addEventListener('mishnah-english-visibility',mishnahEnglish);window.addEventListener('mishnah-korean-visibility',mishnahKorean);window.addEventListener('mishnah-bhs-visibility',mishnahBhs);window.addEventListener('bhs-mishnah-visibility',bhsMishnah)
    return()=>{window.removeEventListener('bhs-original-visibility',bhsOriginal);window.removeEventListener('nt-original-visibility',ntOriginal);window.removeEventListener('nt-delitzsch-visibility',delitzsch);window.removeEventListener('bhs-catss-lxx-visibility',lxx);window.removeEventListener('bhs-aleppo-visibility',aleppo);window.removeEventListener('bhs-sp-visibility',sp);window.removeEventListener('bhs-dss-visibility',dss);window.removeEventListener('memo-margin-visibility',memo);window.removeEventListener('bhs-tg-visibility',tg);window.removeEventListener('mishnah-english-visibility',mishnahEnglish);window.removeEventListener('mishnah-korean-visibility',mishnahKorean);window.removeEventListener('mishnah-bhs-visibility',mishnahBhs);window.removeEventListener('bhs-mishnah-visibility',bhsMishnah)}
  },[])
  const initialLibraryFontScale=useMemo(loadLibraryFontScale,[]),initialLibraryReadingWidth=useMemo(loadLibraryReadingWidth,[])
  const [panes,setPanes]=useState<Record<PaneId,WorkspacePaneState|null>>({primary:{id:'primary',selected:initialSelected,mode:'local',mountedModes:['local'],corpusOptions:cloneCorpusOptions(initialOptions),requestedLexicalSearch:null,pendingDocument:null,libraryFontScale:initialLibraryFontScale,libraryReadingWidth:initialLibraryReadingWidth},secondary:null})
  // Sidebar follows the main (primary) pane only and is derived in the same render as the mode, so Library never paints a frame with the
  // sidebar (and Local Search/Codex never paint one without it). The « » button sets a manual override that lasts until the main pane changes mode.
  // Split View and the secondary pane never affect it.
  const primaryMode=panes.primary?.mode
  useEffect(()=>{
    const root=appRoot.current;if(!root)return
    const update=()=>{
      const visible=root.querySelector('[data-pane-id="primary"] .workspace-pane-scroll:not([hidden])'),reader=visible?.querySelector('.document-reader')
      let title=reader?.querySelector('.reader-heading-primary h2,.reader-heading h2')?.textContent?.trim()??''
      if(title&&reader?.classList.contains('corpus-ugaritic'))title=`KTU ${title.replace(/^KTU\s*/i,'')}`
      if(title&&reader?.matches('.corpus-bhs,.corpus-aleppo,.corpus-sp,.corpus-lxx,.corpus-nt,.corpus-targum,.corpus-syriac')){
        const chapter=reader.querySelector('.reader-heading-primary p')?.textContent?.match(/\d+/)?.[0]
        if(chapter)title+=` ${chapter}`
      }
      titleReporter.current(title||(primaryMode==='library'?'Library':primaryMode==='codex'?'Codex':'Local Search'))
    }
    update()
    // A hidden tab's title cannot change; the visible one coalesces Reader mutations (selection, highlights, popups) to one update per frame.
    if(!tabActive)return
    let frame=0
    const observer=new MutationObserver(()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;update()})})
    const primary=root.querySelector('[data-pane-id="primary"]');if(primary)observer.observe(primary,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden']})
    return()=>{observer.disconnect();if(frame)cancelAnimationFrame(frame)}
  },[settings?.researchRoot,primaryMode,tabActive])
  const modeVisit=useRef({mode:primaryMode,visit:0})
  if(modeVisit.current.mode!==primaryMode)modeVisit.current={mode:primaryMode,visit:modeVisit.current.visit+1} // each entry into a mode is a new visit
  const [sidebarOverride,setSidebarOverride]=useState<{visit:number;collapsed:boolean}|null>(null)
  const sidebarCollapsed=sidebarOverride?.visit===modeVisit.current.visit?sidebarOverride.collapsed:primaryMode==='library'
  const [activePaneId,setActivePaneId]=useState<PaneId>('primary'),[splitOpen,setSplitOpen]=useState(false),[splitRatio,setSplitRatio]=useState(()=>normalizeSplitRatio(sessionStorage.getItem('ancient-corpus-library-split-ratio'))),[dragging,setDragging]=useState(false)
  const scrollPositions=useRef<Record<PaneId,Partial<Record<WorkspaceMode,number>>>>({primary:{},secondary:{}})
  const rememberScroll=(id:PaneId,mode:WorkspaceMode)=>{const scroll=appRoot.current?.querySelector<HTMLElement>(`[data-pane-id="${id}"] .workspace-pane-scroll[data-workspace-mode="${mode}"]`);if(scroll&&!scroll.hidden)scrollPositions.current[id][mode]=scroll.scrollTop}
  useLayoutEffect(()=>{for(const id of ['primary','secondary'] as const){const pane=panes[id];if(!pane||(id==='secondary'&&!splitOpen))continue;const scroll=appRoot.current?.querySelector<HTMLElement>(`[data-pane-id="${id}"] .workspace-pane-scroll[data-workspace-mode="${pane.mode}"]`),saved=scrollPositions.current[id][pane.mode];if(scroll&&saved!==undefined)scroll.scrollTop=saved}},[panes.primary?.mode,panes.secondary?.mode])
  // A hidden secondary pane can lose its native scrollTop. Only that pane needs numeric restoration on re-open.
  useLayoutEffect(()=>{if(!splitOpen||!panes.secondary)return;const mode=panes.secondary.mode,scroll=appRoot.current?.querySelector<HTMLElement>(`[data-pane-id="secondary"] .workspace-pane-scroll[data-workspace-mode="${mode}"]`),saved=scrollPositions.current.secondary[mode];if(scroll&&saved!==undefined)scroll.scrollTop=saved},[splitOpen])
  const activePane=panes[activePaneId]??panes.primary!
  const updatePane=(id:PaneId,update:(pane:WorkspacePaneState)=>WorkspacePaneState)=>setPanes(current=>{const pane=current[id];return pane?{...current,[id]:update(pane)}:current})
  const setActiveSelected=(selected:CorpusId[])=>updatePane(activePaneId,pane=>({...pane,selected:selected.filter(isSelectableCorpus)}))
  const setActiveMode=(mode:WorkspaceMode)=>{rememberScroll(activePaneId,activePane.mode);updatePane(activePaneId,pane=>({...pane,mode,mountedModes:pane.mountedModes.includes(mode)?pane.mountedModes:[...pane.mountedModes,mode]}));if(mode==='codex')void refreshCodex(false)}
  // One Reader host per pane: Search/relations open the existing Library,
  // while the Search surface and its result/scroll state remain mounted.
  const openLibraryDocument=(id:PaneId,location:DocumentLocation)=>{
    const scroll=appRoot.current?.querySelector<HTMLElement>(`[data-pane-id="${id}"] .workspace-pane-scroll:not([hidden])`),mode=scroll?.dataset.workspaceMode as WorkspaceMode|undefined
    if(scroll&&mode)scrollPositions.current[id][mode]=scroll.scrollTop
    setActivePaneId(id)
    updatePane(id,pane=>({...pane,mode:'library',mountedModes:pane.mountedModes.includes('library')?pane.mountedModes:[...pane.mountedModes,'library'],pendingDocument:{id:uid(),location}}))
  }
  const preparePaneResize=()=>appRoot.current?.dispatchEvent(new Event(READER_VIEWPORT_WILL_CHANGE,{bubbles:true}))
  const revealSplit=()=>{if(!splitOpen)preparePaneResize();rememberScroll('primary',panes.primary!.mode);if(splitOpen&&panes.secondary)rememberScroll('secondary',panes.secondary.mode);setSplitOpen(true)}
  const openSplit=()=>{setPanes(current=>current.secondary?current:{...current,secondary:{id:'secondary',selected:[...current.primary!.selected],mode:'local',mountedModes:['local'],corpusOptions:cloneCorpusOptions(current.primary!.corpusOptions),requestedLexicalSearch:null,pendingDocument:null,libraryFontScale:current.primary!.libraryFontScale,libraryReadingWidth:current.primary!.libraryReadingWidth}});revealSplit()}
  const closeSplit=()=>{if(!splitOpen)return;preparePaneResize();rememberScroll('primary',panes.primary!.mode);if(panes.secondary)rememberScroll('secondary',panes.secondary.mode);setActivePaneId('primary');if(appRoot.current?.querySelector('[data-pane-id="secondary"]')?.contains(document.activeElement))appRoot.current?.querySelector<HTMLButtonElement>('[aria-label="Toggle Split View"]')?.focus({preventScroll:true});setSplitOpen(false)}
  // Cmd/Ctrl+W: close Split View, return Reader to Library in any tab,
  // then close a tab. Only the last tab uses the two-press window confirmation.
  const closeShortcut=useRef<()=>boolean>(()=>false)
  closeShortcut.current=()=>{
    if(!activeTab.current)return false
    if(splitOpen){closeSplit();return true}
    if(primaryMode==='library'){
      const event=new CustomEvent('library-close-reader',{cancelable:true,detail:{workspaceId:tabContext.id,paneId:'primary'}})
      window.dispatchEvent(event)
      if(event.defaultPrevented)return true
    }
    if(activePaneId==='primary'&&onCloseTab())return true
    return singleTab?onRequestWindowClose(settings?.language??'en'):false
  }
  useEffect(()=>tabActive?window.ancientSources?.onCloseShortcut?.(()=>closeShortcut.current()):undefined,[tabActive])
  const openInSplit=(source:PaneId,location:DocumentLocation,remember=false)=>{if(source!=='primary')return;if(panes.secondary&&splitOpen)rememberScroll('secondary',panes.secondary.mode);setActivePaneId('secondary');setPanes(current=>{const existing=current.secondary??{id:'secondary' as const,selected:[location.corpusId],mode:'local' as const,mountedModes:['local'] as WorkspaceMode[],corpusOptions:cloneCorpusOptions(current.primary!.corpusOptions),requestedLexicalSearch:null,pendingDocument:null,libraryFontScale:current.primary!.libraryFontScale,libraryReadingWidth:current.primary!.libraryReadingWidth};return{...current,secondary:{...existing,selected:existing.selected.includes(location.corpusId)?existing.selected:[location.corpusId],mode:'library',mountedModes:existing.mountedModes.includes('library')?existing.mountedModes:[...existing.mountedModes,'library'],pendingDocument:{id:uid(),location,remember}}}});revealSplit()}
  // A relation opened from the secondary Reader uses the existing primary pending-document path.
  useEffect(()=>{
    const open=(event:Event)=>{if(!activeTab.current)return;openLibraryDocument('primary',(event as CustomEvent<DocumentLocation>).detail)}
    window.addEventListener('reader-open-in-main',open)
    return()=>window.removeEventListener('reader-open-in-main',open)
  },[])
  const runLibraryWordSearch=(originPaneId:PaneId,corpusId:CorpusId,field:'surface'|'lemma'|'root',clickedValue:string)=>{
    const targetPaneId:PaneId=originPaneId==='primary'?'secondary':originPaneId,request={id:uid(),field,value:clickedValue,autoRun:true as const}
    if(panes[targetPaneId]&&splitOpen)rememberScroll(targetPaneId,panes[targetPaneId].mode)
    setPanes(current=>{const target=current[targetPaneId]??{id:targetPaneId,selected:[corpusId],mode:'local' as const,mountedModes:['local'] as WorkspaceMode[],corpusOptions:cloneCorpusOptions(current.primary!.corpusOptions),requestedLexicalSearch:null,pendingDocument:null,libraryFontScale:current.primary!.libraryFontScale,libraryReadingWidth:current.primary!.libraryReadingWidth};return{...current,[targetPaneId]:{...target,selected:[corpusId],mode:'local',mountedModes:target.mountedModes.includes('local')?target.mountedModes:[...target.mountedModes,'local'],pendingDocument:null,requestedLexicalSearch:request}}})
    if(targetPaneId==='secondary')revealSplit()
    setActivePaneId(targetPaneId)
  }
  const refresh=async()=>{setStatuses(s=>s.map(x=>({...x,state:'checking'})));const next=await window.ancientSources.detectCorpora();userParallelsChanged();setStatuses(next);setPanes(current=>Object.fromEntries(Object.entries(current).map(([id,pane])=>[id,pane?{...pane,selected:pane.selected.filter(corpusId=>isSelectableCorpus(corpusId)&&next.some(s=>s.id===corpusId&&s.state==='available'))}:null])) as Record<PaneId,WorkspacePaneState|null>)}
  const refreshCodex=(checkService=false)=>window.ancientSources.getCodexStatus(checkService).then(setCodex)
  // A later tab reuses the statuses the main process already detected: re-detecting would also clear the shared search caches
  // (Classical Greek forms, ORACC guidewords) and every tab's relation cache. Database refresh stays an explicit action.
  useEffect(()=>{Promise.all([window.ancientSources.getSettings(),window.ancientSources.getAppVersion(),window.ancientSources.getDatabaseStatuses?.().catch(()=>[])??Promise.resolve([])]).then(([s,v,known])=>{settingsSnapshot.current=s;setSettings(s);setVersion(v);if(!s.researchRoot)return;if(Array.isArray(known)&&known.length&&known.every(status=>status.state!=='checking'))setStatuses(known as CorpusStatus[]);else void refresh().catch(error=>setSettingsError(String(error))) }).catch(error=>setSettingsError(`Startup failed: ${String(error)}`))},[])
  useEffect(()=>{if(settings&&tabActive)document.documentElement.dataset.theme=settings.theme},[settings,tabActive])
  useEffect(()=>{window.dispatchEvent(new CustomEvent('korean-in-english-ui-visibility',{detail:settings?.reader.showKoreanInEnglishUi??false}))},[settings?.reader.showKoreanInEnglishUi])
  useEffect(()=>{const sync=(event:Event)=>{const current=settingsSnapshot.current;if(!current)return;const next={...current,reader:{...current.reader,mishnahEnglish:Boolean((event as CustomEvent<boolean>).detail)}};settingsSnapshot.current=next;setSettings(next)};window.addEventListener('mishnah-english-visibility',sync);return()=>window.removeEventListener('mishnah-english-visibility',sync)},[])
  useEffect(()=>{const sync=(event:Event)=>{const current=settingsSnapshot.current;if(!current)return;const next={...current,reader:{...current.reader,mishnahKorean:Boolean((event as CustomEvent<boolean>).detail)}};settingsSnapshot.current=next;setSettings(next)};window.addEventListener('mishnah-korean-visibility',sync);return()=>window.removeEventListener('mishnah-korean-visibility',sync)},[])
  useEffect(()=>{if(settings)window.dispatchEvent(new CustomEvent(READER_PRESENTATION_EVENT,{detail:settings.reader}))},[settings?.reader.verseStyle,settings?.reader.verseClickHighlight])
  // Memo preferences: font size and style are document-wide CSS; placement and width reach every Reader through one event.
  useEffect(()=>{
    if(!tabActive)return
    document.documentElement.style.setProperty('--memo-font-size',`${settings?.memoFontSize??13}px`)
    document.documentElement.dataset.memoStyle=settings?.memoStyle??'margin'
    document.documentElement.dataset.bookmarkPaper=settings?.bookmarkPaper===true?'on':'off'
    setParallelHiddenGroups(settings?.parallelHiddenGroups??[])
    window.dispatchEvent(new CustomEvent('memo-settings',{detail:{placement:settings?.memoPlacement??'auto',width:settings?.memoWidth}}))
  },[tabActive,settings?.memoFontSize,settings?.memoStyle,settings?.memoPlacement,settings?.memoWidth,settings?.bookmarkPaper,settings?.parallelHiddenGroups])
  // A Reader's margin drag asks App to save the new width (App owns the settings snapshot, so no save can revert another).
  useEffect(()=>{
    const save=(event:Event)=>{const width=Number((event as CustomEvent<number>).detail),current=settingsSnapshot.current;if(activeTab.current&&current&&Number.isInteger(width)&&width!==current.memoWidth)void persistSettings({...current,memoWidth:width})}
    window.addEventListener('memo-width-change',save);return()=>window.removeEventListener('memo-width-change',save)
  },[])
  useEffect(()=>writePreference('ancient-corpus-library-selected-corpora',JSON.stringify(panes.primary?.selected??[])),[panes.primary?.selected])
  useEffect(()=>writePreference('ancient-corpus-library-library-font-scale',String(panes.primary?.libraryFontScale??initialLibraryFontScale)),[panes.primary?.libraryFontScale])
  useEffect(()=>writePreference('ancient-corpus-library-library-reading-width',String(panes.primary?.libraryReadingWidth??initialLibraryReadingWidth)),[panes.primary?.libraryReadingWidth])
  const dragRatio=useRef(splitRatio)
  useEffect(()=>{
    if(!dragging)return
    dragRatio.current=splitRatio
    const move=(event:MouseEvent)=>{
      const container=appRoot.current?.querySelector('.split-workspaces')?.getBoundingClientRect()
      if(!container||container.width<=0)return
      const ratio=normalizeSplitRatio((event.clientX-container.left)/container.width)
      dragRatio.current=ratio
      setSplitRatio(ratio)
    }
    const up=()=>{setDragging(false);sessionStorage.setItem('ancient-corpus-library-split-ratio',String(dragRatio.current))}
    window.addEventListener('mousemove',move);window.addEventListener('mouseup',up)
    return()=>{window.removeEventListener('mousemove',move);window.removeEventListener('mouseup',up)}
  },[dragging])
  async function choose(){const s=await window.ancientSources.chooseResearchRoot();settingsSaveGeneration.current++;settingsSnapshot.current=s;setSettings(s);if(s.researchRoot)await refresh()}
  if(!settings)return <div className="loading">{settingsError||'Loading Eduba Scriptorium…'}{settingsError&&<button onClick={()=>window.location.reload()}>Retry</button>}</div>
  if(!settings.researchRoot)return <Onboarding choose={choose} language={settings.language}/>
  const signIn=async()=>{setCodex(current=>current?{...current,authentication:{state:'authenticating'},ready:false}:null);setCodex(await window.ancientSources.signInCodex())}
  const signOut=async()=>setCodex(await window.ancientSources.signOutCodex())
  const updateTranslationVisibility=(corpus:'bhs'|'nt',value:{KRV:boolean;WEB:boolean})=>{
    const current=settingsSnapshot.current??settings
    void persistSettings({...current,reader:{...current.reader,translationVisibility:{...current.reader.translationVisibility,[corpus]:value}}})
  }
  const updateExternalTranslationVisibility=(value:boolean)=>{
    const current=settingsSnapshot.current??settings
    void persistSettings({...current,reader:{...current.reader,oraccCdliEnglish:value}})
  }
  const renderPane=(pane:WorkspacePaneState)=>{
    const setOptions=(options:CorpusOptions)=>{updatePane(pane.id,current=>({...current,corpusOptions:options}));if(pane.id==='primary')writePreference('ancient-corpus-library-corpus-options',JSON.stringify(options))}
    const setFontScale=(value:LibraryFontScale)=>updatePane(pane.id,current=>({...current,libraryFontScale:value}))
    const setReadingWidth=(value:number)=>updatePane(pane.id,current=>({...current,libraryReadingWidth:value}))
    const splitAction=pane.id==='primary'?(location:DocumentLocation,remember=false)=>openInSplit('primary',location,remember):undefined
    const content=(mode:WorkspaceMode)=>mode==='local'?<LocalSearch researchRoot={settings.researchRoot??''} selected={pane.selected.filter(isSelectableCorpus)} version={version} language={settings.language} corpusOptions={pane.corpusOptions} setCorpusOptions={setOptions} requestedLexicalSearch={pane.requestedLexicalSearch} onLexicalSearchConsumed={id=>updatePane(pane.id,current=>({...current,requestedLexicalSearch:current.requestedLexicalSearch?.id===id?null:current.requestedLexicalSearch}))} onOpenDocument={location=>openLibraryDocument(pane.id,{...location,selectToken:true})} onOpenInSplit={splitAction?location=>splitAction({...location,selectToken:true}):undefined}/>:mode==='codex'?<Chat selected={pane.selected.filter(isSelectableCorpus)} codexStatus={codex} refreshStatus={refreshCodex} onSignIn={signIn} onSignOut={signOut} version={version} language={settings.language} corpusOptions={pane.corpusOptions}/>:<Library key={settings.researchRoot} researchRoot={settings.researchRoot??''} activeReader={paneVisible&&activePaneId===pane.id&&pane.mode==='library'} catalogView={settings.libraryCatalogView??'list'} onCatalogViewChange={view=>void persistSettings({...settingsSnapshot.current!,libraryCatalogView:view})} paneId={pane.id} statuses={statuses} language={settings.language} onLexicalSearch={runLibraryWordSearch} onOpenInSplit={splitAction} translationVisibility={settings.reader.translationVisibility} onTranslationVisibilityChange={updateTranslationVisibility} externalTranslationVisible={settings.reader.oraccCdliEnglish??false} onExternalTranslationVisibleChange={updateExternalTranslationVisibility} fontScale={pane.libraryFontScale} onFontScaleChange={setFontScale} readingWidth={pane.libraryReadingWidth} onReadingWidthChange={setReadingWidth} pendingDocument={pane.pendingDocument} onDocumentConsumed={id=>updatePane(pane.id,current=>({...current,pendingDocument:current.pendingDocument?.id===id?null:current.pendingDocument}))}/>
    const paneVisible=tabActive&&(pane.id==='primary'||splitOpen)
    return <section className={`workspace-pane ${pane.id==='secondary'?'workspace-pane-secondary':''} ${activePaneId===pane.id?'active-pane':''}`} data-pane-id={pane.id} hidden={pane.id==='secondary'&&!splitOpen} aria-hidden={!paneVisible} inert={!paneVisible} onMouseDown={()=>setActivePaneId(pane.id)} key={pane.id}>{[pane.mode,...pane.mountedModes.filter(mode=>mode!==pane.mode)].map(mode=><div className="workspace-pane-scroll" data-workspace-mode={mode} hidden={mode!==pane.mode} key={mode} onScroll={event=>{if(!event.currentTarget.hidden&&!(pane.id==='secondary'&&!paneVisible))scrollPositions.current[pane.id][mode]=event.currentTarget.scrollTop}}>{content(mode)}</div>)}</section>
  }
  return <div ref={appRoot} className={sidebarCollapsed?"app-shell sidebar-collapsed":"app-shell"}>
    <Sidebar collapsed={sidebarCollapsed} statuses={statuses} mode={activePane.mode} selected={activePane.selected} setSelected={setActiveSelected} openAbout={()=>setAbout(true)} language={settings.language}/>
    <nav className="topbar" data-workspace-mode={primaryMode??'local'} aria-label={settings.language==='ko'?'작업 공간':'Workspace navigation'}>
        {tabControls}
        <div className="segmented">
          <button className={activePane.mode==='local'?'active':''} aria-label={settings.language==='ko'?undefined:'Local Search'} onClick={()=>setActiveMode('local')}><TopbarIcon kind="local"/><span>{t(settings.language,'localSearch')}</span></button>
          <button className={activePane.mode==='codex'?'active':''} onClick={()=>setActiveMode('codex')}><TopbarIcon kind="codex"/><span>Codex</span></button>
          <button className={activePane.mode==='library'?'active':''} onClick={()=>setActiveMode('library')}><TopbarIcon kind="library"/><span>Library</span></button>
        </div>
        <div className="topbar-actions">
          <button className="topbar-tool-button" aria-label="Toggle Corpus Sidebar" title="Toggle Corpus Sidebar" aria-pressed={sidebarCollapsed} onClick={()=>setSidebarOverride({visit:modeVisit.current.visit,collapsed:!sidebarCollapsed})}>{sidebarCollapsed?'»':'«'}</button>
          <button className="topbar-tool-button topbar-split-button" aria-label="Toggle Split View" title="Split View" aria-pressed={splitOpen} onClick={()=>splitOpen?closeSplit():openSplit()}><svg className="topbar-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M12 5v14"/></svg></button>
          <button className="topbar-settings topbar-tool-button" aria-label={t(settings.language,'settings')} title={t(settings.language,'settings')} aria-pressed={settingsOpen} onClick={()=>setSettingsOpen(true)}><TopbarIcon kind="settings"/></button>
        </div>
      </nav>
    <main className="main-panel"><FailedMemoRecovery language={settings.language}/>
      {settingsError&&<p role="alert" className="error-banner">{settingsError}</p>}
      <div className={`split-workspaces ${panes.secondary?'has-secondary':''} ${splitOpen?'is-split':''} ${dragging?'is-dragging':''}`} style={panes.secondary?{gridTemplateColumns:splitOpen?`minmax(0,${splitRatio}fr) 6px minmax(0,${1-splitRatio}fr)`:'minmax(0,1fr) 0px minmax(0,0fr)'}:undefined}>{renderPane(panes.primary!)}{panes.secondary&&<><div className="split-divider" role="separator" aria-orientation="vertical" aria-hidden={!splitOpen} onMouseDown={event=>{if(!splitOpen)return;event.preventDefault();window.getSelection()?.removeAllRanges();setDragging(true)}}/>{renderPane(panes.secondary)}</>}</div>
    </main>
    <AboutDialog open={about} version={version} onClose={()=>setAbout(false)}/>
    <SettingsDialog open={settingsOpen} version={version} settings={settings} onChangeRoot={choose} onSave={persistSettings} onClose={()=>setSettingsOpen(false)}/>
  </div>
}
