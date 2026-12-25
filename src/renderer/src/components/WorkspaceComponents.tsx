import {readerLookup} from './readerLookup'
import {LibraryHistory,rememberDocument} from './LibraryHistory'
import {oraccProjectLabel} from '../../../shared/oraccProjectNames'
import {readPreference, writePreference, readStringList} from '../preferences'
import {isBhsAramaicWordId} from '../../../shared/bhsAramaic'
import {useReaderPageNavigation} from './useReaderPageNavigation'
import {selectContextTranslation,type ContextTranslation} from '../../../shared/contextTranslations'
import {MorphologyText} from './MorphologyText'
import {readerFormSearchValue,readerLemmaSearchValue} from '../../../shared/readerSearchValue'
import {morphologyWithoutPos} from '../../../shared/readableMorphology'
import {saveMemoSafely} from './FailedMemoRecovery'
import {collectionCatalogLabel} from '../../../shared/collectionCatalog'
import {ReaderTranslationLayout} from './ReaderTranslationLayout'
import {readerTranslationColumns} from './readerTranslationColumns'
import {TranslationCredits} from './TranslationCredits'
import {CuneiformTransliteration} from './CuneiformTransliteration'
import {BOOK_SCOPE_CORPORA,searchMetadata,searchBooksOnce,oraccInventoryOnce} from './searchMetadata'
import { offeredCorpus,withMergedCorpora,searchMergedCorpora } from './corpusMerge'
import { ParallelLinkDialog } from './ParallelLinkDialog'
import { unitEndpoint } from './userParallelsStore'
import {collectionDirection,isDssSectarianDuplicate} from '../../../shared/collectionPresentation'
import { PARALLEL_GROUPS,parallelGroupLabel,parallelsSupported,type ParallelEndpoint } from '../../../shared/userParallels'
import {DssMeaning} from './DssMeaning'
import {CollectionSourceNotes} from './CollectionSourceNotes'
import {sourceTextParts} from './sourceTextParts'
import { aleppoMasorahRows, aleppoMasorahSymbols, aleppoNoteKindLabel, aleppoNoteTranslation } from '../../../shared/aleppoNotes'
import {ALEPPO_TYPE,ManuscriptToken,manuscriptTokenNotes} from './ManuscriptToken'
import {useReaderViewportAnchor} from './readerViewportAnchor'
import {FindInDocument} from './FindInDocument'
import {ApparatusInline} from './ApparatusInline'
import {WorkspaceTabContext} from './WorkspaceTabContext'
import {lxxCorrespondenceAnalysis} from '../../../shared/lxxMorphology'
import { Fragment, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type MouseEvent } from 'react'
import { CodexModelPicker } from './CodexModelPicker'
import { AnnotationCollection } from './AnnotationCollection'
import {SettingsSwitch} from './SettingsSwitch'
import {EgyptianGapText, CuneiformLine, DssWordText, HieroglyphText, HittiteCuneiform, ManuscriptDetail, NoteMarker, UgariticWordText, dssNotes } from './ScriptSigns'
import { NoteIcon } from './NoteIcon'
import {RangeNoteMarkers} from './RangeNoteMarkers'
import { UgariticAnalysisDetail, UgariticDulatSection } from './UgariticAnalysis'
import { NtDiscourseRows } from './WordLayers'
import { CatssNoteRows,catssNoteText } from './CatssNotes'
import { BookmarkIcon } from './BookmarkIcon'
import { useReaderPresentation } from './ReaderPresentation'
import { WordDetailSurface } from './WordDetailSurface'
import {wordDetailForm} from '../../../shared/wordDetailForm'
import {GreekArticle,GreekWordDetail} from './GreekLexicon'
import {BdbToolbar} from './BdbToolbar'
import {BhsParallels,mishnahPopupText} from './BhsParallels'
import {prefetchRelationsForLocation} from './relationData'
import {LibraryCatalog, LibraryTableOfContents} from './LibraryCatalog'
import {DelayedLoadingStatus} from './Motion'
import ReactMarkdown from 'react-markdown'
import {createPortal} from 'react-dom'
import remarkGfm from 'remark-gfm'
import { SELECTABLE_CORPORA, LIBRARY_CORPORA, corpusById } from '../../../shared/corpusRegistry'
import type { CuneiformSign, WitnessWord, AppSettings, ChatMessage, ChatSession, ConversationSummary, CodexStatus, CorpusContext, ContextToken, CorpusId, CorpusOptions, CorpusSearchResult, CorpusStatus, DocumentReaderData, DocumentLocation, LibraryBrowseRequest, LibraryBrowseResult, LibraryEntry, OraccInventory, QueryEvidence, QueryResult, ResearchActivity, ResearchActivityStep, ResearchProgressEvent, SearchBook, SearchCondition, SearchOperator, SearchType, UiLanguage } from '../../../shared/types'
import { missingMeaningTooltip, presentResearchResult, type ResearchRow } from '../../../shared/resultPresentation'
import { buildSearchExport } from '../../../shared/exportFormatters'
import { LibraryFontControl,LibraryReadingWidthSlider,LIBRARY_READING_WIDTH_DEFAULT,normalizeLibraryFontScale,normalizeLibraryReadingWidth,type LibraryFontScale } from './LibraryControls'
import { formatBdbArticleHtml } from './bdbPresentation'
import { LxxProfilePanel } from './LxxProfiles'
import { insertAtSelection, SpecialCharacterPalette } from './SpecialCharacterPalette'
import { annotationId,documentTarget,isDocumentTarget,passageTarget,rangeTarget,tokenTarget,HIGHLIGHT_STYLES,isPassageBookmark,type AnnotationContext,type AnnotationTarget,type HighlightStyle,type UserAnnotation } from '../../../shared/annotations'
import { annotationRangeIndex,annotationDomRanges,rangeAnnotationAtPoint,selectedAnnotationRange } from './annotationRanges'
import { biblicalTestament, localizeBibleLabel, parseBiblicalReference, resolveBibleBookName } from '../../../shared/biblicalBooks'
import { copiedVerseText,verseCitation } from '../../../shared/verseCopy'
import {copySourceLanguage,copyableReaderVerseParts,filteredVerseLines,plainVerseMarker,rangeCopyBlocks,rangeCopyHtml,verseMarkerLabels,type RangeVerseNumber} from './verseCopyDom'
import {splitActionLabel} from '../../../shared/readerLabels'
import {SupplementaryTranslations} from './SupplementaryTranslations'
import type {BhsReferencesForMishnah} from '../../../shared/mishnahBhs'
import {dssTranslationText} from './dssTranslationText'
import {catalogVerseSearchScopes} from '../../../shared/libraryVerseSearchScopes'
import {VerseSearchDialog,type VerseSearchScope} from './VerseSearchDialog'
import {VERSE_SEARCH_CORPORA,type VerseSearchCorpus} from '../../../shared/verseSearch'

export const uid = () => crypto.randomUUID()
export type PaneId='primary'|'secondary'

export const newSession = (selected: CorpusId[] = []): ChatSession => ({ id: uid(), title: 'New research session', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), researchRoot: null, selectedCorpora: selected, backend: 'codex', messages: [] })
const elapsedLabel = (elapsedMs: number) => { if(elapsedMs<1000)return `${Math.max(.1,Math.round(elapsedMs/100)/10).toFixed(1)}s`;const seconds=elapsedMs/1000,minutes=Math.floor(seconds/60);return minutes?`${minutes}m ${String(Math.floor(seconds%60)).padStart(2,'0')}s`:`${seconds.toFixed(1)}s` }
const initialCondition = (): SearchCondition => ({ id: uid(), field: 'lemma', operator: 'equals', value: '' })
const strictSearchTypes=(selected:CorpusId[]):SearchType[]=>{
  const definitions=selected.map(corpusById).filter((definition):definition is NonNullable<ReturnType<typeof corpusById>>=>Boolean(definition)),supports=(test:(definition:NonNullable<ReturnType<typeof corpusById>>)=>boolean)=>definitions.some(test)
  return (['surface','normalizedSurface','lemma','root','morphology','fullText','reference'] as SearchType[]).filter(field=>field==='surface'||field==='reference'||field==='normalizedSurface'&&supports(item=>item.capabilities.normalizedSurface)||field==='lemma'&&supports(item=>item.capabilities.lemma)||field==='root'&&supports(item=>item.capabilities.root)||field==='morphology'&&supports(item=>item.capabilities.morphology)||field==='fullText'&&supports(item=>item.capabilities.fullText))
}
export const DEFAULT_CORPUS_OPTIONS:CorpusOptions={hittite:{morphologySource:'selected',language:'Hit'},oracc:{projectIds:[],subprojectIds:[],languageCodes:[],periods:[]},dss:{morphologySource:'preferred',corpusScope:'dss'}}
const htmlEscape = (value: unknown) => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const UI_COPY = {
  en:{codexNotFound:'Codex not found',codexNotFoundHelp:'Select your ChatGPT application to connect Codex.',conversations:'Conversations',noConversations:'No saved conversations yet.',deleteConversation:'Delete conversation',untitledConversation:'New research session',conversationBusy:'Another conversation is waiting for a response.',corpus:'Corpus',about:'About',localSearch:'Search',settings:'Settings',general:'General',researchRoot:'Research Root',change:'Change',refreshStatus:'Refresh Status',signIn:'Sign In',signOut:'Sign Out',signingIn:'Signing In…',appearance:'Appearance',language:'Language',system:'System',light:'Light',dark:'New York Night',close:'Close',new:'New',researching:'Researching',elapsed:'Elapsed',ask:'Ask a corpus research question…',send:'Send',includeSql:'Include SQL appendix',exportMd:'Export MD',exportPdf:'Export PDF',search:'Search',searching:'Searching…',conditions:'Conditions',simpleSearch:'Simple Search',advancedSql:'Advanced SQL',showActivity:'Show activity',hideActivity:'Hide activity',research:'Research',completed:'completed',failed:'failed',queries:'queries',corpora:'corpora',evidence:'Evidence & Method',ready:'Ready',checking:'Checking…',loggedOut:'Logged out',authError:'Authentication error',dbError:'Database engine error',dbUnavailable:'Database unavailable',serviceUnavailable:'Service unavailable',checkingService:'Checking service…',signedInChatGPT:'Signed in with ChatGPT'},
  ko:{codexNotFound:'Codex를 찾을 수 없음',codexNotFoundHelp:'ChatGPT 앱을 선택하여 Codex를 연결하세요.',conversations:'대화 목록',noConversations:'저장된 대화가 없습니다.',deleteConversation:'대화 삭제',untitledConversation:'새 연구 대화',conversationBusy:'다른 대화가 응답을 기다리는 중입니다.',corpus:'코퍼스',about:'정보',localSearch:'로컬 검색',settings:'설정',general:'일반',researchRoot:'연구 자료 루트',change:'변경',refreshStatus:'상태 새로고침',signIn:'로그인',signOut:'로그아웃',signingIn:'로그인 중…',appearance:'화면 모드',language:'언어',system:'시스템 설정',light:'라이트',dark:'뉴욕 나이트',close:'닫기',new:'새 대화',researching:'연구 진행 중',elapsed:'경과시간',ask:'코퍼스 연구 질문을 입력하세요…',send:'보내기',includeSql:'SQL 부록 포함',exportMd:'Markdown 내보내기',exportPdf:'PDF 내보내기',search:'검색',searching:'검색 중…',conditions:'검색 조건',simpleSearch:'간단 검색',advancedSql:'고급 SQL',showActivity:'작업 내역 보기',hideActivity:'작업 내역 숨기기',research:'연구',completed:'완료',failed:'실패',queries:'질의',corpora:'코퍼스',evidence:'근거와 방법',ready:'준비됨',checking:'확인 중…',loggedOut:'로그아웃됨',authError:'인증 오류',dbError:'데이터베이스 엔진 오류',dbUnavailable:'데이터베이스 사용 불가',serviceUnavailable:'서비스 사용 불가',checkingService:'서비스 확인 중…',signedInChatGPT:'ChatGPT로 로그인됨'}
} as const
type CopyKey=keyof typeof UI_COPY.en
export const t=(language:UiLanguage,key:CopyKey)=>UI_COPY[language][key]

function HighlightedText({value,terms}:{value:unknown;terms:string[]}){
  const text=String(value??''),normalizedText=text.normalize('NFC'),term=terms.map(item=>item.trim().normalize('NFC')).filter(Boolean).sort((a,b)=>b.length-a.length).find(item=>normalizedText.includes(item))
  if(!term)return <>{text}</>
  const pieces=normalizedText.split(term)
  return <>{pieces.map((piece,index)=><span key={index}>{piece}{index<pieces.length-1?<mark>{term}</mark>:null}</span>)}</>
}

function DetailValue({value,markdown=false}:{value:unknown;markdown?:boolean}){const parsed=()=>{try{return JSON.parse(String(value))}catch{return value}},resolved=parsed();return typeof resolved==='object'&&resolved!==null?<pre>{JSON.stringify(resolved,null,2)}</pre>:markdown?<DssMeaning text={String(value??'')}/>:<span>{String(value??'')}</span>}

function TechnicalMetadata({items,initiallyOpen=false,markdown=false}:{items:ResearchRow['details']['technical'];initiallyOpen?:boolean;markdown?:boolean}){
  const [open,setOpen]=useState(initiallyOpen)
  return <details open={open} onToggle={event=>setOpen(event.currentTarget.open)}><summary>Technical Metadata</summary>{open&&items.map(item=><div key={item.key}><strong>{item.label}</strong>{item.key==='morphology'?<MorphologyText value={item.value}/>:<DetailValue value={item.value} markdown={markdown&&/meaning|gloss|definition/.test(item.key)}/>}</div>)}</details>
}

function TranslationCredit(credit:{attribution?:string;license?:string;sourceUrl?:string}){return <TranslationCredits credits={[credit]}/>}

function ContextPanel({context,language='en',onOpenDocument,onOpenInSplit}:{context:CorpusContext;language?:UiLanguage;onOpenDocument?(location:DocumentLocation):void;onOpenInSplit?(location:DocumentLocation):void}){
  const target={...context.location,tokenId:context.targetTokenId,tokenPosition:context.targetTokenPosition,selectToken:true}
  const open=()=>onOpenDocument?onOpenDocument(target):window.dispatchEvent(new CustomEvent('ancient-sources:open-document',{detail:target}))
  const parts=sourceTextParts(context.primaryText||'—',context.tokens)
  const requestKey=JSON.stringify([context.location,context.contextUnitId])
  const [loaded,setLoaded]=useState<{key:string;items:ContextTranslation[]}|null>(null)
  useEffect(()=>{
    let cancelled=false
    if(typeof window.ancientSources?.contextTranslations!=='function')return
    // Load only the selected result, using the same translation/alignment path as Reader.
    void Promise.resolve().then(()=>window.ancientSources.contextTranslations({corpusId:context.location.corpusId,location:context.location,passageOnly:true})).then(items=>{
      if(!cancelled)setLoaded({key:requestKey,items})
    }).catch(()=>{/* Optional translations must not hide the source context. */})
    return()=>{cancelled=true}
  },[requestKey])
  const fallback:ContextTranslation[]=context.translation?[{language:context.translationLabel?.toLowerCase().includes('english')||context.location.corpusId==='oracc'?'en':'und',text:context.translation,attribution:context.translationAttribution,license:context.translationLicense,sourceUrl:context.translationSourceUrl}]:[]
  const translation=selectContextTranslation(loaded?.key===requestKey&&loaded.items.length?loaded.items:fallback,language)
  const hebrew=/[\u0590-\u05ff]/u.test(context.primaryText)

return <section className="context-panel"><h5>Context · {context.reference}</h5><strong>{context.primaryLabel}</strong><p className={`source-context${hebrew?' source-context-hebrew':''}`} dir="auto">{parts.map((part,index)=>{const content=part.token?<ManuscriptToken text={part.text} token={part.token} language={language}/>:part.text;return <span key={index} className={part.token?'has-manuscript-marker':undefined}>{String(part.token?.id)===String(context.targetTokenId)?<mark>{content}</mark>:content}</span>})}</p>{context.secondaryLabel&&<><strong>{context.secondaryLabel}</strong><p className="source-context" dir="auto">{context.secondaryText||'—'}</p></>}{translation&&<>{translation.scope==='document'&&<small className="context-translation-scope">{language==='ko'?'문서 전체 번역':'Document translation'}</small>}<p className="source-context context-translation" lang={translation.language} dir="auto">{translation.text}</p><TranslationCredits credits={translation.credits??[translation]}/></>}<footer><div><button onClick={open}>Open Document</button>{onOpenInSplit&&<button onClick={()=>onOpenInSplit(target)}>Open in Split</button>}</div></footer></section>
}

// A damaged passage key (from an old memo store) must not break the Reader: it yields no unit.
const passageUnitId=(key:string):unknown=>{try{const parsed=JSON.parse(key) as unknown;return Array.isArray(parsed)?parsed[2]:undefined}catch{return undefined}}
export function ResultTable({ result, corpusId, language='en', searchTerms=[],searchField,searchInterpretation,onOpenDocument,onOpenInSplit,selectionResetKey,pagination }: { result: QueryResult; corpusId?:CorpusId; language?:UiLanguage; searchTerms?:string[];searchField?:SearchType;searchInterpretation?:CorpusSearchResult['searchInterpretation']; onOpenDocument?(location:DocumentLocation):void;onOpenInSplit?(location:DocumentLocation):void;selectionResetKey?:number;pagination?:ReactNode }) {
  const [sort, setSort] = useState<{ column: string; asc: boolean } | null>(null)
  const [selection,setSelection]=useState<{row:ResearchRow;queryId:string;resetKey?:number}|null>(null)
  const selectedRow=selection&&selection.queryId===result.queryId&&selection.resetKey===selectionResetKey?selection.row:null
  const setSelectedRow=(row:ResearchRow|null)=>setSelection(row?{row,queryId:result.queryId,resetKey:selectionResetKey}:null)
  const presentation=useMemo(()=>corpusId?presentResearchResult(corpusId,result):null,[corpusId,result])
  const columns=presentation?.columns??result.columns.filter(column=>!column.endsWith('_detail')).map(key=>({key,label:key,role:'corpus' as const}))
  const sourceRows=useMemo<ResearchRow[]>(()=>presentation?.rows??result.rows.map(raw=>({values:raw,raw,details:{lexical:[],annotation:[],technical:Object.entries(raw).map(([key,value])=>({key,label:researchLabel(key),value}))}})),[presentation,result.rows])
  const rows = useMemo(() => sort ? [...sourceRows].sort((a,b) => String(a.values[sort.column] ?? '').localeCompare(String(b.values[sort.column] ?? ''), undefined, { numeric: true }) * (sort.asc ? 1 : -1)) : sourceRows, [sourceRows, sort])
  const copyRow = (row: ResearchRow) => navigator.clipboard.writeText(result.columns.map(c => `${c}: ${row.raw[c] ?? ''}`).join('\n'))
  const greekLemmas = [...new Set(sourceRows.map(row => row.raw.lemma).filter((lemma): lemma is string => typeof lemma === 'string' && lemma.trim() !== ''))]
  const reverseLemma = corpusId === 'lxx' && !searchInterpretation
    ? (typeof selectedRow?.raw.lemma === 'string' && selectedRow.raw.lemma) ||
      (greekLemmas.length === 1 ? greekLemmas[0] : searchField === 'lemma' && greekLemmas.length === 0 ? searchTerms[0] : undefined)
    : undefined
  const term = searchTerms[0]?.trim()
  const forward = corpusId === 'lxx' ? !!searchInterpretation :
    corpusId === 'bhs' && !!term && /[א-ת]/u.test(term) && ['general','lemma','surface'].includes(searchField ?? 'general')
  const surface = searchInterpretation === 'lxx-hebrew-form' || (corpusId === 'bhs' && searchField === 'surface')
  const bhsLemmas = new Set(sourceRows.map(row=>row.raw.lexeme).filter((value):value is string=>typeof value==='string'))
  const selectedLemma = selectedRow?.raw.lexeme
  const generalBhs = corpusId === 'bhs' && forward && searchField === 'general'
  const profileTerm = generalBhs && typeof selectedLemma==='string' ? selectedLemma
    : generalBhs && bhsLemmas.size===1 ? [...bhsLemmas][0] : forward ? term : reverseLemma
  return <>{profileTerm && <LxxProfilePanel key={JSON.stringify([profileTerm,forward,surface])}
    lemma={profileTerm} forward={forward} surface={surface} language={language}
    onOpenDocument={onOpenDocument} onOpenInSplit={onOpenInSplit}/>}<div className="table-wrap"><table className={corpusId?'research-results':'raw-results'}><thead><tr>{columns.map(c => <th className={`column-${c.role}`} data-role={c.role} key={c.key} onClick={() => setSort(s => ({ column: c.key, asc: s?.column === c.key ? !s.asc : true }))}>{c.label}{sort?.column === c.key ? (sort.asc ? ' ↑' : ' ↓') : ''}</th>)}<th className="row-actions" /></tr></thead><tbody>{rows.map((row,i) => <tr key={i} onClick={()=>setSelectedRow(row)}>{columns.map(c => <td className={`column-${c.role}`} data-role={c.role} key={c.key} title={c.role==='meaning'&&row.values[c.key]==='—'?missingMeaningTooltip:String(row.values[c.key]??'')}>{c.role==='morphology'?<MorphologyText value={row.values[c.key]}/>:c.role==='script'?<ScriptCell row={row} corpusId={corpusId} language={language}/>:c.role==='meaning'&&(corpusId==='dss'||corpusId==='dss_extrabiblical')?<DssMeaning text={String(row.values[c.key]??'')} renderText={text=><HighlightedText value={text} terms={searchTerms}/>}/>:c.role==='word'||c.role==='lemma'||c.role==='meaning'?<HighlightedText value={row.values[c.key]} terms={searchTerms}/>:String(row.values[c.key]??'')}</td>)}<td className="row-actions"><button className="icon-button" onClick={event => {event.stopPropagation();void copyRow(row)}}>Copy row</button></td></tr>)}</tbody></table></div>{pagination}{selectedRow&&<aside className="row-detail"><header><h4>{selectedRow.raw.result_unit==='lexical_entry'?'Lexical entry details':corpusId?'Word details':'Row details'}</h4><button onClick={()=>setSelectedRow(null)}>Close</button></header>{selectedRow.details.lexical.length?<section><h5>Lexical Information</h5>{selectedRow.details.lexical.map(item=><div key={item.key}><strong>{item.label}</strong>{item.key==='morphology'?<MorphologyText value={item.value}/>:<DetailValue value={item.value} markdown={(corpusId==='dss'||corpusId==='dss_extrabiblical')&&/meaning|gloss|definition/.test(item.key)}/>}</div>)}</section>:null}{selectedRow.raw.context?<ContextPanel language={language} context={selectedRow.raw.context as CorpusContext} onOpenDocument={onOpenDocument} onOpenInSplit={onOpenInSplit}/>:selectedRow.raw.result_unit==='lexical_entry'?<p className="muted">Lexical entry only. Open Document is available after selecting a specific textual occurrence.</p>:null}{selectedRow.raw.occurrences_detail?<details className="occurrence-detail"><summary>Show occurrences</summary><DetailValue value={selectedRow.raw.occurrences_detail}/></details>:null}<TechnicalMetadata key={`${result.queryId}:${selectionResetKey}:${String(selectedRow.raw.word_id??selectedRow.raw.id??selectedRow.values.word)}`} items={selectedRow.details.technical} initiallyOpen={!corpusId} markdown={corpusId==='dss'||corpusId==='dss_extrabiblical'}/></aside>}</>
}

const FIELD_LABELS: Record<string,string> = { lemma:'Lemma',root:'Root',meaning:'Meaning',normalizedSurface:'Normalized Surface',fullText:'Full Text',reference:'Reference',morphology:'Morphology',lemma_normalized:'Normalized lemma',document_occurrence_id:'Corpus document occurrence',word_id:'Word',annotation_source_id:'Annotation source',verbal_stem:'Verbal stem',morphology_layer:'Morphology layer',surface:'Surface form',book:'Book',chapter:'Chapter',verse:'Verse' }
const researchLabel = (value: string) => FIELD_LABELS[value] ?? value.replaceAll('_',' ').replace(/\b\w/g, letter => letter.toUpperCase())
const accountLabel = (status: CodexStatus | null) => status?.authentication.accountIdentifier ? `Signed in as ${status.authentication.accountIdentifier}` : status?.authentication.method === 'chatgpt' ? 'Signed in with ChatGPT' : status?.authentication.method === 'api_key' ? 'Signed in with API key' : status?.authentication.method === 'access_token' ? 'Signed in with access token' : 'Signed in'

export function CodexState({ status, detailed = false, language = 'en' }: { status: CodexStatus | null; detailed?: boolean; language?: UiLanguage }) {
  const auth = status?.authentication.state ?? 'checking'
  const missing = auth === 'codex_missing'
  const summary = missing ? t(language,'codexNotFound') : auth === 'checking' ? t(language,'checking') : auth === 'authenticating' ? t(language,'signingIn') : auth === 'signed_out' ? t(language,'loggedOut') : auth === 'error' ? t(language,'authError') : status?.ready ? t(language,'ready') : status?.backend.state === 'sqlite_error' ? t(language,'dbError') : status?.backend.state === 'database_unavailable' ? t(language,'dbUnavailable') : status?.service.state === 'unavailable' || status?.service.state === 'error' ? t(language,'serviceUnavailable') : t(language,'checkingService')
  const symbol = missing ? '⚠' : status?.ready ? '●' : auth === 'checking' || auth === 'authenticating' || status?.service.state === 'checking' ? '◌' : auth === 'signed_out' ? '○' : '⚠'
  const className = missing ? 'status-warning codex-missing' : status?.ready ? 'ready' : auth === 'signed_out' ? 'logged-out' : auth === 'checking' || auth === 'authenticating' ? 'checking' : 'status-warning'
  const detail = status ? `Authentication: ${status.authentication.state}${status.authentication.accountIdentifier?`\nAccount: ${status.authentication.accountIdentifier}`:''}\nCodex service: ${status.service.state}\nSQLite engine: ${status.backend.sqliteHealthy ? 'Ready' : status.backend.state}\nAvailable corpora: ${status.backend.availableCorpusCount}` : 'Authentication: Checking'
  return <div className={`codex-state ${className}`} title={detail}><strong>{symbol} {summary}</strong>{missing&&<span>{t(language,'codexNotFoundHelp')}</span>}{auth === 'signed_in' && <span>{status?.authentication.method==='chatgpt'?t(language,'signedInChatGPT'):accountLabel(status)}</span>}{detailed && status && <dl><dt>{language==='ko'?'인증':'Authentication'}</dt><dd>{status.authentication.state==='codex_missing'?t(language,'codexNotFound'):researchLabel(status.authentication.state)}</dd>{status.authentication.accountIdentifier&&<><dt>{language==='ko'?'계정':'Account'}</dt><dd>{status.authentication.accountIdentifier}</dd></>}<dt>{language==='ko'?'Codex 서비스':'Codex service'}</dt><dd>{researchLabel(status.service.state)}</dd><dt>SQLite engine</dt><dd>{status.backend.sqliteHealthy ? t(language,'ready') : researchLabel(status.backend.state)}</dd><dt>{language==='ko'?'사용 가능한 코퍼스':'Available corpora'}</dt><dd>{status.backend.availableCorpusCount}</dd></dl>}</div>
}

export function EvidenceCard({ evidence }: { evidence: QueryEvidence }) {
  const meta = evidence.metadata
  const isCommand=/^(?:\S*\/)?(?:sqlite3|python\d*|node|rg|grep|find|ls)\b/.test(evidence.sql.trim())
  const sqlCountUnit = /COUNT\s*\(\s*DISTINCT\s+(?:\w+\.)?word_id/i.test(evidence.sql) ? 'Unique words' : /COUNT\s*\(\s*DISTINCT\s+[^)]*(?:document|text)/i.test(evidence.sql) ? 'Unique documents' : /COUNT\s*\(\s*\*\s*\)/i.test(evidence.sql) ? 'Database rows' : undefined
  const countUnit = sqlCountUnit ?? meta?.countUnit
  const aggregateValue = evidence.rows.length === 1 && /\bCOUNT\s*\(/i.test(evidence.sql) ? Object.values(evidence.rows[0]).find(value => typeof value === 'number') : undefined
  return <article className="evidence-card"><h4>{corpusById(evidence.corpusId)?.label}</h4><section><h5>Summary</h5><p>{meta?.purpose ?? 'Read-only corpus query executed.'}</p>{meta?.procedure?.length ? <ol>{meta.procedure.map((step,index)=><li key={index}>{step}</li>)}</ol> : null}</section><section><h5>Search Conditions</h5>{meta?.conditions?.length ? <ul>{meta.conditions.map((condition,index)=><li key={index}>{researchLabel(condition.field)} {condition.operator ?? '='} {condition.value}</li>)}</ul> : <p className="muted">Conditions are preserved in the observable command below.</p>}</section><section><h5>Result</h5><p>{aggregateValue !== undefined ? `${aggregateValue} ${countUnit ?? 'count'}` : countUnit ? `${evidence.rowCount} returned rows; count unit: ${countUnit}` : `${evidence.rowCount} captured evidence block${evidence.rowCount===1?'':'s'}`}{evidence.truncated ? ' (preview truncated)' : ''}</p></section><section><h5>Corpus Evidence</h5>{evidence.rows.length ? evidence.rows.slice(0,5).map((row,index)=><dl className="evidence-row" key={index}>{Object.entries(row).map(([key,value])=><div key={key}><dt>{researchLabel(key)}</dt><dd>{String(value ?? '')}</dd></div>)}</dl>) : <p className="muted">No preview rows.</p>}</section><section><h5>Annotation / Deduplication Notes</h5><p>{meta?.deduplication ?? 'No deduplication claim was supplied.'}</p>{meta?.annotationLayers?.length ? <p>Annotation layers: {meta.annotationLayers.join(', ')}</p> : null}{meta?.excludedLayers?.length ? <p>Excluded: {meta.excludedLayers.join(', ')}</p> : null}{meta?.notes?.map((note,index)=><p key={index}>{note}</p>)}</section><section><h5>Technical Details</h5><p>Captured blocks: {evidence.rowCount} · Execution time: {evidence.durationMs} ms</p>{evidence.error && <p className="error">{evidence.error}</p>}</section><details><summary>{isCommand?'Show command':'Show SQL'}</summary><pre>{evidence.sql}</pre>{!isCommand&&<><h5>Parameters</h5><pre>{JSON.stringify(evidence.params,null,2)}</pre></>}<button onClick={()=>navigator.clipboard.writeText(evidence.sql)}>Copy {isCommand?'command':'SQL'}</button></details></article>
}

const phaseInfo=(id:string,language:UiLanguage)=>({
  'phase-1':[language==='ko'?'연구 단계 1':'Research Phase 1',language==='ko'?'초기 분석 및 검색 계획':'Initial analysis and search planning'],
  'phase-2':[language==='ko'?'연구 단계 2':'Research Phase 2',language==='ko'?'1차 코퍼스 검색':'Primary corpus search'],
  'phase-3':[language==='ko'?'연구 단계 3':'Research Phase 3',language==='ko'?'후속 분석':'Follow-up analysis'],
  'phase-4':[language==='ko'?'연구 단계 4':'Research Phase 4',language==='ko'?'원자료 및 주석 검증':'Source and annotation verification'],
  'phase-5':[language==='ko'?'연구 단계 5':'Research Phase 5',language==='ko'?'근거 종합 및 답변 작성':'Evidence synthesis and answer writing']
}[id]??[language==='ko'?'연구 단계':'Research Phase',''])
function ActivitySteps({ steps, live = false, onEvidence, language = 'en' }: { steps: ResearchActivityStep[]; elapsedMs: number; live?: boolean; onEvidence?(queryId: string): void; language?: UiLanguage }) {
  const groups=new Map<string,ResearchActivityStep[]>();for(const step of steps){const id=step.phaseId??(step.type==='writing'?'phase-5':step.type==='verifying_source'?'phase-4':step.type==='querying'||step.type==='validating'?'phase-2':'phase-1');groups.set(id,[...(groups.get(id)??[]),step])}
  return <div className="activity-phases">{[...groups].map(([id,items])=>{const [label,description]=phaseInfo(id,language),start=Math.min(...items.map(item=>new Date(item.startedAt).getTime())),end=Math.max(...items.map(item=>item.completedAt?new Date(item.completedAt).getTime():Date.now())),running=items.some(item=>item.status==='running');return <details className="activity-phase" open={running||true} key={id}><summary><span><strong>{label}</strong><small>{description}</small></span><time>{running&&live?(language==='ko'?'경과 ':'Elapsed '):(language==='ko'?'총 ':'')}{elapsedLabel(end-start)}</time></summary><div className="activity-steps">{items.map(step=><div className={`activity-step ${step.status}`} key={step.id}><span className="activity-icon">{step.status==='completed'?'✓':step.status==='failed'||step.status==='warning'?'⚠':'●'}</span><div><strong>{step.label}</strong>{step.resultSummary&&<small>{step.resultSummary}</small>}{step.error&&<small className="error">{step.error}</small>}{step.queryId&&onEvidence&&<button className="activity-evidence" onClick={()=>{if(step.queryId)onEvidence(step.queryId)}}>{t(language,'evidence')}</button>}</div><time>{elapsedLabel(step.durationMs??(live?Math.max(0,Date.now()-new Date(step.startedAt).getTime()):0))}</time></div>)}</div></details>})}</div>
}

function SavedActivity({ activity, onEvidence, language }: { activity: ResearchActivity; onEvidence(queryId: string): void; language: UiLanguage }) {
  const [open,setOpen]=useState(false)
  const corpora=new Set(activity.steps.flatMap(step=>step.corpusId?[step.corpusId]:[]))
  const queries=activity.steps.filter(step=>step.type==='querying').length
  return <section className={`activity-summary ${activity.status}`}><button className="activity-toggle" onClick={()=>setOpen(value=>!value)}><span>{activity.status==='completed'?'✓':'⚠'} {t(language,'research')} {t(language,activity.status)} · {elapsedLabel(activity.totalDurationMs)}</span><small>{corpora.size} {t(language,'corpora')} · {queries} {t(language,'queries')} · {t(language,open?'hideActivity':'showActivity')}</small></button>{open&&<ActivitySteps steps={activity.steps} elapsedMs={activity.totalDurationMs} onEvidence={onEvidence} language={language}/>}</section>
}

export function Sidebar({ statuses, selected, setSelected, openAbout, language, mode: _mode,collapsed=false }: { statuses: CorpusStatus[]; selected: CorpusId[]; setSelected(ids: CorpusId[]): void; openAbout(): void; language: UiLanguage; mode:WorkspaceMode;collapsed?:boolean }) {
  return <aside className="sidebar" aria-hidden={collapsed} inert={collapsed}><div className="sidebar-corpus-area"><h1 className="sidebar-brand"><svg className="sidebar-brand-icon" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M2 9h24M4 23h20M2 26h24M14 2 2 7h24L14 2Z"/><path d="M6 10v12m4-12v12m4-12v12m4-12v12m4-12v12"/></svg><span>Eduba Scriptorium</span></h1><h2>{t(language,'corpus')}</h2><div className="corpus-list">{[...SELECTABLE_CORPORA].filter(def=>offeredCorpus(def.id)).sort((left,right)=>Number(['missing','invalid'].includes(statuses.find(s=>s.id===left.id)?.state??''))-Number(['missing','invalid'].includes(statuses.find(s=>s.id===right.id)?.state??''))).map(def => {  /* corpora without a database: greyed and listed last (stable order otherwise), as in the Library */
    const status = statuses.find(s => s.id === def.id) ?? { state: 'checking' }
    const available = status.state === 'available'
    const title = status.state === 'available' ? status.path : status.state === 'invalid' ? `Invalid database: ${status.error ?? ''}` : status.state === 'checking' ? 'Checking...' : 'Database not found'
    const isSelected=selected.includes(def.id)
    return <label className={`corpus-row ${status.state}${isSelected?' selected':''}`} title={title} key={def.id}><input type="checkbox" aria-label={def.label} disabled={!available} checked={isSelected} onChange={event => {if(available)setSelected(event.target.checked ? [...selected, def.id] : selected.filter(id => id !== def.id))}}/><span className="corpus-book" aria-hidden="true"><svg className="corpus-book-closed" viewBox="0 0 24 24" fill="none"><path d="M7 3.5h9.5A2.5 2.5 0 0 1 19 6v14H8a3 3 0 0 1-3-3V5.5A2 2 0 0 1 7 3.5Z"/><path d="M8 3.5V20M8 16.5h11"/></svg><svg className="corpus-book-open" viewBox="0 0 24 24" fill="none"><path d="M12 6.5C9.6 4.9 6.6 4.6 3 5.3v13c3.6-.7 6.6-.4 9 1.2 2.4-1.6 5.4-1.9 9-1.2v-13c-3.6-.7-6.6-.4-9 1.2Z"/><path d="M12 6.5v13"/></svg></span><span className="status-dot" /><span className="corpus-name">{def.label}</span></label>
  })}</div></div><div className="sidebar-footer"><hr/><button onClick={openAbout}>{t(language,'about')}</button></div></aside>
}

export function Onboarding({ choose, language }: { choose(): void; language: UiLanguage }) { return <main className="onboarding"><div><h1>Eduba Scriptorium</h1><p>{language==='ko'?'코퍼스 데이터베이스가 들어 있는 폴더를 선택하세요.':'Select the folder containing your corpus databases.'}</p><button className="primary" onClick={choose}>{language==='ko'?'연구 자료 루트 선택':'Select Corpus Research Root'}</button></div></main> }

// Settings › 평행본문: which target groups the Parallels rail shows, and the curated links hidden in the app (restorable).
function ParallelSettings({settings,onSave}:{settings:AppSettings;onSave(settings:AppSettings):void}){
  const ko=settings.language==='ko',hidden=new Set(settings.parallelHiddenGroups??[])
  return <><h3>{ko?'평행본문':'Parallels'}</h3><div className="settings-parallels">
    <p className="settings-hint">{ko?'평행본문에 표시할 문헌':'Show parallels from'}</p>
    <div className="settings-parallel-groups">{PARALLEL_GROUPS.map(group=><label key={group}><input type="checkbox" checked={!hidden.has(group)} onChange={event=>{const next=new Set(hidden);if(event.target.checked)next.delete(group);else next.add(group);onSave({...settings,parallelHiddenGroups:PARALLEL_GROUPS.filter(item=>next.has(item))})}}/><span className={`relation-dot relation-dot-group-${group}`} aria-hidden="true"/>{parallelGroupLabel(group,ko)}</label>)}</div>
  </div></>
}

export function SettingsDialog({ open=true, settings, version, onChangeRoot, onSave, onClose }: { open?:boolean; settings: AppSettings; version?:string; onChangeRoot(): void; onSave(settings: AppSettings): void; onClose(): void }) {
  const language=settings.language
  const memoSize=settings.memoFontSize??13
  const [checkingUpdates,setCheckingUpdates]=useState(false)
  const checkForUpdates=window.ancientSources?.checkForUpdates
  const check=async()=>{
    setCheckingUpdates(true)
    try{await checkForUpdates?.()}finally{setCheckingUpdates(false)}
  }

  return open?<><div className="modal-backdrop" onMouseDown={onClose}><section className="modal settings" role="dialog" aria-modal="true" onMouseDown={e => e.stopPropagation()}>
    <h2>{t(language,'settings')}</h2><h3>{t(language,'general')}</h3><label>{t(language,'researchRoot')}</label><div className="path-row"><code>{settings.researchRoot}</code><button onClick={onChangeRoot}>{t(language,'change')}</button></div>
    <h3>{t(language,'appearance')}</h3><div className="settings-choice-grid"><label htmlFor="theme">{language==='ko'?'테마':'Theme'}</label><select id="theme" value={settings.theme} onChange={e => onSave({ ...settings, theme: e.target.value as AppSettings['theme'] })}><option value="maine-forest">{language==='ko'?'메인 포레스트':'Maine Forest'}</option><option value="terracotta">{language==='ko'?'텍사스 사막':'Texas Desert'}</option><option value="light">{language==='ko'?'캘리포니아 오션':'California Ocean'}</option><option value="dark">{t(language,'dark')}</option>{settings.theme==='system'&&<option value="system">{t(language,'system')}</option>}</select><label htmlFor="verse-style">{language==='ko'?'줄 간격':'Verse dividers'}</label><SettingsSwitch id="verse-style" label={language==='ko'?'줄 간격':'Verse dividers'} checked={settings.reader.verseStyle!=='selection'} onChange={checked=>onSave({...settings,reader:{...settings.reader,verseClickHighlight:settings.reader.verseClickHighlight??settings.reader.verseStyle==='selection',verseStyle:checked?'separators':'selection'}})} onLabel={language==='ko'?'켜짐':'On'} offLabel={language==='ko'?'꺼짐':'Off'}/><label htmlFor="verse-click-highlight">{language==='ko'?'클릭시 하이라이트':'Highlight on click'}</label><SettingsSwitch id="verse-click-highlight" label={language==='ko'?'클릭시 하이라이트':'Highlight on click'} checked={settings.reader.verseClickHighlight??settings.reader.verseStyle==='selection'} onChange={checked=>onSave({...settings,reader:{...settings.reader,verseClickHighlight:checked}})} onLabel={language==='ko'?'켜짐':'On'} offLabel={language==='ko'?'꺼짐':'Off'}/><label htmlFor="bookmark-paper">{language==='ko'?'북마크 종이 효과':'Bookmark paper'}</label><SettingsSwitch id="bookmark-paper" label={language==='ko'?'북마크 종이 효과':'Bookmark paper'} checked={settings.bookmarkPaper===true} onChange={checked=>onSave({...settings,bookmarkPaper:checked})} onLabel={language==='ko'?'켜짐':'On'} offLabel={language==='ko'?'꺼짐':'Off'}/></div>
    <h3>{language==='ko'?'메모':'Memo'}</h3><div className="settings-memo">
      <label htmlFor="memo-font-size">{language==='ko'?'글자 크기':'Font size'}</label><div className="settings-font-size"><button type="button" aria-label={language==='ko'?'메모 글자 작게':'Decrease memo font size'} disabled={memoSize<=10} onClick={()=>onSave({...settings,memoFontSize:Math.max(10,memoSize-1)})}>−</button><select id="memo-font-size" value={memoSize} onChange={e=>onSave({...settings,memoFontSize:Number(e.target.value)})}>{Array.from({length:15},(_,index)=>index+10).map(size=><option key={size} value={size}>{size}px{size===13?(language==='ko'?' (기본)':' (default)'):''}</option>)}</select><button type="button" aria-label={language==='ko'?'메모 글자 크게':'Increase memo font size'} disabled={memoSize>=24} onClick={()=>onSave({...settings,memoFontSize:Math.min(24,memoSize+1)})}>+</button></div>
      <span id="memo-style-label">{language==='ko'?'스타일':'Style'}</span><div className="settings-segmented" role="radiogroup" aria-label={language==='ko'?'메모 스타일':'Memo style'}>{(['margin','postit'] as const).map(value=><button type="button" role="radio" aria-checked={(settings.memoStyle??'margin')===value} className={(settings.memoStyle??'margin')===value?'selected':''} key={value} onClick={()=>onSave({...settings,memoStyle:value})}>{value==='margin'?(language==='ko'?'여백':'Margin'):(language==='ko'?'포스트잇':'Sticky note')}</button>)}</div>
      <span>{language==='ko'?'위치':'Placement'}</span><div className="settings-segmented settings-memo-placement" role="radiogroup" aria-label={language==='ko'?'메모 위치':'Memo placement'}>{(['auto','left','below'] as const).map(value=><button type="button" role="radio" aria-checked={(settings.memoPlacement??'auto')===value} className={(settings.memoPlacement??'auto')===value?'selected':''} key={value} onClick={()=>onSave({...settings,memoPlacement:value})}>{value==='auto'?(language==='ko'?'자동':'Automatic'):value==='left'?(language==='ko'?'왼쪽 여백':'Left margin'):(language==='ko'?'구절 아래':'Under the verse')}</button>)}</div>
    </div>
    <ParallelSettings settings={settings} onSave={onSave}/>
    <h3>언어/Language</h3><div className="settings-segmented" role="radiogroup" aria-label="언어/Language">{(['ko','en'] as const).map(value=><button type="button" role="radio" aria-checked={language===value} className={language===value?'selected':''} key={value} onClick={()=>onSave({...settings,language:value})}>{value==='ko'?'한국어':'English'}</button>)}</div>{language==='en'&&<div className="settings-korean-toggle"><span>Show Korean translation toggle in English UI</span><SettingsSwitch label="Show Korean translation toggle in English UI" checked={settings.reader.showKoreanInEnglishUi??false} onChange={checked=>onSave({...settings,reader:{...settings.reader,showKoreanInEnglishUi:checked}})} onLabel="On" offLabel="Off"/></div>}<footer>
      {checkForUpdates&&<div className="settings-update-row">
        {version&&<span>{language==='ko'?`현재 버전 ${version}`:`Current version ${version}`}</span>}
        <button type="button" disabled={checkingUpdates} onClick={()=>void check()}>{language==='ko'?(checkingUpdates?'업데이트 확인 중…':'업데이트 확인'):(checkingUpdates?'Checking for updates…':'Check for updates')}</button>
      </div>}
      <div className="settings-close-row"><button onClick={onClose}>{t(language,'close')}</button></div>
    </footer>
  </section></div></>:null
}

// Re-export existing public helpers for consumer/test compatibility.
export * from './LibraryControls'
export { formatBdbArticleHtml } from './bdbPresentation'
export {sourceTextParts,type SourceTextPart} from './sourceTextParts'

// Tablet side codes of the CUC corpus (obv., rev., le.e., u.e., low.e., r.e.): shown above the first line of each side.
const UGARIT_SIDES:Record<string,[string,string]>={'obv.':['앞면','Obverse'],'rev.':['뒷면','Reverse'],'le.e.':['왼쪽 가장자리','Left edge'],'low.e.':['아래쪽 가장자리','Lower edge'],'up.e.':['위쪽 가장자리','Upper edge'],'u.e.':['위쪽 가장자리','Upper edge'],'r.e.':['오른쪽 가장자리','Right edge']}
const ugaritSideLabel=(side:string,_language:UiLanguage)=>{const known=UGARIT_SIDES[side.replace('?','').trim()];return known?`${known[1]}${side.includes('?')?'?':''} (${side.trim()})`:side}
const READING_WIDTH_WILL_CHANGE='library-reading-width-will-change'

// Bible Readers and Mishnah show the chapter between Previous/Next; document corpora (Akkadian, Ugaritic, Egyptian, Hittite …) show no title there,
// so the buttons keep a fixed distance whatever the length of the document name.
function ReaderNavigation({data,language,navigationUnit,onNavigate,position}:{data:DocumentReaderData;language:UiLanguage;navigationUnit:string;onNavigate(location:DocumentLocation):void;position:'top'|'bottom'}){
return <nav className={`reader-navigation reader-navigation-${position}`} aria-label={`${position==='top'?'Top':'Bottom'} document navigation`}><button disabled={!data.previous} title={language==='ko'?undefined:`Previous ${navigationUnit}`} aria-label={language==='ko'?undefined:`Previous ${navigationUnit}`} onClick={()=>data.previous&&onNavigate({...data.previous,selectToken:false})}>← {language==='ko'?`이전 ${navigationUnit}`:position==='top'?'Prev':`Previous ${navigationUnit}`}</button>{(bibleLibraryCorpora.has(data.corpusId)||data.corpusId==='mishnah')&&<span>{bibleLibraryCorpora.has(data.corpusId)?localizeBibleLabel(data.subtitle??data.title,language):data.subtitle??data.title}</span>}<button disabled={!data.next} title={language==='ko'?undefined:`Next ${navigationUnit}`} aria-label={language==='ko'?undefined:`Next ${navigationUnit}`} onClick={()=>data.next&&onNavigate({...data.next,selectToken:false})}>{language==='ko'?`다음 ${navigationUnit}`:position==='top'?'Next':`Next ${navigationUnit}`} →</button></nav>
}

function ReaderQuickNavigation({language,onNavigate}:{language:UiLanguage;onNavigate(query:string):Promise<boolean>}){
  const workspaceTab=useContext(WorkspaceTabContext)
  const [query,setQuery]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
  const submit=async()=>{const value=query.trim();if(!value||busy)return;setBusy(true);setError('');try{if(await onNavigate(value))setQuery('');else setError(language==='ko'?'위치를 찾을 수 없습니다.':'Reference not found.')}catch{setError(language==='ko'?'위치를 열 수 없습니다.':'Could not open reference.')}finally{setBusy(false)}}
  const form=useRef<HTMLFormElement>(null),box=error?form.current?.getBoundingClientRect():undefined
  // The toolbar scrolls horizontally and clips overflow, so the error floats in a body portal below the field.
  const errorPopup=workspaceTab.active&&error&&<span role="alert" className="reader-quick-nav-error" style={box?{position:'fixed',top:box.bottom+4,left:box.left,zIndex:40}:undefined}>{error}</span>
  return <form ref={form} className="reader-quick-nav" role="search" onSubmit={event=>{event.preventDefault();void submit()}}><input type="search" aria-label={language==='ko'?'Reader 빠른 이동':'Reader quick navigation'} placeholder={language==='ko'?'빠른 이동':'Go to…'} value={query} disabled={busy} onChange={event=>{setQuery(event.target.value);setError('')}}/>{errorPopup&&createPortal(errorPopup,document.body)}</form>
}


function SourceAnalysisRows({sourceParsing,sourcePrediction,hideDuplicatePrediction=false}:{sourceParsing?:string;sourcePrediction?:string;hideDuplicatePrediction?:boolean}){
  return <>{sourceParsing&&<div><dt>ETCBC parsing</dt><dd>{sourceParsing}</dd></div>}{sourcePrediction&&(!hideDuplicatePrediction||sourcePrediction!==sourceParsing)&&<div><dt>Source prediction (non-authoritative)</dt><dd>{sourcePrediction}</dd></div>}</>
}

function DetailMorphology({morphology,partOfSpeech}:{morphology?:string;partOfSpeech?:string}){
  const value=morphologyWithoutPos(morphology,partOfSpeech)
  return value?<div><dt>Morphology</dt><dd><MorphologyText value={value}/></dd></div>:null
}

function BdbWordDetailSectionImpl({token,bdbAvailable,language,onOpenInSplit}:{token:ContextToken;bdbAvailable:boolean|undefined;language:UiLanguage;onOpenInSplit?:(location:DocumentLocation)=>void}){
  const entries=token.bdbEntries??[]
  return <><section className="correspondence-detail bdb-word-detail-section" aria-label="BDB"><h4>BDB</h4>{bdbAvailable===false?<p className="muted">Not installed</p>:token.bdbMappingState==='ambiguous'?<><p className="muted">Multiple possible entries</p><div className="bdb-candidate-list">{entries.map(entry=><article key={entry.entryId}><div className="lexicon-entry-heading"><strong dir="rtl">{entry.headword}</strong><button disabled={!onOpenInSplit} onClick={()=>onOpenInSplit?.(entry.location)}>{splitActionLabel(language)}</button></div>{entry.shortDefinition&&<p className="lexicon-entry-meaning">{entry.shortDefinition}</p>}</article>)}</div></>:entries.length?entries.map(entry=><article className="bdb-detail-entry" key={entry.entryId}><div className="lexicon-entry-heading"><strong dir="rtl">{entry.headword}</strong><button disabled={!onOpenInSplit} onClick={()=>onOpenInSplit?.(entry.location)}>{splitActionLabel(language)}</button></div>{entry.shortDefinition&&<p className="lexicon-entry-meaning">{entry.shortDefinition}</p>}</article>):<p className="muted">No exact mapping</p>}</section></>
}

/** Aleppo apparatus detail: Aleppo reading, Leningrad reading, difference type, status and the original MAM apparatus. */
/** Readable context for an annotation in this reader (label like "창 1:1", a short excerpt, the location to reopen it). */
type BhsWitnessEdition='Aleppo'|'SP'|'DSS'
const bhsWitnessTokenTarget=(edition:BhsWitnessEdition,word:WitnessWord):AnnotationTarget|undefined=>word.id===undefined?undefined:tokenTarget('bhs',`witness:${edition}:${word.id}`)
function annotationContext(data:DocumentReaderData,target:AnnotationTarget,language:UiLanguage):AnnotationContext|undefined{
  let unit:DocumentReaderData['units'][number]|undefined,token:ContextToken|undefined,witness:{edition:BhsWitnessEdition;word:WitnessWord}|undefined
  if(isDocumentTarget(target)){const title=data.corpusId==='bhs'||data.corpusId==='lxx'||data.corpusId==='nt'?localizeBibleLabel(data.title,language):data.title;return {label:title,excerpt:(data.subtitle??'').slice(0,300),location:data.location}}
  if(target.corpusId!==data.corpusId)return undefined
  const lookup=readerLookup(data.units)
  if(target.targetType==='passage')unit=lookup.unit(String(passageUnitId(target.targetKey)))
  else if(target.targetType==='range'&&target.range)unit=lookup.unit(target.range.start.unitId)
  else {
    const hit=lookup.token(target.targetKey)
    if(hit){unit=hit.unit;token=hit.token}
    else if(data.corpusId==='bhs'&&target.targetKey.startsWith('witness:')){
      const match=lookup.witness(target.targetKey)
      if(match){unit=match.unit;witness=match}
    }
  }
  if(!unit)return undefined
  const text=unit.primaryText??'',range=target.range
  const excerpt=token?token.surface:witness?.word.text??(range&&range.layer==='source'&&range.start.unitId===range.end.unitId?text.slice(range.start.offset,range.end.offset):text)
  return {label:`${verseCitation(unit.id,data.title,unit.label,language,data.location)}${witness?` · ${witness.edition}`:''}`,excerpt:excerpt.trim().slice(0,300),location:{...data.location,contextUnitId:unit.id,tokenId:token?.id??unit.tokens[0]?.id??data.location.tokenId,tokenPosition:token?.position??unit.tokens[0]?.position??1}}
}

// Memo placement/width from Settings (App broadcasts 'memo-settings'); cached at module level so a Reader mounted later starts right.
type MemoPrefs={placement:'auto'|'left'|'below';width?:number}
let lastMemoPrefs:MemoPrefs={placement:'auto'}
if(typeof window!=='undefined')window.addEventListener('memo-settings',event=>{lastMemoPrefs=(event as CustomEvent<MemoPrefs>).detail})
function useMemoPrefs(){
  const [prefs,setPrefs]=useState<MemoPrefs>(lastMemoPrefs)
  useEffect(()=>{const sync=(event:Event)=>setPrefs((event as CustomEvent<MemoPrefs>).detail);window.addEventListener('memo-settings',sync);return()=>window.removeEventListener('memo-settings',sync)},[])
  return prefs
}
const MEMO_DEFAULT_WIDTH=380,MEMO_MIN_WIDTH=140

/** One verse's memo in the left margin: plain small text with a rule (no box); a background only while it is being edited. */
function MemoMargin({unitId,note,edit,language,onStart,onDraft,onFinish,onResizeStart}:{unitId:string;note:string;edit?:string;language:UiLanguage;onStart(unitId:string):void;onDraft(draft:string):void;onFinish(save:boolean):void;onResizeStart?(event:MouseEvent):void}){
  const ko=language==='ko'
  const grip=onResizeStart&&<span className="memo-resize" role="separator" aria-orientation="vertical" aria-label={ko?'메모 폭 조절':'Resize memo width'} onMouseDown={onResizeStart} onClick={event=>event.stopPropagation()} onDoubleClick={event=>event.stopPropagation()}/>
  if(edit!==undefined)return <div className="memo-margin editing" onClick={event=>event.stopPropagation()}>{grip}<textarea autoFocus aria-label={ko?'구절 메모':'Verse memo'} value={edit} onChange={event=>onDraft(event.target.value)} onBlur={()=>onFinish(true)} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();onFinish(false)}else if(event.key==='Enter'&&(event.metaKey||event.ctrlKey)){event.preventDefault();onFinish(true)}}}/></div>
  return <div className={`memo-margin${note?' has-note':''}`} onMouseDown={event=>{if(event.detail>1)event.preventDefault()}} onDoubleClick={event=>{event.stopPropagation();onStart(unitId)}} onClick={note?event=>{event.stopPropagation();onStart(unitId)}:undefined} title={note?(ko?'클릭하여 수정':'Click to edit'):undefined}>
    {grip}{note?<div className="memo-text">{note}</div>:<span className="memo-add">{ko?'＋ 메모 (더블클릭)':'+ Memo (double-click)'}</span>}
  </div>
}

/** Local Search native-script cell: ORACC signs (with source/breakage styling), else the corpus' own Unicode text. Hittite TLHdig has
 *  cuneiform per line only, so its cell shows the word's whole line (marked as such). */
function ScriptCell({row,corpusId,language}:{row:ResearchRow;corpusId?:CorpusId;language:UiLanguage}){
  const str=(value:unknown)=>typeof value==='string'&&value?value:undefined
  if(Array.isArray(row.raw.cuneiform))return <CuneiformLine signs={row.raw.cuneiform as CuneiformSign[]} language={language} period={row.raw.period} documentId={str(row.raw.oracc_id)??str(row.raw.p_id)} compact/>
  const text=row.values.script
  if(text===undefined||text===null||text==='')return null
  const line=row.raw.script_scope==='line'
  if(corpusId==='egyptian')return <HieroglyphText className="script-cell" language={language} words={[{text:String(text),word:str(row.raw.transcription)??str(row.values.word),gardiner:str(row.raw.script_gardiner),inventory:str(row.raw.script_inventory)}]}/>
  if(corpusId==='hittite')return <HittiteCuneiform scriptLanguage={str(row.raw.script_language)} className={`script-cell${line?' script-line':''}`} language={language} line={line} text={String(text)} transliteration={str(row.raw.transliteration)}/>
  return <span className="script-cell cuneiform-text" lang={corpusId==='ugaritic'?'uga-Ugar':'akk-Xsux'} dir="ltr">{String(text)}</span>
}


const NO_SIGLA:ReadonlyArray<readonly [string,string]>=[]
function AleppoApparatusContent({word,language,sigla=NO_SIGLA}:{word:WitnessWord;language:UiLanguage;sigla?:ReadonlyArray<readonly [string,string]>}){
  const ko=language==='ko',label=(pair:readonly [string,string])=>ko?pair[0]:pair[1]
  // Apparatus text stays verbatim; a click on a siglum shows which manuscript/edition it stands for.
  const [siglum,setSiglum]=useState<{note:number;index:number;siglum:string;meaning:string}|null>(null)
  return <div className="aleppo-apparatus-detail">
    {(word.apparatus??[]).map(note=><dl key={note.id}>
      <div><dt>{ko?'알레포 읽기':'Aleppo reading'}</dt><dd lang="he">{note.aleppoReading??note.statedReading??(ko?'— (각주만 있음)':'— (apparatus only)')}</dd></div>
      <div><dt>{ko?'레닌그라드 읽기':'Leningrad reading'}</dt><dd lang="he">{note.leningradReading??'—'}</dd></div>
      <div><dt>{ko?'차이 종류':'Difference type'}</dt><dd>{note.differsFromLeningrad==='false'?(ko?'차이 없음':'No difference'):note.variantType?label(ALEPPO_TYPE[note.variantType]??ALEPPO_TYPE.other):'—'}{note.differsFromLeningrad==='unknown'&&<small> · {ko?'판단 불가':'undetermined'}</small>}</dd></div>
      <div><dt>{ko?'각주 원문':'Apparatus'}</dt><dd dir="rtl" lang="he" className="aleppo-apparatus-original"><ApparatusInline text={note.apparatusOriginal} sigla={sigla} onMeaning={meaning=>setSiglum(current=>current?.note===note.id&&current.meaning===meaning?null:{note:note.id,index:0,siglum:'',meaning})}/></dd></div>
      {(ko?note.translationKo:note.translationEn)&&<div><dt>{ko?'각주 번역':'Apparatus translation'}</dt><dd className="apparatus-translation" dir="ltr" lang={language}><ApparatusInline text={(ko?note.translationKo:note.translationEn)!} sigla={sigla} onMeaning={meaning=>setSiglum(current=>current?.note===note.id&&current.meaning===meaning?null:{note:note.id,index:0,siglum:'',meaning})}/></dd></div>}
      {siglum?.note===note.id&&<div><dd className="aleppo-siglum-meaning" dir="ltr">{siglum.meaning}</dd></div>}
    </dl>)}
    {(word.masorahNotes??[]).map(note=><dl key={`m${note.id}`} className="aleppo-masorah-note">
      <div><dt>{ko?'종류':'Kind'}</dt><dd>{aleppoNoteKindLabel(note,language)}</dd></div>
        {note.original&&<div><dt>{ko?'각주 원문':'Note'}</dt><dd dir="rtl" lang="he" className="aleppo-apparatus-original"><ApparatusInline text={note.original} sigla={sigla} onMeaning={meaning=>setSiglum(current=>current?.note===-note.id&&current.meaning===meaning?null:{note:-note.id,index:0,siglum:'',meaning})}/></dd></div>}
        {aleppoNoteTranslation(note,language)&&<div><dt>{ko?'각주 번역':'Note translation'}</dt><dd className="apparatus-translation" dir="ltr" lang={language}><ApparatusInline text={aleppoNoteTranslation(note,language)!} sigla={sigla} onMeaning={meaning=>setSiglum(current=>current?.note===-note.id&&current.meaning===meaning?null:{note:-note.id,index:0,siglum:'',meaning})}/></dd></div>}
        {siglum?.note===-note.id&&<div><dd className="aleppo-siglum-meaning" dir="ltr">{siglum.meaning}</dd></div>}
    </dl>)}
    <p className="muted aleppo-apparatus-source">{ko?'출처: MAM(Miqra according to the Masorah) 각주 · CC BY-SA 4.0':'Source: MAM (Miqra according to the Masorah) apparatus · CC BY-SA 4.0'}</p>
  </div>
}
function AleppoApparatusPanel({word,language,sigla=NO_SIGLA,onClose}:{word:WitnessWord;language:UiLanguage;sigla?:ReadonlyArray<readonly [string,string]>;onClose():void}){
  return <WordDetailSurface corpusId="aleppo" className="witness-word-detail aleppo-apparatus-detail"><header><h3>{language==='ko'?'알레포 사본 각주':'Aleppo Codex Apparatus'}</h3><button onClick={onClose}>×</button></header><AleppoApparatusContent word={word} language={language} sigla={sigla}/></WordDetailSurface>
}
function aleppoNoteRows(notes:NonNullable<WitnessWord['apparatus']>,language:UiLanguage):Array<[string,string,UiLanguage?]>{
  return notes.flatMap(note=>{
    const ko=language==='ko',difference=(ALEPPO_TYPE[note.variantType??'other']??ALEPPO_TYPE.other)[ko?0:1],translation=ko?note.translationKo:note.translationEn
    return [[ko?'차이:':'Difference:',difference] as [string,string],[ko?'각주:':'Note:',note.apparatusOriginal] as [string,string],...(translation?[[ko?'번역:':'Translation:',translation,language] as [string,string,UiLanguage]]:[])]
  })
}
// BHS witness layers (SP, DSS): global reader preferences persisted in settings, synced across panes by window events (same model as Delitzsch).
function TargumText({text,tokens,language,onSelect,selectedId}:{text:string;tokens:ContextToken[];language:UiLanguage;onSelect(token:ContextToken):void;selectedId?:string|number}){
  return <>{sourceTextParts(text,tokens).map((part,index)=>part.token?<span key={index} role="button" tabIndex={0} className={`source-token targum-token${part.token.editorialNote?' has-manuscript-marker':''}${part.token.id===selectedId?' selected-token':''}`} data-token-id={part.token.id} onClick={()=>onSelect(part.token!)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect(part.token!)}}}><ManuscriptToken text={part.text} token={part.token} language={language}/></span>:part.text)}</>
}
type LayerKey='ntDelitzsch'|'oraccCdliEnglish'|'bhsCatssLxx'|'egyptianGerman'|'egyptianEnglish'|'egyptianKorean'|'ancientKorean'|'ancientEnglish'|'extraBiblicalKorean'|'extraBiblicalEnglish'|'ugariticKorean'|'ugariticEnglish'|'dssEnglish'|'bhsOriginal'|'ntOriginal'|'dssKorean'|'bhsMishnah'|'mishnahEnglish'|'mishnahKorean'|'mishnahBhs'|'showKoreanInEnglishUi'|'bhsAleppo'|'bhsSp'|'bhsDss'|'bhsTg'|'memoMargin'
// Suspended in 0.9.3, restored in 1.0.19 (user decision): Sefaria Onkelos/Jonathan/Writings only, shown as plain text between DSS and LXX.
const BHS_TARGUM_LAYER_ENABLED = true
// Never reuse a reader setting across different settings providers.
const layerPreferences=new WeakMap<object,Partial<Record<LayerKey,boolean>>>()
const LAYER_EVENTS={ntDelitzsch:'nt-delitzsch-visibility',oraccCdliEnglish:'oracc-cdli-translation-visibility',bhsCatssLxx:'bhs-catss-lxx-visibility',egyptianGerman:'egyptian-german-visibility',egyptianEnglish:'egyptian-english-visibility',egyptianKorean:'egyptian-korean-visibility',ancientKorean:'ancient-korean-visibility',ancientEnglish:'ancient-english-visibility',extraBiblicalKorean:'extra-biblical-korean-visibility',extraBiblicalEnglish:'extra-biblical-english-visibility',ugariticKorean:'ugaritic-korean-visibility',ugariticEnglish:'ugaritic-english-visibility',dssEnglish:'dss-english-visibility',bhsOriginal:'bhs-original-visibility',ntOriginal:'nt-original-visibility',dssKorean:'dss-korean-visibility',bhsMishnah:'bhs-mishnah-visibility',mishnahEnglish:'mishnah-english-visibility',mishnahKorean:'mishnah-korean-visibility',mishnahBhs:'mishnah-bhs-visibility',showKoreanInEnglishUi:'korean-in-english-ui-visibility',bhsAleppo:'bhs-aleppo-visibility',bhsSp:'bhs-sp-visibility',bhsDss:'bhs-dss-visibility',bhsTg:'bhs-tg-visibility',memoMargin:'memo-margin-visibility'} as const
// Saves are chained so two quick toggles never read the same settings snapshot and overwrite each other.
let layerSave:Promise<unknown>=Promise.resolve()
// Layer effects mounted in the same render share one in-flight settings read.
// Release it on completion; later readers still refresh from persisted settings.
let layerSettingsRead:{api:typeof window.ancientSources;request:Promise<AppSettings>}|undefined
// Reader toggles save one reader setting themselves; the saved settings are announced so App's settings snapshot
// (which it saves whole) does not later write the old value back.
const saveReaderSetting=(change:(settings:AppSettings)=>AppSettings)=>window.ancientSources.getSettings().then(settings=>window.ancientSources.saveSettings(change(settings))).then(saved=>{window.dispatchEvent(new CustomEvent('eduba-settings-saved',{detail:saved}));return saved})
function readLayerSettings(){
  const api=window.ancientSources
  if(layerSettingsRead?.api===api)return layerSettingsRead.request
  const request=api.getSettings()
  const pending={api,request};layerSettingsRead=pending
  void request.then(()=>{if(layerSettingsRead===pending)layerSettingsRead=undefined},()=>{if(layerSettingsRead===pending)layerSettingsRead=undefined})
  return request
}
function useReaderLayerPreference(key:LayerKey,enabled=true){
  const defaultValue=key.startsWith('egyptian')||key==='ancientKorean'||key==='ancientEnglish'||key==='bhsOriginal'||key==='ntOriginal'||key==='dssEnglish'
  const api=window.ancientSources??window
  let lastLayerPreference=layerPreferences.get(api)
  if(!lastLayerPreference){lastLayerPreference={};layerPreferences.set(api,lastLayerPreference)}
  const [value,setValue]=useState(()=>lastLayerPreference[key]??defaultValue)
  const setLocal=(next:boolean)=>{lastLayerPreference[key]=next;setValue(next)}
  useEffect(()=>{
    if(!enabled)return
    let alive=true,changed=false
    const sync=(event:Event)=>{changed=true;setLocal(Boolean((event as CustomEvent<boolean>).detail))}
    window.addEventListener(LAYER_EVENTS[key],sync)
    if(typeof window.ancientSources?.getSettings==='function')void readLayerSettings().then(settings=>{if(alive&&!changed)setLocal(settings.reader[key]??defaultValue)},()=>undefined)
    return()=>{alive=false;window.removeEventListener(LAYER_EVENTS[key],sync)}
  },[key,enabled])
  const toggle=()=>{const next=!value;setLocal(next);window.dispatchEvent(new CustomEvent(LAYER_EVENTS[key],{detail:next}));if(window.ancientSources&&typeof window.ancientSources.getSettings==='function'&&typeof window.ancientSources.saveSettings==='function')layerSave=layerSave.then(()=>saveReaderSetting(settings=>({...settings,reader:{...settings.reader,[key]:next}}))).catch(()=>undefined)}
  return [value,toggle] as const
}
/** DSS witness text: reconstruction brackets, lost spans and illegible traces are greyed. */
/** DSS text without sign data: editor's reconstructions ([…]) shown lighter instead of bracketed. */
const dssWitnessText=(text:string)=>{let inside=false;return text.split(/(\[…\]|[\[\]]|◦)/).filter(Boolean).map((part,index)=>{if(part==='[…]')return <span className="dss-lacuna" key={index}>…</span>;if(part==='[')return (inside=true,null);if(part===']')return (inside=false,null);if(part==='◦')return <span className="dss-mark" key={index}>{part}</span>;return inside?<span className="dss-recon" key={index}>{part}</span>:part})}
const DSS_VISIBLE_WITNESSES=1
// Several Readers can share one pane's highlight names (e.g. the tabs of the main pane). Each Reader keeps its own ranges here and
// the pane's CSS highlights are rebuilt from all of them, so one Reader repainting never wipes another Reader's text highlights.
const paneHighlightRanges=new Map<string,Map<string,Map<HighlightStyle,Range[]>>>()
function commitPaneHighlights(paneId:string){
  const registry=(CSS as unknown as {highlights?:Map<string,unknown>}).highlights,HighlightCtor=(window as unknown as {Highlight?:new(...ranges:Range[])=>unknown}).Highlight
  if(!registry||!HighlightCtor)return
  const readers=[...(paneHighlightRanges.get(paneId)?.values()??[])]
  for(const style of HIGHLIGHT_STYLES){const name=`acl-user-${paneId}-${style}`,ranges=readers.flatMap(reader=>reader.get(style)??[]);if(ranges.length)registry.set(name,new HighlightCtor(...ranges));else registry.delete(name)}
}
export function DocumentReader({data,language,onBack,onPreviousDocument,previousDisabled=false,restoreScrollTop,onForwardDocument,onSearch:onSearchForPane,onNavigate,onQuickNavigate,onOpenInSplit,originPaneId='primary',backLabel,translationVisibility,onTranslationVisibilityChange,catssLxxVisible,onCatssLxxVisibleChange,externalTranslationVisible,onExternalTranslationVisibleChange,libraryFontScale,onLibraryFontScaleChange,libraryReadingWidth,onLibraryReadingWidthChange,findInDocument:findDocumentEnabled=false}:{data:DocumentReaderData;language:UiLanguage;onBack():void;onPreviousDocument?():void;previousDisabled?:boolean;restoreScrollTop?:number;onForwardDocument?():void;onSearch(field:'surface'|'lemma'|'root',value:string,originPaneId:PaneId,corpusId?:CorpusId):void;onNavigate(location:DocumentLocation):void;onQuickNavigate?:(query:string)=>Promise<boolean>;onOpenInSplit?:(location:DocumentLocation)=>void;originPaneId?:PaneId;backLabel?:string;translationVisibility?:AppSettings['reader']['translationVisibility'];onTranslationVisibilityChange?:(corpus:'bhs'|'nt',value:{KRV:boolean;WEB:boolean})=>void;catssLxxVisible?:boolean;onExternalTranslationVisibleChange?:(value:boolean)=>void;onCatssLxxVisibleChange?:(value:boolean)=>void;externalTranslationVisible?:boolean;libraryFontScale?:LibraryFontScale;onLibraryFontScaleChange?:(value:LibraryFontScale)=>void;libraryReadingWidth?:number;onLibraryReadingWidthChange?:(value:number)=>void;findInDocument?:boolean}){
  const findInDocument=findDocumentEnabled||data.corpusId==='bhs'||data.corpusId==='nt'
  const BdbWordDetailSection=(props:Omit<Parameters<typeof BdbWordDetailSectionImpl>[0],'language'>)=><BdbWordDetailSectionImpl {...props} language={language}/>
  const readerElement=useRef<HTMLElement>(null)
  const highlightOwner=useId()
  const presentation=useReaderPresentation()
  useEffect(()=>{
    const root=readerElement.current,toolbar=root?.querySelector<HTMLElement>('.reader-toolbar')
    if(!root||!toolbar)return
    const update=()=>root.style.setProperty('--reader-toolbar-height',`${toolbar.getBoundingClientRect().height}px`)
    update()
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(update)
    observer?.observe(toolbar)
    return()=>{observer?.disconnect();root.style.removeProperty('--reader-toolbar-height')}
  },[data.corpusId])
  // When the document title scrolls under the sticky toolbar, show it in the toolbar after Quick navigation / Previous document.
  // A scroll listener (one rAF per frame) compares the title with the toolbar's bottom: robust to toolbar height changes.
  // The label is an overlay in a zero-width anchor, so it never moves any control; its width is capped at the gap before
  // the chapter navigation.
  const [titleTucked,setTitleTucked]=useState(false)
  useEffect(()=>{
    const root=readerElement.current,scroller=root?.closest<HTMLElement>('.workspace-pane-scroll')
    if(!root||!scroller)return
    let frame=0
    const measure=()=>{frame=0
      const title=root.querySelector<HTMLElement>('.reader-heading-primary h2'),toolbar=root.querySelector<HTMLElement>('.reader-toolbar')
      if(!title||!toolbar)return
      const bar=toolbar.getBoundingClientRect(),tucked=title.getBoundingClientRect().bottom<=bar.bottom+1
      const anchor=root.querySelector<HTMLElement>('.reader-floating-title'),nav=toolbar.querySelector<HTMLElement>('.reader-navigation')
      if(anchor){const left=anchor.getBoundingClientRect().left,limit=(nav?nav.getBoundingClientRect().left:bar.right)-left-14;anchor.style.setProperty('--floating-title-max',`${Math.max(0,Math.floor(limit))}px`)}
      setTitleTucked(tucked)
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)}
    measure()
    scroller.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule)
    const resize=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule);resize?.observe(root)
    return()=>{scroller.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);resize?.disconnect();if(frame)cancelAnimationFrame(frame)}
  },[data.corpusId,data.title,data.location.documentId,data.location.chapter])
  const documentKey=[data.corpusId,data.location.documentId,data.location.documentOccurrenceId,data.location.book,data.location.chapter,data.location.contextUnitId].join(':')
  useReaderViewportAnchor(readerElement,documentKey)
  // BDB full article opened from Word Detail: scroll to the marked lexical entry (below the sticky toolbar via scroll-margin).
  const bdbFocus=data.corpusId==='bdb'?data.metadata.articleFocusLexicalEntryId:undefined
  useEffect(()=>{if(!bdbFocus)return;const frame=window.requestAnimationFrame(()=>readerElement.current?.querySelector<HTMLElement>(`[data-bdb-focus="${String(bdbFocus)}"]`)?.scrollIntoView({block:'start'}));return()=>window.cancelAnimationFrame(frame)},[documentKey,bdbFocus])
  const [selectedToken,setSelectedToken]=useState<DocumentReaderData['units'][number]['tokens'][number]|null>(null)
  const selectedTokenCorpus:CorpusId=String(selectedToken?.id).startsWith('sefaria-token:')?'targum':data.searchCorpus??data.corpusId
  const onSearch=(field:'surface'|'lemma'|'root',value:string)=>{
    const searchValue=field==='surface'?readerFormSearchValue(selectedTokenCorpus,value,selectedToken?.normalized):field==='lemma'?readerLemmaSearchValue(selectedTokenCorpus,value):value
    if(!searchValue.trim())return
    return selectedTokenCorpus===data.corpusId?onSearchForPane(field,searchValue,originPaneId):onSearchForPane(field,searchValue,originPaneId,selectedTokenCorpus)
  }
  const [selectedCatssToken,setSelectedCatssToken]=useState<NonNullable<DocumentReaderData['units'][number]['catssLxxTokens']>[number]|null>(null)
  const openCatssReference=(location:DocumentLocation)=>{if(onOpenInSplit)onOpenInSplit(location);else if(originPaneId==='secondary')window.dispatchEvent(new CustomEvent('reader-open-in-main',{detail:location}));else onNavigate(location)}
  // SP/DSS witness word in the BHS Reader (its own detail panel; the witness DBs have no Reader-level token ids).
  // Verse memo margin (A design): whole-passage notes shown left of the text while the [메모] toggle is on; token/range notes unchanged.
  const memoAvailable=data.corpusId!=='bdb'&&data.corpusId!=='lsj'
  const [showMemo,toggleMemo]=useReaderLayerPreference('memoMargin'),memoOn=memoAvailable&&showMemo
  // Delete in the note popup is two-step (first click arms it); a highlight on the same target is kept.
  const [noteDeleteArmed,setNoteDeleteArmed]=useState(false)
  const [memoEdit,setMemoEdit]=useState<{unitId:string;draft:string;target:AnnotationTarget;note:string;highlight:boolean;style?:HighlightStyle;context:ReturnType<typeof annotationContext>;documentKey:string}|null>(null),[memoLayout,setMemoLayout]=useState<{width:number;below:boolean;available:number}>({width:0,below:false,available:0}),memoPrefs=useMemoPrefs(),[memoDragWidth,setMemoDragWidth]=useState<number|null>(null)
  const [selectedWitness,setSelectedWitness]=useState<{edition:'Aleppo'|'SP'|'DSS';designation?:string;key:string;word:WitnessWord}|null>(null)
  const [selectedAlignmentGroupIds,setSelectedAlignmentGroupIds]=useState<number[]>([])
  useEffect(()=>{setSelectedToken(null);setSelectedWitness(null);setSelectedCatssToken(null);setSelectedAlignmentGroupIds([])},[documentKey])
  useEffect(()=>{
    if(!selectedToken&&!selectedCatssToken&&!selectedWitness)return
    const reader=readerElement.current,boundary=reader?.closest<HTMLElement>('.workspace-pane-scroll')??reader
    if(!boundary)return
    let down:{x:number;y:number}|null=null
    const protectedTarget=(target:Element)=>target.closest('button,a,input,select,textarea,[role="button"],.reader-word-detail,.reader-toolbar,.reader-sticky-controls,.reader-navigation,.annotation-menu,.annotation-editor,.source-token,.word-token,.catss-token,.witness-token')
    const pointerDown=(event:PointerEvent)=>{down=event.button===0&&!protectedTarget(event.target as Element)?{x:event.clientX,y:event.clientY}:null}
    const click=(event:globalThis.MouseEvent)=>{
      const target=event.target as Element
      if(event.button!==0||protectedTarget(target)||window.getSelection()?.toString())return
      if(down&&Math.hypot(event.clientX-down.x,event.clientY-down.y)>4)return
      setSelectedToken(null);setSelectedCatssToken(null);setSelectedWitness(null);setSelectedAlignmentGroupIds([])
    }
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!boundary.querySelector('.annotation-editor,.annotation-menu')){setSelectedToken(null);setSelectedCatssToken(null);setSelectedWitness(null);setSelectedAlignmentGroupIds([])}}
    boundary.addEventListener('pointerdown',pointerDown);boundary.addEventListener('click',click)
    boundary.addEventListener('keydown',escape)
    return()=>{boundary.removeEventListener('pointerdown',pointerDown);boundary.removeEventListener('click',click);boundary.removeEventListener('keydown',escape)}
  },[selectedToken,selectedCatssToken,selectedWitness])
  const [activeUnitId,setActiveUnitId]=useState(String(data.location.contextUnitId))
  // Shift+click extends the click highlight from the active unit to another unit of the same page (no drag selection).
  const [rangeEndId,setRangeEndId]=useState<string|null>(null)
  const [copyPicker,setCopyPicker]=useState<{unitIds:string[];editions:Array<{key:string;name:string}>;selected:Set<string>}|null>(null)
  const [annotations,setAnnotations]=useState<Record<string,UserAnnotation>>({})
  const [annotationMenu,setAnnotationMenu]=useState<{target:AnnotationTarget;unitId:string|null;x:number;y:number}|null>(null)
  const [lastHighlightStyle,setLastHighlightStyle]=useState<HighlightStyle>(()=>{try{const stored=localStorage.getItem('acl-last-highlight-style');return HIGHLIGHT_STYLES.find(item=>item===stored)??'yellow'}catch{return 'yellow'}})
  const annotationMenuElement=useRef<HTMLDivElement>(null)
  const [noteEditor,setNoteEditor]=useState<AnnotationTarget|null>(null),[noteDraft,setNoteDraft]=useState(''),[annotationError,setAnnotationError]=useState('')
  const [noteAnchor,setNoteAnchor]=useState({left:24,top:96,originX:0,originY:0,maxHeight:600}),noteEditorElement=useRef<HTMLDivElement>(null)
  const [noteClosing,setNoteClosing]=useState(false)
  const noteCloseTimer=useRef<number|undefined>(undefined)
  const automaticAkkadianTranslation=data.corpusId==='oracc'||data.corpusId==='cdli'
  // Translation credits shown once at the document footer instead of under every line.
  const documentLevelCredits=automaticAkkadianTranslation||data.corpusId==='egyptian'||data.corpusId==='classical_greek'
  const defaultExternalOccurrence=useMemo(()=>data.externalTranslations?.occurrences.find(item=>item.translations.some(translation=>translation.languageCode==='en'||translation.languageCode==='te.en'))??data.externalTranslations?.occurrences[0],[data.externalTranslations])
  const [externalOccurrenceId,setExternalOccurrenceId]=useState<number|undefined>()
  const [localExternalTranslationVisible, toggleLocalExternal] = useReaderLayerPreference(
    'oraccCdliEnglish', !automaticAkkadianTranslation && externalTranslationVisible === undefined
  )
  const [localCatssLxxVisible, toggleLocalCatss] = useReaderLayerPreference('bhsCatssLxx', catssLxxVisible === undefined)
  const [showDelitzsch, toggleLocalDelitzsch] = useReaderLayerPreference('ntDelitzsch')
  const [localTranslationVisibility,setLocalTranslationVisibility]=useState({bhs:{KRV:false,WEB:false},nt:{KRV:false,WEB:false}})
  // Previous/next chapter: keep the clicked navigation bar at the same screen position in the new chapter, so repeated
  // clicks land on the same button. Re-applied for a short while because rails and translations settle after paint.
  const navAnchor=useRef<{position:'top'|'bottom';top:number}|null>(null)
  useReaderPageNavigation(readerElement,documentKey,data.previous,data.next,location=>{navAnchor.current={position:'top',top:0};onNavigate(location)})
  const navigateFromBar=(position:'top'|'bottom')=>(location:DocumentLocation)=>{const bar=readerElement.current?.querySelector<HTMLElement>(`.reader-navigation-${position}`);navAnchor.current=bar?{position,top:bar.getBoundingClientRect().top}:null;onNavigate(location)}
  // Toolbar fit: keep the chapter navigation at the exact centre by first shrinking the side controls
  // (normal → compact → icons); only when even the icons do not fit does the toolbar scroll sideways.
  const toolbarElement=useRef<HTMLElement>(null),[toolbarFit,setToolbarFit]=useState<'normal'|'compact'|'icons'|'scroll'>('normal')
  useLayoutEffect(()=>{
    const bar=toolbarElement.current;if(!bar||typeof ResizeObserver==='undefined')return
    const fit=()=>{
      const nav=bar.querySelector<HTMLElement>(':scope>.reader-navigation'),leading=bar.querySelector<HTMLElement>(':scope>.reader-toolbar-leading'),actions=bar.querySelector<HTMLElement>(':scope>.reader-toolbar-actions');if(!nav||!leading||!actions)return
      const width=(element:HTMLElement)=>{const children=[...element.children].filter(child=>!child.classList.contains('reader-floating-title')) as HTMLElement[],gap=parseFloat(getComputedStyle(element).columnGap)||0;return children.reduce((sum,child)=>sum+child.getBoundingClientRect().width,0)+gap*Math.max(0,children.length-1)}
      for(const level of ['normal','compact','icons'] as const){bar.dataset.toolbarFit=level;const gap=parseFloat(getComputedStyle(bar).columnGap)||0,half=(bar.clientWidth-nav.getBoundingClientRect().width)/2-gap;if(width(leading)<=half&&width(actions)<=half){setToolbarFit(level);return}}
      bar.dataset.toolbarFit='scroll';setToolbarFit('scroll')}
    fit();const observer=new ResizeObserver(fit);observer.observe(bar);return()=>observer.disconnect()
  },[data,language,onForwardDocument===undefined])
  // [이전 문헌]/[다시 가기]: return to the exact scroll position the document was left at, before paint (no jump).
  useLayoutEffect(()=>{if(restoreScrollTop===undefined)return;const pane=readerElement.current?.closest<HTMLElement>('.workspace-pane-scroll');if(pane)pane.scrollTop=restoreScrollTop},[data])
  useLayoutEffect(()=>{
    const anchor=navAnchor.current;if(!anchor)return
    const align=()=>{const root=readerElement.current,pane=root?.closest<HTMLElement>('.workspace-pane-scroll');if(!root||!pane)return
      // Previous/next chapter (top or bottom bar): the new chapter opens at the very top with the Library bar showing,
      // which is where it opens from the catalog too, so the toolbar always lands at the same height.
      const bar=root.closest('.library-browser')?.querySelector<HTMLElement>(':scope>.library-navigation-bar')
      pane.scrollTop+=(bar??root).getBoundingClientRect().top-pane.getBoundingClientRect().top}
    align();const frame=requestAnimationFrame(align),timers=[120,300,600].map(delay=>window.setTimeout(align,delay)),done=window.setTimeout(()=>{cancel();navAnchor.current=null},650)
    // The reader's own scroll input ends the re-alignment; otherwise the delayed aligns yank the view back (shake).
    const inputs=['wheel','touchstart','keydown','pointerdown'] as const,pane=readerElement.current?.closest<HTMLElement>('.workspace-pane-scroll')
    const cancel=()=>{cancelAnimationFrame(frame);timers.forEach(window.clearTimeout);window.clearTimeout(done);inputs.forEach(type=>pane?.removeEventListener(type,userScroll))}
    const userScroll=()=>{cancel();navAnchor.current=null}
    inputs.forEach(type=>pane?.addEventListener(type,userScroll,{passive:true}))
    // A second data update (chapter payload after the first render) keeps the anchor and re-aligns.
    return cancel
  },[data])
  useEffect(()=>{if(restoreScrollTop!==undefined)return;const timer=window.setTimeout(()=>{if(navAnchor.current)return;const root=readerElement.current;if(!root)return;if(data.location.readerOffset!==undefined){root.scrollIntoView({block:'start'});return}Array.from(root.querySelectorAll<HTMLElement>('.reader-unit')).find(unit=>unit.id===`reader-unit-${data.location.contextUnitId}`)?.scrollIntoView({block:'center'})},50);return()=>window.clearTimeout(timer)},[data])
  useEffect(()=>{const token=data.location.selectToken?readerLookup(data.units).token(String(data.location.tokenId))?.token??null:null;setSelectedToken(token);setSelectedCatssToken(null);setSelectedWitness(null);setSelectedAlignmentGroupIds(token?[...new Set([...(token.lxxCorrespondence??[]).map(link=>link.alignmentGroupId),...(token.alignmentRelations??[]).map(relation=>relation.alignmentGroupId)].filter((id):id is number=>id!==undefined))]:[]);setActiveUnitId(String(data.location.contextUnitId));setRangeEndId(null);setCopyPicker(null);setAnnotationMenu(null);setNoteEditor(null)},[data.corpusId,data.location.documentId,data.location.documentOccurrenceId,data.location.contextUnitId,data.location.tokenId,data.location.selectToken])
  useEffect(() => {
    if (typeof window.ancientSources?.listAnnotations !== 'function') return
    let generation = 0
    const reload = async (event?: Event) => {
      const changedCorpus = (event as CustomEvent<CorpusId> | undefined)?.detail
      if (changedCorpus && changedCorpus !== data.corpusId) return
      const request = ++generation
      try {
        const items = await window.ancientSources.listAnnotations(data.corpusId)
        if (request === generation) setAnnotations(Object.fromEntries(items.map(item => [annotationId(item), item])))
      } catch (error) {
        if (request === generation) setAnnotationError(String(error))
      }
    }
    void reload()
    window.addEventListener('ancient-sources:annotations-changed', reload)
    return () => {
      generation++
      window.removeEventListener('ancient-sources:annotations-changed', reload)
    }
  }, [data.corpusId, documentKey])
  useEffect(()=>{if(!annotationMenu)return;const dismiss=(event:globalThis.MouseEvent)=>{if(event.button===0&&!annotationMenuElement.current?.contains(event.target as Node)){setAnnotationMenu(null);window.getSelection()?.removeAllRanges()}};document.addEventListener('mousedown',dismiss,true);return()=>document.removeEventListener('mousedown',dismiss,true)},[annotationMenu])
  const unitsById = useMemo(() => new Map(data.units.map(unit => [String(unit.id), unit])), [data.units])
  const currentRanges = useMemo(() => {
    const documentId = data.location.documentId == null ? null : String(data.location.documentId)
    const occurrenceId = data.location.documentOccurrenceId == null ? null : String(data.location.documentOccurrenceId)
    return Object.values(annotations).filter(({range, targetType}) =>
      targetType === 'range' && range && range.documentId === documentId &&
      range.documentOccurrenceId === occurrenceId &&
      unitsById.has(range.start.unitId) && unitsById.has(range.end.unitId))
  }, [annotations, unitsById, data.location.documentId, data.location.documentOccurrenceId])
  const rangeNotes = useMemo(() => currentRanges.filter(item => item.note), [currentRanges])
  useEffect(() => {
    const registry = (CSS as unknown as {highlights?: Map<string, unknown>}).highlights
    const root = readerElement.current?.querySelector('.reader-text')
    if (!registry || !root) return
    const highlights = currentRanges.filter(item => item.highlight && item.highlightStyle)
    if (!highlights.length) return
    const paint = () => {
      const own = new Map<HighlightStyle, Range[]>()
      const index = annotationRangeIndex(root)
      for (const item of highlights) {
        if (!item.range || !item.highlightStyle) continue
        const ranges = annotationDomRanges(root, item.range, index)
        if (!ranges.length) continue
        const group = own.get(item.highlightStyle)
        if (group) group.push(...ranges)
        else own.set(item.highlightStyle, ranges)
      }
      const readers=paneHighlightRanges.get(originPaneId)??new Map<string,Map<HighlightStyle,Range[]>>()
      readers.set(highlightOwner,own);paneHighlightRanges.set(originPaneId,readers);commitPaneHighlights(originPaneId)
    }
    paint()
    // Witness lines (Aleppo, SP, DSS, Targum …) and late-loading layers change the text without changing these deps:
    // repaint whenever the Reader text changes, so a highlight saved on such a line shows again when it is displayed.
    let frame:number|null=null
    const observer=new MutationObserver(()=>{if(frame===null)frame=requestAnimationFrame(()=>{frame=null;paint()})})
    observer.observe(root,{childList:true,subtree:true,characterData:true})
    return()=>{observer.disconnect();if(frame!==null)cancelAnimationFrame(frame);paneHighlightRanges.get(originPaneId)?.delete(highlightOwner);commitPaneHighlights(originPaneId)}
  },[currentRanges,originPaneId,highlightOwner,libraryFontScale,translationVisibility,localTranslationVisibility])
  // The popup grows with the note (the textarea sizes to its text); if it would run past the pane's bottom it moves up, and only a note
  // taller than the pane scrolls inside the textarea (max-height).
  useLayoutEffect(()=>{
    const element=noteEditorElement.current,pane=readerElement.current?.closest('.workspace-pane')?.getBoundingClientRect()
    if(!element||!pane||noteClosing)return
    // offsetHeight ignores the opening scale animation (getBoundingClientRect would measure the popup mid-animation, too small)
    const height=element.offsetHeight,overflow=noteAnchor.top+height-(pane.height-8)
    if(overflow>0)setNoteAnchor(current=>({...current,top:Math.max(8,current.top-overflow)}))
  },[noteEditor,noteDraft,noteAnchor.top,noteClosing])
  const annotationFor=(target:AnnotationTarget)=>annotations[annotationId(target)]
  const rememberStyle=(style:HighlightStyle)=>{setLastHighlightStyle(style);try{localStorage.setItem('acl-last-highlight-style',style)}catch{/** Storage can be disabled. */}}
  const showSelectionMenu=(event:MouseEvent)=>{const root=readerElement.current?.querySelector('.reader-text');if(!root)return false;const range=selectedAnnotationRange(root,window.getSelection());if(!range)return false;const target=rangeTarget(data,range),pane=readerElement.current?.closest('.workspace-pane')?.getBoundingClientRect(),left=pane?.left??0,top=pane?.top??0,right=pane?.right??window.innerWidth,bottom=pane?.bottom??window.innerHeight;event.preventDefault();event.stopPropagation();setAnnotationMenu({target,unitId:range.start.unitId,x:Math.max(8,Math.min(event.clientX-left+8,right-left-210)),y:Math.max(8,Math.min(event.clientY-top+8,bottom-top-245))});return true}
  const showAnnotationMenu=(event:MouseEvent,target:AnnotationTarget)=>{event.preventDefault();event.stopPropagation();const element=event.target as Element,token=element.closest('.source-token,.catss-token,.witness-token,.reader-token-strip .word-token'),rect=token?.getBoundingClientRect(),unitId=target.range?.start.unitId??element.closest('.reader-unit')?.id.slice('reader-unit-'.length)??null,pane=readerElement.current?.closest('.workspace-pane')?.getBoundingClientRect(),left=pane?.left??0,right=pane?.right??window.innerWidth,top=pane?.top??0,bottom=pane?.bottom??window.innerHeight,menuWidth=190,menuHeight=215;let x=rect?rect.right+8:event.clientX+8;if(x+menuWidth>right-8)x=rect?rect.left-menuWidth-8:event.clientX-menuWidth-8;setAnnotationMenu({target,unitId,x:Math.max(left+8,x)-left,y:Math.max(top+8,Math.min(rect?.top??event.clientY,bottom-menuHeight-8))-top})}
  // Document bookmark/note: right-click anywhere on the top area (toolbar row, title block, toggle bar); text fields keep their own menu.
  const [linkSource,setLinkSource]=useState<ParallelEndpoint|null>(null)
  const documentMenu=(event:MouseEvent)=>{if((event.target as Element).closest('input,textarea,select'))return;showAnnotationMenu(event,documentTarget(data))}
  // [구절 복사] / [절 전체 복사] / [구절 선택 복사]: the visible lines of one unit, or of the Shift+click range grouped by edition.
  const bibleCopy=['bhs','aleppo','lxx','nt','sp','targum','syriac'].includes(data.corpusId)
  const unitCopyParts=(unitId:string)=>{
    const unit=unitsById.get(unitId),section=readerElement.current?.querySelector<HTMLElement>(`#reader-unit-${CSS.escape(unitId)}`),content=section?.querySelector<HTMLElement>('.reader-line-content')
    if(!unit||!content)return null
    // Bible: the edition text (primaryText). Mishnah: running text without the grid labels (1א), as in the Parallels popup.
    const primary=bibleCopy?unit.primaryText||'':data.corpusId==='mishnah'?mishnahPopupText(unit.primaryText||''):''
    return {unit,parts:copyableReaderVerseParts(content,primary)}
  }
  // the column/side (KTU 1.3 IV) keeps line numbers unambiguous; skipped when the line label already carries it (Oracc "o i 1'")
  const unitPlace=(unit:DocumentReaderData['units'][number])=>(data.corpusId==='dss'||data.corpusId==='dss_extrabiblical')&&unit.groupLabel?`${unit.groupLabel}:${unit.label}`:unit.groupLabel&&!unit.label.startsWith(unit.groupLabel)?`${unit.groupLabel} ${unit.label}`:unit.label
  const unitCitation=(unit:DocumentReaderData['units'][number])=>bibleCopy?verseCitation(unit.id,data.title,unit.label,language,data.location):`${data.title} ${unitPlace(unit)}`.trim()
  const editionName=(key:string,label?:string)=>{
    const ko=language==='ko'
    if(key==='source'){
      if(['oracc','cdli','ugaritic','egyptian','hittite'].includes(data.corpusId))return ko?'음역':'Transliteration'
      return copySourceLanguage(data)
    }
    if(key==='Delitzsch')return 'Hebrew'
    if(key==='KRV')return ko?'한국어 (KRV)':'Korean (KRV)'
    if(key==='WEB')return 'English (WEB)'
    if(key==='CATSS-LXX')return 'LXX'
    if(key==='Aleppo')return ko?'알레포':'Aleppo'
    if(key.startsWith('Tg:'))return 'Targum'
    if(key==='translation:ko')return ko?'한국어':'Korean'
    if(key==='translation:en'||key==='translation:te.en')return 'English'
    if(key.startsWith('translation:'))return key.slice('translation:'.length)
    if(key==='translation')return ko?'번역':'Translation'
    if((key==='secondary'&&data.corpusId==='ugaritic')||(key==='script'&&['hittite','oracc','cdli','ugaritic'].includes(data.corpusId)))return ko?'쐐기문자':'Cuneiform'
    if(key==='script'&&data.corpusId==='egyptian')return ko?'상형문자':'Hieroglyphs'
    if(key==='secondary'&&['oracc','cdli','egyptian','hittite'].includes(data.corpusId))return ko?'전사':'Transcription'
    if(key==='secondary')return ko?'보조 표기':'Secondary line'
    if(key==='script')return ko?'문자':'Script'
    return label??key
  }
  const rangeUnitIds=useMemo(()=>{
    if(!rangeEndId)return [activeUnitId]
    const ids=data.units.map(unit=>String(unit.id)),a=ids.indexOf(activeUnitId),b=ids.indexOf(rangeEndId)
    return a<0||b<0?[activeUnitId]:ids.slice(Math.min(a,b),Math.max(a,b)+1)
  },[data.units,activeUnitId,rangeEndId])
  const rangeSet=useMemo(()=>new Set(rangeUnitIds),[rangeUnitIds])
  const menuUnitIds=(unitId:string)=>rangeUnitIds.length>1&&rangeSet.has(unitId)?rangeUnitIds:[unitId]
  const COPY_EDITIONS_KEY='eduba.copyEditions'
  // [절 번호 포함]: Multi-unit copies start each verse with its superscript number (remembered per viewer).
  const COPY_VERSE_NUMBERS_KEY='eduba.copyVerseNumbers'
  const [copyVerseNumbers,setCopyVerseNumbersState]=useState(()=>{try{return window.localStorage.getItem(COPY_VERSE_NUMBERS_KEY)!=='off'}catch{return true}})
  const setCopyVerseNumbers=(value:boolean)=>{setCopyVerseNumbersState(value);try{window.localStorage.setItem(COPY_VERSE_NUMBERS_KEY,value?'on':'off')}catch{/* per-viewer convenience only */}}
  const [copyLineBreaks,setCopyLineBreaks]=useState(()=>readPreference('eduba.copyLineBreaks')==='on')
  const [copyGrouping,setCopyGrouping]=useState<'edition'|'verse'>(()=>readPreference('eduba.copyGrouping')==='verse'?'verse':'edition')
  useEffect(()=>{writePreference('eduba.copyLineBreaks',copyLineBreaks?'on':'off');writePreference('eduba.copyGrouping',copyGrouping)},[copyLineBreaks,copyGrouping])
  // Fixed descendants are relative to the transformed workspace pane, not the window.
  useLayoutEffect(()=>{
    const menu=annotationMenuElement.current,pane=readerElement.current?.closest('.workspace-pane')
    if(!menu||!annotationMenu)return
    const fit=()=>{
      const bounds=pane?.getBoundingClientRect(),left=bounds?.left??0,top=bounds?.top??0
      const right=Math.min(bounds?.right??innerWidth,innerWidth),bottom=Math.min(bounds?.bottom??innerHeight,innerHeight)
      menu.style.maxHeight=`${Math.max(40,bottom-Math.max(top,0)-16)}px`
      const rect=menu.getBoundingClientRect()
      if(!rect.width||!rect.height)return
      const x=annotationMenu.x+Math.max(Math.max(left,0)+8,Math.min(rect.left,right-rect.width-8))-rect.left
      const y=annotationMenu.y+Math.max(Math.max(top,0)+8,Math.min(rect.top,bottom-rect.height-8))-rect.top
      if(Math.abs(x-annotationMenu.x)>.5||Math.abs(y-annotationMenu.y)>.5)setAnnotationMenu(current=>current&&({...current,x,y}))
    }
    fit();const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(fit);observer?.observe(menu)
    window.addEventListener('resize',fit);return()=>{observer?.disconnect();window.removeEventListener('resize',fit)}
  },[annotationMenu,copyPicker])
  // Translation layers can arrive after opening the picker. Refresh available editions
  // while preserving explicit choices, including a temporarily hidden edition.
  useEffect(()=>{
    if(!copyPicker)return
    const root=readerElement.current?.querySelector('.reader-text');if(!root)return
    const refresh=()=>setCopyPicker(current=>{
      if(!current)return current
      const editions:Array<{key:string;name:string}>=[],seen=new Set<string>()
      for(const id of current.unitIds)for(const part of unitCopyParts(id)?.parts??[])if(!seen.has(part.key)){seen.add(part.key);editions.push({key:part.key,name:part.key==='DSS'?'DSS':editionName(part.key,part.label)})}
      if(JSON.stringify(editions)===JSON.stringify(current.editions))return current
      const selected=new Set(current.selected)
      for(const item of editions)if(!current.editions.some(old=>old.key===item.key))selected.add(item.key)
      return {...current,editions,selected}
    })
    refresh();const observer=new MutationObserver(refresh);observer.observe(root,{childList:true,subtree:true,characterData:true});return()=>observer.disconnect()
  },[Boolean(copyPicker),language,data])
  const openCopyPicker=(unitIds:string[])=>{
    const editions:Array<{key:string;name:string}>=[],seen=new Set<string>()
    for(const id of unitIds)for(const part of unitCopyParts(id)?.parts??[])if(!seen.has(part.key)){seen.add(part.key);editions.push({key:part.key,name:part.key==='DSS'?'DSS':editionName(part.key,part.label)})}
    const remembered=readStringList(COPY_EDITIONS_KEY)
    const selected=new Set(editions.map(item=>item.key).filter(key=>!remembered||remembered.includes(key)))
    setCopyPicker({unitIds,editions,selected:selected.size?selected:new Set(editions.map(item=>item.key))})
  }
  const copySelectedEditions=()=>{
    if(!copyPicker)return
    try{window.localStorage.setItem(COPY_EDITIONS_KEY,JSON.stringify([...copyPicker.selected]))}catch{/* per-viewer convenience only */}
    void copyVerses(copyPicker.unitIds,copyPicker.selected)
  }
  const copyVerses=async(unitIds:string[],include?:ReadonlySet<string>)=>{
    const collected=unitIds.map(unitCopyParts).filter((item):item is NonNullable<typeof item>=>Boolean(item))
    if(!collected.length)return
    let text:string,html:string|undefined
    if(collected.length===1){
      const [{unit,parts}]=collected
      text=copiedVerseText(filteredVerseLines(parts,include),unitCitation(unit))
    }else{
      const first=collected[0].unit,last=collected.at(-1)!.unit,start=unitCitation(first),end=unitCitation(last)
      // "창 1:1-5" within one chapter, "창 1:30-2:3" across chapters; other corpora "CD 1:1-1:5"
      const tail=bibleCopy?(()=>{const a=start.match(/(\d+):([^:\s]+)$/),b=end.match(/(\d+):([^:\s]+)$/);return a&&b?(a[1]===b[1]?b[2]:`${b[1]}:${b[2]}`):end})():unitPlace(last)
      const layout=include===undefined
        ? {lineBreaks:false,grouping:'edition' as const}
        : {lineBreaks:copyLineBreaks,grouping:copyGrouping}
      if(include!==undefined&&copyVerseNumbers){
        // Bible: every verse starts with its superscript number (chapter:verse where a new chapter begins); rich text uses <sup>.
        const numbers=bibleCopy?collected.map(({unit})=>{const match=unitCitation(unit).match(/(\d+):([^:\s]+)$/);return match?{chapter:match[1],verse:match[2]}:undefined}):[]
        const labels=bibleCopy&&numbers.every((item):item is RangeVerseNumber=>Boolean(item))?verseMarkerLabels(numbers as RangeVerseNumber[]):collected.map(({unit})=>unitPlace(unit))
        text=`"${rangeCopyBlocks(collected,include,index=>plainVerseMarker(labels[index]),layout)}" (${start}-${tail})`
        html=rangeCopyHtml(collected,include,labels,`(${start}-${tail})`,layout)
      }else text=`"${rangeCopyBlocks(collected,include,undefined,layout)}" (${start}-${tail})`
    }
    try{
      if(html&&typeof ClipboardItem!=='undefined'&&navigator.clipboard.write)await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([text],{type:'text/plain'}),'text/html':new Blob([html],{type:'text/html'})})])
      else await navigator.clipboard.writeText(text)
      setAnnotationMenu(null);setCopyPicker(null)
    }catch(error){setAnnotationError(String(error))}
  }
  const updateAnnotation=async(target:AnnotationTarget,highlight:boolean,note:string,style?:HighlightStyle)=>{try{const saved=await window.ancientSources.saveAnnotation(target,highlight,note,style??annotationFor(target)?.highlightStyle??lastHighlightStyle,annotationContext(data,target,language));setAnnotations(current=>{const next={...current};if(saved)next[annotationId(target)]=saved;else delete next[annotationId(target)];return next});window.dispatchEvent(new CustomEvent('ancient-sources:annotations-changed', {detail: target.corpusId}));setAnnotationError('')}catch(error){setAnnotationError(String(error))}}
  // Memo margin geometry: the whitespace between the pane edge and the text (like the right-hand relation rail). Below a usable width the
  // notes move under their verse instead.
  useLayoutEffect(()=>{
    if(!memoOn)return
    const root=readerElement.current,pane=root?.closest('.workspace-pane-scroll')??root?.parentElement
    if(!root||!pane)return
    // auto: left when the whitespace is wide enough, else under the verse; left/below: forced. Width = the user's dragged width (default 380), never more than the whitespace.
    const measure=()=>{const unit=root.querySelector('.reader-text .reader-unit')??root.querySelector('.reader-text');if(!unit)return;const available=Math.max(0,Math.round(unit.getBoundingClientRect().left-pane.getBoundingClientRect().left-32)),below=memoPrefs.placement==='below'||memoPrefs.placement==='auto'&&available<MEMO_MIN_WIDTH,width=Math.min(memoPrefs.width??MEMO_DEFAULT_WIDTH,available);setMemoLayout(current=>current.width===width&&current.below===below&&current.available===available?current:{width,below,available})}
    measure();const observer=typeof ResizeObserver==='undefined'?undefined:new ResizeObserver(measure);observer?.observe(pane);observer?.observe(root);window.addEventListener('resize',measure)
    return()=>{observer?.disconnect();window.removeEventListener('resize',measure)}
  },[memoOn,data,memoPrefs])
  // Older annotations have no readable context yet: fill it once from the open reader (content and timestamps untouched).
  useEffect(()=>{
    if(typeof window.ancientSources?.setAnnotationContext!=='function')return
    for(const item of Object.values(annotations)){if(item.context)continue;const context=annotationContext(data,item,language);if(context)void window.ancientSources.setAnnotationContext(item,context).catch(()=>undefined)}
  },[annotations,data,language])
  // A resize ends with mouseup over the memo, which the browser turns into a click on it (= start editing): swallow that one click.
  const swallowNextClick=()=>{const stop=(event:globalThis.MouseEvent)=>{event.stopPropagation();event.preventDefault()};window.addEventListener('click',stop,{capture:true,once:true});window.setTimeout(()=>window.removeEventListener('click',stop,{capture:true}),300)}
  // Drag the memo's left edge to widen (or narrow) every memo of the Reader; the width is saved in Settings on release.
  const startMemoResize=(event:MouseEvent)=>{
    event.preventDefault();event.stopPropagation()
    const startX=event.clientX,startWidth=memoLayout.width,max=memoLayout.available
    const clamp=(x:number)=>Math.round(Math.max(MEMO_MIN_WIDTH,Math.min(max,startWidth+(startX-x))))
    const move=(next:globalThis.MouseEvent)=>setMemoDragWidth(clamp(next.clientX))
    const up=(next:globalThis.MouseEvent)=>{window.removeEventListener('mousemove',move);window.removeEventListener('mouseup',up);document.body.classList.remove('memo-resizing');swallowNextClick();const width=clamp(next.clientX);setMemoDragWidth(null);setMemoLayout(current=>({...current,width}));window.dispatchEvent(new CustomEvent('memo-width-change',{detail:width}))}
    document.body.classList.add('memo-resizing');window.addEventListener('mousemove',move);window.addEventListener('mouseup',up)
  }
  const startMemo=(unitId:string)=>{const target=passageTarget(data,unitId),saved=annotationFor(target);setAnnotationMenu(null);setMemoEdit({unitId,target,documentKey,draft:saved?.note??'',note:saved?.note??'',highlight:saved?.highlight??false,style:saved?.highlightStyle??lastHighlightStyle,context:annotationContext(data,target,language)})}
  const finishMemo=(save:boolean)=>{const edit=memoEdit;if(edit?.documentKey!==documentKey)return;pendingMemo.current=null;setMemoEdit(null);if(!save||!edit||edit.note===edit.draft.trim())return;void saveMemoSafely(edit)}
  // The edit session owns its target and context; a new Reader render must never retarget an old draft.
  const pendingMemo=useRef<NonNullable<typeof memoEdit>|null>(null)
  pendingMemo.current=memoEdit
  useEffect(()=>()=>{const pending=pendingMemo.current;pendingMemo.current=null;if(pending&&pending.draft.trim()!==pending.note&&typeof window.ancientSources?.saveAnnotation==='function')void saveMemoSafely(pending);setMemoEdit(null)},[documentKey])
  const openNoteEditor=(target:AnnotationTarget,anchor?:HTMLElement)=>{
    if(memoOn&&target.targetType==='passage'){const unitId=passageUnitId(target.targetKey);if(typeof unitId==='string'){startMemo(unitId);return}}
    window.clearTimeout(noteCloseTimer.current)
    // The pane is the containing block of this fixed popup (like the annotation menu), so place it in pane coordinates; viewport
    // coordinates pushed it off-screen in the Split (secondary) pane.
    const pane=readerElement.current?.closest('.workspace-pane')?.getBoundingClientRect(),paneLeft=pane?.left??0,paneTop=pane?.top??0,paneWidth=pane?.width??window.innerWidth,paneHeight=pane?.height??window.innerHeight
    const rect=anchor?.getBoundingClientRect(),width=Math.min(480,paneWidth*.9)
    const left=Math.max(8,Math.min((rect?(rect.left-paneLeft):paneWidth/2)-24,paneWidth-width-8))
    const top=Math.max(8,Math.min((rect?(rect.bottom-paneTop):paneHeight*.3)+8,paneHeight-300))
    setNoteAnchor({left,top,maxHeight:Math.max(200,paneHeight-16),originX:Math.max(0,(rect?rect.left-paneLeft:left)+((rect?.width??0)/2)-left),originY:Math.max(0,(rect?rect.top-paneTop:top)+((rect?.height??0)/2)-top)})
    setNoteDraft(annotationFor(target)?.note??'');setNoteDeleteArmed(false);setNoteClosing(false);setNoteEditor(target);setAnnotationMenu(null)
  }
  const savePersonalNote = (target: AnnotationTarget, draft: string) => {
    const existing = annotationFor(target)
    void saveMemoSafely({
      target, draft, highlight: Boolean(existing?.highlight),
      style: existing?.highlightStyle ?? lastHighlightStyle,
      context: annotationContext(data, target, language)
    })
    closeNoteEditor()
  }
  const closeNoteEditor=()=>{if(noteClosing)return;setNoteClosing(true);noteCloseTimer.current=window.setTimeout(()=>{setNoteEditor(null);setNoteClosing(false)},80)}
  useEffect(()=>()=>window.clearTimeout(noteCloseTimer.current),[])
  useEffect(()=>{if(!noteEditor)return;const dismiss=(event:PointerEvent)=>{if(event.button!==0||window.getSelection()?.toString())return;const target=event.target as Element;if(!target.closest('.annotation-editor,.annotation-note-trigger,.annotation-note-indicator'))closeNoteEditor()};document.addEventListener('pointerdown',dismiss);return()=>document.removeEventListener('pointerdown',dismiss)},[noteEditor])
  useEffect(()=>setExternalOccurrenceId(automaticAkkadianTranslation?defaultExternalOccurrence?.occurrenceId:data.externalTranslations?.occurrences.length===1?data.externalTranslations.occurrences[0].occurrenceId:undefined),[automaticAkkadianTranslation,data.externalTranslations?.documentId,defaultExternalOccurrence?.occurrenceId])
  const [showBhsOriginal,toggleBhsOriginal]=useReaderLayerPreference('bhsOriginal'),[showNtOriginal,toggleNtOriginal]=useReaderLayerPreference('ntOriginal')
  const showOriginal=data.corpusId==='bhs'?showBhsOriginal:data.corpusId==='nt'?showNtOriginal:true
  const translationCorpus=data.corpusId==='bhs'||data.corpusId==='nt'?data.corpusId:null
  const effectiveVisibility=translationVisibility??localTranslationVisibility
  const showExternalTranslation=automaticAkkadianTranslation||(externalTranslationVisible??localExternalTranslationVisible)
  const [openedWithLxx,setOpenedWithLxx] = useState<DocumentReaderData>()
  const showCatssLxx = openedWithLxx === data || (catssLxxVisible ?? localCatssLxxVisible)
  useEffect(()=>{
    if (data.corpusId !== 'bhs' || !data.location.correspondingGreek) return
    const target = data.location.correspondingGreek.tokenId
    const match = data.units.flatMap(unit=>unit.catssLxxTokens ?? []).find(token=>token.canonicalWordId === Number(target))
    if (!match) return
    setOpenedWithLxx(data)
    setSelectedCatssToken(match)
    setSelectedAlignmentGroupIds([match.alignmentGroupId])
  },[data])
  useEffect(()=>{
    if(data.corpusId==='bhs'&&!showCatssLxx&&!data.location.correspondingGreek)setSelectedCatssToken(null)
  },[data.corpusId,showCatssLxx])
  const selectedExternalOccurrence=data.externalTranslations?.occurrences.find(item=>item.occurrenceId===externalOccurrenceId)??(automaticAkkadianTranslation?defaultExternalOccurrence:undefined)
  const effectiveExternalOccurrenceId=selectedExternalOccurrence?.occurrenceId
  const translationsByUnit = useMemo(() => {
    const translations = selectedExternalOccurrence?.translations ?? []
    const groups = new Map<string, typeof translations>()
    for (const translation of translations) {
      const key = String(translation.targetUnitId)
      const group = groups.get(key)
      if (group) group.push(translation)
      else groups.set(key, [translation])
    }
    return groups
  }, [selectedExternalOccurrence])
  const toggleExternalTranslation = () => {
    if (onExternalTranslationVisibleChange) onExternalTranslationVisibleChange(!showExternalTranslation)
    else toggleLocalExternal()
  }
  const visible=translationCorpus?effectiveVisibility[translationCorpus]:{KRV:false,WEB:false},catssAvailable=data.corpusId==='bhs'&&data.units.some(unit=>unit.catssLxxAvailable||unit.catssLxxText)
  // Keep the line being read at the same screen position when translation layers are added/removed (browser scroll anchoring is off for panes).
  const readingAnchor=useRef<{element:HTMLElement;top:number}|null>(null)
  const anchorFrame=useRef<number|null>(null)
  const captureReadingAnchor=()=>{
    if(anchorFrame.current!==null)cancelAnimationFrame(anchorFrame.current)
    const root=readerElement.current,pane=root?.closest<HTMLElement>('.workspace-pane-scroll')
    if(!root||!pane)return
    const boundary=Math.max(pane.getBoundingClientRect().top,root.querySelector('.reader-sticky-controls')?.getBoundingClientRect().bottom??0)
    const lines=[...root.querySelectorAll<HTMLElement>('.reader-unit')]
    const element=lines.find(line=>line.getBoundingClientRect().bottom>boundary+2)
    readingAnchor.current=element?{element,top:element.getBoundingClientRect().top}:null
  }
  useLayoutEffect(()=>{
    const anchor=readingAnchor.current
    const pane=readerElement.current?.closest<HTMLElement>('.workspace-pane-scroll')
    if(!anchor||!pane||!anchor.element.isConnected)return
    pane.scrollTop+=anchor.element.getBoundingClientRect().top-anchor.top
    if(anchorFrame.current!==null)cancelAnimationFrame(anchorFrame.current)
    anchorFrame.current=requestAnimationFrame(()=>{if(anchor.element.isConnected)pane.scrollTop+=anchor.element.getBoundingClientRect().top-anchor.top;readingAnchor.current=null;anchorFrame.current=null})
  })
  useEffect(()=>()=>{if(anchorFrame.current!==null)cancelAnimationFrame(anchorFrame.current)},[])
  // The reading width is shared by every Reader (Split view): each one keeps its own reading line in place,
  // not only the Reader whose slider is being dragged.
  useEffect(()=>{const capture=()=>captureReadingAnchor();window.addEventListener(READING_WIDTH_WILL_CHANGE,capture);return()=>window.removeEventListener(READING_WIDTH_WILL_CHANGE,capture)})
  const toggle=(code:'KRV'|'WEB')=>{if(!translationCorpus)return;captureReadingAnchor();const next={...effectiveVisibility[translationCorpus],[code]:!effectiveVisibility[translationCorpus][code]};if(onTranslationVisibilityChange)onTranslationVisibilityChange(translationCorpus,next);else setLocalTranslationVisibility(current=>({...current,[translationCorpus]:next}))}
  const [showAleppo,toggleAleppoLayer]=useReaderLayerPreference('bhsAleppo'),[showSp,toggleSpLayer]=useReaderLayerPreference('bhsSp'),[showDss,toggleDssLayer]=useReaderLayerPreference('bhsDss'),[savedShowTg,toggleTgLayer]=useReaderLayerPreference('bhsTg')
  const showTg=BHS_TARGUM_LAYER_ENABLED&&savedShowTg
  const [showMishnahEnglish,toggleMishnahEnglish]=useReaderLayerPreference('mishnahEnglish'),[showMishnahKorean,toggleMishnahKorean]=useReaderLayerPreference('mishnahKorean')
  const [showKoreanInEnglishUi]=useReaderLayerPreference('showKoreanInEnglishUi')
  const mishnahKoreanAllowed=language==='ko'||showKoreanInEnglishUi
  const [showUgariticKorean,toggleUgariticKorean]=useReaderLayerPreference('ugariticKorean',data.corpusId==='ugaritic'),[showUgariticEnglish,toggleUgariticEnglish]=useReaderLayerPreference('ugariticEnglish',data.corpusId==='ugaritic')
  const extraBiblicalReader=data.corpusId==='extra_biblical'||(data.corpusId==='dss_extrabiblical'&&!isDssSectarianDuplicate(String(data.title)))
  const [showExtraKorean,toggleExtraKorean]=useReaderLayerPreference('extraBiblicalKorean',extraBiblicalReader),[showExtraEnglish,toggleExtraEnglish]=useReaderLayerPreference('extraBiblicalEnglish',extraBiblicalReader)
  const [showDssEnglish,toggleDssEnglish]=useReaderLayerPreference('dssEnglish',!extraBiblicalReader&&['dss','dss_extrabiblical'].includes(data.corpusId)),dssEnglishAvailable=!extraBiblicalReader&&['dss','dss_extrabiblical'].includes(data.corpusId)&&data.units.some(unit=>unit.sourceTranslations?.some(item=>item.languageCode==='en'))
  const [showDssKorean,toggleDssKorean]=useReaderLayerPreference('dssKorean'),dssKoreanAvailable=!extraBiblicalReader&&['dss','dss_extrabiblical'].includes(data.corpusId)&&mishnahKoreanAllowed&&data.units.some(unit=>unit.sourceTranslations?.some(item=>item.languageCode==='ko'))
  const egyptianReader=data.corpusId==='egyptian'
  const [showEgyptianGerman,toggleEgyptianGerman]=useReaderLayerPreference('egyptianGerman',egyptianReader)
  const [showEgyptianEnglish,toggleEgyptianEnglish]=useReaderLayerPreference('egyptianEnglish',egyptianReader)
  const [showEgyptianKorean,toggleEgyptianKorean]=useReaderLayerPreference('egyptianKorean',egyptianReader)
  const egyptianTranslationLanguages=useMemo(()=>{
    const languages=new Set<string>()
    if(egyptianReader)for(const unit of data.units){
      if(unit.translation?.trim()&&unit.translationLanguageCode)languages.add(unit.translationLanguageCode)
      for(const item of unit.sourceTranslations??[])if(item.text.trim())languages.add(item.languageCode==='te.en'?'en':item.languageCode)
    }
    return languages
  },[egyptianReader,data.units])
  const egyptianTranslationVisible=(code?:string)=>code==='de'?showEgyptianGerman:code==='en'||code==='te.en'?showEgyptianEnglish:code==='ko'?mishnahKoreanAllowed&&showEgyptianKorean:true
  const nativeTranslatedReader=['oracc','cdli','hittite','classical_greek'].includes(data.corpusId)&&data.units.some(unit=>unit.sourceTranslations?.some(item=>!item.languageLabel&&['ko','en'].includes(item.languageCode)))
  // Saved parallel-passage translations follow the UI language in the Reader;
  // Other documents retain their existing translation preferences.
  const parallelUiLanguageDisplay=nativeTranslatedReader&&data.metadata.parallelPassageTranslationDisplay==='ui-language'
  const [configuredAncientKorean,toggleAncientKorean]=useReaderLayerPreference('ancientKorean',nativeTranslatedReader),[configuredAncientEnglish,toggleAncientEnglish]=useReaderLayerPreference('ancientEnglish',nativeTranslatedReader)
  const showAncientKorean=parallelUiLanguageDisplay||configuredAncientKorean
  const showAncientEnglish=parallelUiLanguageDisplay||['oracc','cdli','classical_greek'].includes(data.corpusId)||configuredAncientEnglish
  const ancientKoreanAllowed=language==='ko'
  const translationColumnPlan=useMemo(()=>readerTranslationColumns(data,language),[data,language])
  const [mishnahBhsReferences,setMishnahBhsReferences]=useState<BhsReferencesForMishnah|null>(null)
  useEffect(()=>{
    if(data.corpusId!=='mishnah'||!Number.isSafeInteger(Number(data.location.documentId))||typeof window.ancientSources?.getBhsReferencesForMishnahChapter!=='function'){setMishnahBhsReferences(null);return}
    let cancelled=false
    setMishnahBhsReferences(null)
    void window.ancientSources.getBhsReferencesForMishnahChapter(Number(data.location.documentId)).then(result=>{if(!cancelled)setMishnahBhsReferences(result)},()=>{if(!cancelled)setMishnahBhsReferences({available:false,bySegment:{},error:'unavailable'})})
    return()=>{cancelled=true}
  },[data.corpusId,data.location.documentId])
  // Witness toggles stay in place whenever the DB exists; they are greyed (disabled) in chapters without that witness's text. The saved preference is kept.
  const witnessText=useMemo(()=>({aleppo:data.units.some(unit=>unit.aleppoWords?.length),sp:data.units.some(unit=>unit.spWords?.length||unit.spText),dss:data.units.some(unit=>unit.dssWitnesses?.length),tg:data.units.some(unit=>unit.targumVersions?.length)}),[data.units])
  const [expandedDss,setExpandedDss]=useState<Set<string>>(()=>new Set())
  const [expandedJoshB,setExpandedJoshB]=useState<Set<string>>(()=>new Set())
  const toggleDelitzsch = () => {
    captureReadingAnchor()
    toggleLocalDelitzsch()
  }
  const setShowCatssLxx = (update: (value: boolean) => boolean) => {
    captureReadingAnchor()
    const next = update(showCatssLxx)
    if (openedWithLxx === data) {
      setOpenedWithLxx(undefined)
      if (!next) setSelectedCatssToken(null)
      if (next === (catssLxxVisible ?? localCatssLxxVisible)) return
    }
    if (onCatssLxxVisibleChange) onCatssLxxVisibleChange(next)
    else if (next !== localCatssLxxVisible) toggleLocalCatss()
  }
  const navigationUnit=['bhs','lxx','nt'].includes(data.corpusId)?(language==='ko'?'장':'Chapter'):data.corpusId==='ugaritic'?(language==='ko'?'문헌':'Tablet'):(language==='ko'?'문헌':'Document')
  const biblicalReader=['bhs','aleppo','lxx','nt','sp','targum','syriac'].includes(data.corpusId)
  const readerTitle=biblicalReader?localizeBibleLabel(data.title,language):data.title
  const hebrewScript=['bhs','aleppo','dss','dss_extrabiblical','cairo_geniza','mishnah','targum','sp'].includes(data.corpusId)||(data.corpusId==='extra_biblical'&&data.metadata.language==='he'),rtl=hebrewScript||data.corpusId==='syriac',lemmaSearch=corpusById(data.corpusId)?.capabilities.lemma
  const libraryScale=libraryFontScale===undefined?undefined:normalizeLibraryFontScale(libraryFontScale)
  const readingWidth=libraryReadingWidth===undefined?undefined:normalizeLibraryReadingWidth(libraryReadingWidth)
  const scaledRem=(base:number)=>`${Number((base*(libraryScale??100)/100).toFixed(4))}rem`
  // Presentation only: keep canonical identifiers in the DTO/DB for navigation.
  // ORACC/CDLI metadata is deliberately not hidden: it is research information.
  const readerMetadata=['oracc','cdli'].includes(data.corpusId)?Object.entries(data.metadata).filter(([key,value])=>key!=='bdbAvailable'&&value!==null&&value!==undefined&&String(value)!==''):[]
  const libraryStyle=libraryScale===undefined&&readingWidth===undefined?undefined:{...(libraryScale===undefined?{}:{'--library-source-font-size':scaledRem(1.7952),'--library-token-font-size':scaledRem(1.76),'--library-translation-font-size':scaledRem(1.76),'--library-hebrew-font-size':scaledRem(2.1648),'--library-syriac-font-size':scaledRem(2.112)}),...(readingWidth===undefined?{}:{'--library-reading-column-width':`${readingWidth}px`})} as CSSProperties
  // NT discourse links (Refers to / Hidden subject / roles): go to the linked word and select it. Same chapter: scroll + select;
  // another chapter: open it, then select the word once that chapter has loaded.
  const pendingWord=useRef<string|null>(null)
  const selectWordById=(tokenId:string)=>{const token=readerLookup(data.units).token(tokenId)?.token;if(!token)return false;setSelectedToken(token);window.requestAnimationFrame(()=>readerElement.current?.querySelector<HTMLElement>(`.source-token[data-token-id="${CSS.escape(tokenId)}"]`)?.scrollIntoView({block:'center'}));return true}
  const goToWord=(location:DocumentLocation)=>{const tokenId=location.tokenId===undefined?null:String(location.tokenId);if(tokenId&&selectWordById(tokenId))return;pendingWord.current=tokenId;onNavigate(location)}
  useEffect(()=>{const tokenId=pendingWord.current;if(tokenId&&selectWordById(tokenId))pendingWord.current=null},[data])
  const selectToken=(item:ContextToken)=>{if(window.getSelection()?.toString())return;setAnnotationMenu(null);setSelectedToken(item);setSelectedCatssToken(null);setSelectedWitness(null);setSelectedAlignmentGroupIds([...new Set([...(item.lxxCorrespondence??[]).map(link=>link.alignmentGroupId),...(item.alignmentRelations??[]).map(relation=>relation.alignmentGroupId)].filter((id):id is number=>id!==undefined))])}
  const clickableSource=(unit:DocumentReaderData['units'][number])=>{const content=sourceTextParts(unit.primaryText||'—',unit.tokens).map((part,index)=>{
    if(!part.token)return ['oracc','cdli'].includes(data.corpusId)?<CuneiformTransliteration key={index} text={part.text}/>:data.corpusId==='egyptian'&&part.text.includes('[')?<EgyptianGapText key={index} text={part.text}/>:part.text
    const token=part.token,target=tokenTarget(data.corpusId,token.id),saved=annotationFor(target)
    const notes=manuscriptTokenNotes(token,language),marked=Boolean(notes.symbols||token.egyptianTeiRawXml),differs=token.differs||token.lxxPlus||token.apparatus?.some(note=>note.differsFromLeningrad==='true')
    return <span className="annotation-token-wrap" key={`token-${String(token.id)}-${index}`}><span role="button" tabIndex={String(token.id)===String(data.location.tokenId)?0:-1} className={`source-token${differs?' textual-difference':''}${marked?' has-manuscript-marker':''}${String(token.id)===String(selectedToken?.id)?' selected-token':''}${selectedCatssToken&&token.alignmentRelations?.some(item=>selectedAlignmentGroupIds.includes(item.alignmentGroupId))?' aligned-token':''}${saved?.highlight?' annotated-token':''}${saved?.note?' annotated-note':''}`} lang={token.language} data-token-id={String(token.id)} data-highlight-style={saved?.highlightStyle} onClick={()=>selectToken(token)} onContextMenu={event=>showAnnotationMenu(event,target)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectToken(token)}}}>{['oracc','cdli'].includes(data.corpusId)?<CuneiformTransliteration text={part.text}/>:data.corpusId==='egyptian'&&!token.egyptianTeiRawXml&&part.text.includes('[')?<EgyptianGapText text={part.text}/>:<ManuscriptToken text={part.text} token={token} notes={notes} language={language} sigla={data.aleppoSigla} book={data.location.book} onOpenReference={openCatssReference}/>}</span>{saved?.note&&<button type="button" className="annotation-note-trigger" aria-label={`Edit note for ${token.surface}`} onClick={event=>{event.stopPropagation();openNoteEditor(target,event.currentTarget)}} onContextMenu={event=>showAnnotationMenu(event,target)}><NoteIcon/></button>}</span>
  });return <>{content}{data.corpusId==='lxx'&&editionAdditionDisclosure(unit)}</>}
  const selectCatssToken=(item:NonNullable<DocumentReaderData['units'][number]['catssLxxTokens']>[number])=>{if(window.getSelection()?.toString())return;setSelectedWitness(null);setSelectedCatssToken(item);setSelectedAlignmentGroupIds([item.alignmentGroupId]);const related=readerLookup(data.units).aligned(item.alignmentGroupId)[0];setSelectedToken(related??null)}
  const selectWitness=(edition:'Aleppo'|'SP'|'DSS',key:string,word:WitnessWord,designation?:string)=>{if(window.getSelection()?.toString())return;setAnnotationMenu(null);setSelectedToken(null);setSelectedCatssToken(null);setSelectedAlignmentGroupIds([]);setSelectedWitness({edition,designation,key,word})}
  /** SP/DSS witness words: analysed words are clickable (word detail); mark-only words ([…], ׃) are plain. */
  /** Aleppo witness words: a red underline when the Aleppo reading differs from Leningrad/BHS; status markers (* ! ? R) at the word's top-left open the apparatus. */
  const witnessNoteButton=(edition:BhsWitnessEdition,word:WitnessWord,target:AnnotationTarget|undefined)=>{if(!target||!annotationFor(target)?.note)return null;return <button type="button" className="annotation-note-trigger" aria-label={`Edit note for ${edition} ${word.text}`} onClick={event=>{event.stopPropagation();openNoteEditor(target,event.currentTarget)}} onContextMenu={event=>showAnnotationMenu(event,target)}><NoteIcon/></button>}
  const aleppoWitnessWords=(words:WitnessWord[],keyPrefix:string)=>words.map((word,index)=>{const key=`${keyPrefix}:${index}`,notes=word.apparatus??[],masorah=word.masorahNotes??[],markers=[...new Set([...notes.filter(note=>note.wordIds[0]===word.id).map(note=>note.marker),...aleppoMasorahSymbols(masorah)])].join(''),differs=word.differs||notes.some(note=>note.differsFromLeningrad==='true'),target=bhsWitnessTokenTarget('Aleppo',word),saved=target?annotationFor(target):undefined,open=()=>selectWitness('Aleppo',key,word)
    if(!notes.length&&!masorah.length&&!saved?.note&&!saved?.highlight)return differs?<span key={key}><span className="witness-token aleppo-word aleppo-differs" style={{cursor:'text'}} onContextMenu={target?event=>showAnnotationMenu(event,target):undefined}>{word.text}</span>{word.after}</span>:<span key={key} onContextMenu={target?event=>showAnnotationMenu(event,target):undefined}>{word.text}{word.after}</span>
    const clickable=notes.length>0||masorah.length>0
    return <span className="annotation-token-wrap" key={key} onContextMenu={target?event=>showAnnotationMenu(event,target):undefined}><span className={`witness-token aleppo-word${differs?' aleppo-differs':''}${saved?.highlight?' annotated-token':''}${clickable&&selectedWitness?.key===key?' selected-token':''}`} data-highlight-style={saved?.highlightStyle} onContextMenu={target?event=>showAnnotationMenu(event,target):undefined} role={clickable?'button':undefined} tabIndex={clickable?-1:undefined} onClick={clickable?event=>{event.stopPropagation();open()}:undefined} onKeyDown={clickable?event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open()}}:undefined}>{markers&&<NoteMarker className="aleppo-marker" sigla={data.aleppoSigla??NO_SIGLA} rows={[...aleppoNoteRows(notes,language),...aleppoMasorahRows(masorah,language)]} symbols={markers} language={language}/>}{word.text}</span>{witnessNoteButton('Aleppo',word,target)}{word.after}</span>})
  const witnessWords=(words:WitnessWord[],edition:'SP'|'DSS',keyPrefix:string,designation?:string)=>words.map((word,index)=>{const key=`${keyPrefix}:${index}`,content=edition==='DSS'?(word.dssSigns?<DssWordText signs={word.dssSigns}/>:dssWitnessText(word.text)):word.text,notes=edition==='DSS'&&word.dssSigns?dssNotes(word.dssSigns,language):undefined,marker=notes?.symbols?<NoteMarker rows={notes.rows} symbols={notes.symbols} language={language}/>:null,target=bhsWitnessTokenTarget(edition,word),saved=target?annotationFor(target):undefined;return <span className="annotation-token-wrap" key={key} onContextMenu={target?event=>showAnnotationMenu(event,target):undefined}>{word.id===undefined?content:<span role="button" tabIndex={-1} className={`witness-token${word.differs?' witness-differs':''}${saved?.highlight?' annotated-token':''}${marker?' has-manuscript-marker':''}${selectedWitness?.key===key?' selected-token':''}`} data-highlight-style={saved?.highlightStyle} onContextMenu={target?event=>showAnnotationMenu(event,target):undefined} onClick={event=>{event.stopPropagation();selectWitness(edition,key,word,designation)}} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectWitness(edition,key,word,designation)}}}>{marker}{content}</span>}{witnessNoteButton(edition,word,target)}{word.after}</span>})
  const renderCatssToken=(item:NonNullable<DocumentReaderData['units'][number]['catssLxxTokens']>[number],index:number,keyPrefix='',suppressNoMtUnderline=false)=>{const status=item.isOmission?'Omission':item.isAddition?'Addition':item.isTransposition?'Transposition':item.isContinuation?'Continuation':item.hasRetroversion?'Retroverted Hebrew':undefined,relation=item.relationType==='aligned'?undefined:item.relationType,mappingStatus=item.mappingStatus==='aligned'?undefined:item.mappingStatus,target=tokenTarget(data.corpusId,`catss-lxx:${item.id}:${item.memberId}`),saved=annotationFor(target);return <Fragment key={`${keyPrefix}${item.id}:${item.memberId}`}>{index?' ':''}<span className="annotation-token-wrap"><span role="button" tabIndex={selectedCatssToken?.id===item.id?0:-1} title={item.lxxPlus?'LXX plus (no MT equivalent)':undefined} className={`catss-token${item.lxxPlus&&!suppressNoMtUnderline?' catss-plus':''}${item.notes?.some(note=>note.symbol)?' has-manuscript-marker':''}${selectedAlignmentGroupIds.includes(item.alignmentGroupId)?' selected-token':''}${saved?.highlight?' annotated-token':''}`} data-catss-token-id={String(item.id)} data-highlight-style={saved?.highlightStyle} aria-label={[item.surface,status,relation,mappingStatus].filter(Boolean).join(' · ')} onClick={()=>selectCatssToken(item)} onContextMenu={event=>showAnnotationMenu(event,target)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectCatssToken(item)}}}>{item.notes?.some(note=>note.symbol)&&<NoteMarker currentBook={data.location.book} onOpenReference={openCatssReference} rows={item.notes.map(note=>[note.side==='both'?'Greek / Hebrew':note.side==='greek'?'Greek':'Hebrew',catssNoteText(note)])} symbols={item.notes.map(note=>note.symbol).filter(Boolean).join('')} language="en"/>}{item.surface}</span>{saved?.note&&<button type="button" className="annotation-note-trigger" aria-label={`Edit note for ${item.surface}`} onClick={event=>{event.stopPropagation();openNoteEditor(target,event.currentTarget)}}><NoteIcon/></button>}</span></Fragment>}
  const editionAdditionDisclosure=(unit:DocumentReaderData['units'][number])=>{const additions=unit.editionAdditions??[];if(!additions.length)return null;const expanded=expandedJoshB.has(String(unit.id));return <><button type="button" className="catss-joshb-toggle" aria-expanded={expanded} onClick={event=>{event.stopPropagation();setExpandedJoshB(current=>{const next=new Set(current),id=String(unit.id);if(next.has(id))next.delete(id);else next.add(id);return next})}}>{expanded?(language==='ko'?'JoshB 본문 접기':'Hide JoshB text'):(language==='ko'?'+ JoshB 본문 보기':'+ Show JoshB text')}</button>{expanded&&additions.map((addition,index)=><span className="catss-joshb-reading" dir="ltr" key={`${addition.reference}:${index}`}>{addition.tokens.length?addition.tokens.map((item,tokenIndex)=>renderCatssToken(item,tokenIndex,`joshb:${addition.reference}:`)):addition.text}</span>)}</>}
  const clickableCatssText=(unit:DocumentReaderData['units'][number])=>{const suppressNoMtUnderline=unit.supplementary?.workKey==='ps151_lxx';return <>{unit.catssLxxTokens?.map((item,index)=>renderCatssToken(item,index,'',suppressNoMtUnderline))}{editionAdditionDisclosure(unit)}</>}
  const openExistingRangeAtPoint=(event:MouseEvent)=>{
    if(window.getSelection()?.toString())return false
    const root=readerElement.current?.querySelector('.reader-text'),target=event.target
    if(!root||!(target instanceof Element))return false
    if (!currentRanges.length) return false
    const existing=rangeAnnotationAtPoint(root,target,event.clientX,event.clientY,currentRanges)
    if(existing){showAnnotationMenu(event,existing);return true}
    return false
  }
  const handleReaderContextMenuCapture=(event:MouseEvent)=>{
    if(openExistingRangeAtPoint(event)||window.getSelection()?.toString())return
    const target=event.target
    if(!(target instanceof Element))return
    const token=target.closest<HTMLElement>('.source-token'),tokenId=token?.dataset.tokenId
    if(tokenId){showAnnotationMenu(event,tokenTarget(data.corpusId,tokenId));event.stopPropagation()}
  }
  const selectedCatssMt=selectedCatssToken?readerLookup(data.units).aligned(selectedCatssToken.alignmentGroupId):[]
  if(data.corpusId==='bdb'||data.corpusId==='lsj')return <section ref={readerElement} className={`document-reader corpus-bdb lexicon-${data.corpusId}${libraryScale===undefined?'':' library-font-scaled'}${readingWidth===undefined?'':' library-reading-width'}${findInDocument?' findable-document':''}`} style={libraryStyle}>
<BdbToolbar><div className="reader-toolbar-leading"><button onClick={onBack}>← {backLabel??'Back'}</button>{onQuickNavigate&&<ReaderQuickNavigation language={language} onNavigate={onQuickNavigate}/>}{onPreviousDocument&&<button type="button" className="reader-previous-document" disabled={previousDisabled} title={language==='ko'?'이전 문헌':'Back'} onClick={onPreviousDocument}><span className="doc-history-label">{language==='ko'?'이전 문헌':'Back'}</span><span className="doc-history-icon" aria-hidden="true">↶</span></button>}{onForwardDocument&&<button type="button" className="reader-previous-document reader-forward-document" title={language==='ko'?'다시 가기':'Forward'} onClick={onForwardDocument}><span className="doc-history-label">{language==='ko'?'다시 가기':'Forward'}</span><span className="doc-history-icon" aria-hidden="true">↷</span></button>}</div><nav className="bdb-entry-navigation" aria-label={`${data.corpusId.toUpperCase()} lexical entry navigation`}><button disabled={!data.previous} onClick={()=>data.previous&&onNavigate(data.previous)}>← Previous Entry</button><button disabled={!data.next} onClick={()=>data.next&&onNavigate(data.next)}>Next Entry →</button></nav><div className="reader-toolbar-actions"><LibraryReadingWidthSlider width={readingWidth} onChange={onLibraryReadingWidthChange?value=>{window.dispatchEvent(new Event(READING_WIDTH_WILL_CHANGE));onLibraryReadingWidthChange(value)}:undefined}/><LibraryFontControl scale={libraryScale} onChange={onLibraryFontScaleChange}/></div></BdbToolbar>
    <div className="reader-heading"><h2 dir={data.corpusId==='bdb'?'rtl':'ltr'}>{data.title}</h2>{data.subtitle&&<p>{data.subtitle}</p>}{Boolean(data.metadata.focusedLexicalEntryId)&&<button onClick={()=>onNavigate({...data.location,contextUnitId:Number(data.location.documentId),tokenId:Number(data.location.documentId)})}>Show full BDB article</button>}</div><div className="reader-sticky-controls"><div className="reader-controls-row"><div className="reader-toolbar-inline-actions">{findInDocument&&<><div className="find-in-document-slot"/><FindInDocument rootRef={readerElement} documentKey={documentKey}/></>}</div></div>{readingWidth!==undefined&&onLibraryReadingWidthChange&&<div className="library-reading-width-divider" aria-hidden="true"/>}</div>
    <main className="reader-text bdb-reader-text">{data.greekLexicon&&<GreekArticle article={data.greekLexicon} onNavigate={onNavigate} onOpenInSplit={onOpenInSplit}/>} {data.units.map(unit=><article className="bdb-article" key={unit.id} onClick={event=>{const anchor=(event.target as Element).closest('a');if(!anchor)return;event.preventDefault();const href=anchor.getAttribute('href'),referenceId=Number(anchor.getAttribute('data-bdb-scripture-reference-id'));if(anchor.getAttribute('data-bdb-scripture-link')==='true'||href?.startsWith('https://ref.ly/')){const reference=Number.isFinite(referenceId)?data.scriptureReferences?.find(item=>item.referenceId===referenceId):undefined;if(reference?.location)onNavigate(reference.location);return}if(href?.startsWith('https://'))void window.ancientSources.openExternal(href)}} dangerouslySetInnerHTML={{__html:formatBdbArticleHtml(unit.safeHtml??'')}}/>)}</main>
  </section>
  return <section ref={readerElement} className={`document-reader corpus-${data.corpusId}${memoOn?` memo-on${memoLayout.below?' memo-below':''}`:''}${hebrewScript?' hebrew-reader':''}${data.corpusId==='syriac'?' syriac-reader':''}${libraryScale===undefined?'':' library-font-scaled'}${readingWidth===undefined?'':' library-reading-width'}${findInDocument?' findable-document':''}`} data-verse-style={presentation.verseStyle} data-click-highlight={presentation.verseClickHighlight?'on':'off'} style={memoOn?{...libraryStyle,['--memo-width' as string]:`${memoDragWidth??memoLayout.width}px`} as CSSProperties:libraryStyle} onContextMenuCapture={handleReaderContextMenuCapture}>
    <header ref={toolbarElement} className="reader-toolbar" data-toolbar-fit={toolbarFit} onContextMenu={documentMenu}><div className="reader-toolbar-leading"><button onClick={onBack}>← {backLabel??(language==='ko'?'검색 결과로 돌아가기':'Back to Search Results')}</button>{onQuickNavigate&&<ReaderQuickNavigation language={language} onNavigate={onQuickNavigate}/>}{onPreviousDocument&&<button type="button" className="reader-previous-document" disabled={previousDisabled} title={language==='ko'?'이전 문헌':'Back'} onClick={onPreviousDocument}><span className="doc-history-label">{language==='ko'?'이전 문헌':'Back'}</span><span className="doc-history-icon" aria-hidden="true">↶</span></button>}{onForwardDocument&&<button type="button" className="reader-previous-document reader-forward-document" title={language==='ko'?'다시 가기':'Forward'} onClick={onForwardDocument}><span className="doc-history-label">{language==='ko'?'다시 가기':'Forward'}</span><span className="doc-history-icon" aria-hidden="true">↷</span></button>}<span className={`reader-floating-title${titleTucked?' shown':''}`} aria-hidden={!titleTucked}><span title={titleTucked?readerTitle:undefined}>{readerTitle}</span></span></div><ReaderNavigation data={data} language={language} navigationUnit={navigationUnit} onNavigate={navigateFromBar('top')} position="top"/><div className="reader-toolbar-actions"><LibraryReadingWidthSlider width={readingWidth} onChange={onLibraryReadingWidthChange?value=>{window.dispatchEvent(new Event(READING_WIDTH_WILL_CHANGE));onLibraryReadingWidthChange(value)}:undefined}/><LibraryFontControl scale={libraryScale} onChange={onLibraryFontScaleChange}/></div></header>
    <div className="reader-heading reader-heading-primary" onContextMenu={documentMenu}><h2>{readerTitle}{isPassageBookmark(annotationFor(documentTarget(data)))&&<span className="document-bookmark" role="img" aria-label={language==='ko'?'문헌 북마크됨':'Document bookmarked'} title={language==='ko'?'문헌 북마크됨 · 상단 토글 영역을 오른쪽 클릭해 제거':'Document bookmarked · right-click the toggle bar to remove'}><BookmarkIcon/></span>}</h2>{data.subtitle&&<p>{biblicalReader?localizeBibleLabel(data.subtitle,language):data.subtitle}</p>}</div>
    <div className="reader-sticky-controls" onContextMenu={documentMenu}><div className="reader-controls-row">
      {translationCorpus&&<div className="translation-toggles" aria-label="Parallel translations"><button type="button" aria-pressed={showOriginal} onClick={()=>{captureReadingAnchor();if(data.corpusId==='bhs')toggleBhsOriginal();else toggleNtOriginal()}}>{data.corpusId==='bhs'?'BHS':'NT'}</button>{data.corpusId==='bhs'&&data.aleppoAvailable&&<button type="button" className="witness-toggle" disabled={!witnessText.aleppo} aria-pressed={witnessText.aleppo&&showAleppo} onClick={()=>{captureReadingAnchor();toggleAleppoLayer()}} title={witnessText.aleppo?'Aleppo Codex · MAM (Miqra according to the Masorah) witness':undefined}>Aleppo</button>}{data.corpusId==='bhs'&&data.spAvailable&&<button type="button" className="witness-toggle" disabled={!witnessText.sp} aria-pressed={witnessText.sp&&showSp} onClick={()=>{captureReadingAnchor();toggleSpLayer()}} title={witnessText.sp?'Samaritan Pentateuch · DT-UCPH / CACCHT':undefined}>SP</button>}{data.corpusId==='bhs'&&data.dssAvailable&&<button type="button" className="witness-toggle" disabled={!witnessText.dss} aria-pressed={witnessText.dss&&showDss} onClick={()=>{captureReadingAnchor();toggleDssLayer()}} title={witnessText.dss?'Dead Sea Scrolls biblical manuscripts · DSS TF':undefined}>DSS</button>}{BHS_TARGUM_LAYER_ENABLED&&data.corpusId==='bhs'&&<button type="button" className="witness-toggle" disabled={!witnessText.tg} aria-pressed={witnessText.tg&&showTg} onClick={()=>{captureReadingAnchor();toggleTgLayer()}}>TG</button>}{catssAvailable&&<button type="button" aria-pressed={showCatssLxx} onClick={()=>setShowCatssLxx(value=>!value)} title="CATSS MT ↔ LXX correspondence">LXX</button>}{data.corpusId==='nt'&&data.delitzschAvailable&&<button type="button" aria-pressed={showDelitzsch} onClick={toggleDelitzsch} title="Revised Franz Delitzsch Hebrew New Testament with Niqqud">Hebrew</button>}{(language==='ko'||showKoreanInEnglishUi)&&<button type="button" aria-pressed={visible.KRV} onClick={()=>toggle('KRV')} title={data.units.some(unit=>unit.supplementary)?'Eduba Korean translation':'Korean Revised Version · KoreanRevisedVersion-obsidian'}>한국어</button>}<button type="button" aria-pressed={visible.WEB} onClick={()=>toggle('WEB')} title={data.units.some(unit=>unit.supplementary)?'Eduba English translation':'World English Bible (WEBP) · public domain · ebible.org'}>English</button></div>}
      {egyptianReader&&<div className="translation-toggles" aria-label={language==='ko'?'번역':'Translations'}>{([
        ['de',language==='ko'?'독일어':'German',showEgyptianGerman,toggleEgyptianGerman],
        ['en',language==='ko'?'영어':'English',showEgyptianEnglish,toggleEgyptianEnglish],
        ['ko',language==='ko'?'한국어':'Korean',showEgyptianKorean,toggleEgyptianKorean],
      ] as const).map(([code,label,shown,toggleTranslation])=>{
        const available=egyptianTranslationLanguages.has(code)&&(code!=='ko'||mishnahKoreanAllowed)
        return <button key={code} type="button" className="witness-toggle" disabled={!available} aria-pressed={available&&shown} onClick={()=>{captureReadingAnchor();toggleTranslation()}}>{label}</button>
      })}</div>}
      {nativeTranslatedReader&&!parallelUiLanguageDisplay&&(ancientKoreanAllowed||!['oracc','cdli','classical_greek'].includes(data.corpusId))&&<div className="translation-toggles">{ancientKoreanAllowed&&<button type="button" aria-pressed={showAncientKorean} onClick={()=>{captureReadingAnchor();toggleAncientKorean()}}>한국어</button>}{!['oracc','cdli','classical_greek'].includes(data.corpusId)&&<button type="button" aria-pressed={showAncientEnglish} onClick={()=>{captureReadingAnchor();toggleAncientEnglish()}}>English</button>}</div>}{extraBiblicalReader&&data.corpusId!=='extra_biblical'&&data.units.some(unit=>unit.sourceTranslations?.length&&!translationColumnPlan.sourceIds.has(String(unit.id)))&&<div className="translation-toggles">{language==='ko'&&<button type="button" aria-pressed={showExtraKorean} onClick={()=>{captureReadingAnchor();toggleExtraKorean()}}>한국어</button>}<button type="button" aria-pressed={showExtraEnglish} onClick={()=>{captureReadingAnchor();toggleExtraEnglish()}}>English</button></div>}{(dssKoreanAvailable||dssEnglishAvailable)&&<div className="translation-toggles">{dssKoreanAvailable&&<button type="button" aria-pressed={showDssKorean} onClick={()=>{captureReadingAnchor();toggleDssKorean()}}>한국어</button>}{dssEnglishAvailable&&<button type="button" aria-pressed={showDssEnglish} onClick={()=>{captureReadingAnchor();toggleDssEnglish()}}>English</button>}</div>}{data.corpusId==='ugaritic'&&data.units.some(unit=>unit.sourceTranslations?.length)&&<div className="translation-toggles">{mishnahKoreanAllowed&&<button type="button" aria-pressed={showUgariticKorean} onClick={()=>{captureReadingAnchor();toggleUgariticKorean()}}>한국어</button>}<button type="button" aria-pressed={showUgariticEnglish} onClick={()=>{captureReadingAnchor();toggleUgariticEnglish()}}>English</button></div>}{data.corpusId==='mishnah'&&<div className="translation-toggles">{mishnahKoreanAllowed&&<button type="button" aria-pressed={showMishnahKorean} onClick={()=>{captureReadingAnchor();toggleMishnahKorean()}}>한국어</button>}<button type="button" aria-pressed={showMishnahEnglish} onClick={()=>{captureReadingAnchor();toggleMishnahEnglish()}}>English</button></div>}
      {data.counterpart&&<div className="translation-toggles counterpart-link"><button type="button" onClick={()=>onNavigate(data.counterpart!)} title={data.counterpart.corpusId==='oracc'?'The same tablet in ORACC (KTU³)':'The same tablet in the Ugarit corpus (CUC)'}>{data.counterpart.corpusId==='oracc'?(language==='ko'?'Oracc에서 보기':'View in Oracc'):(language==='ko'?'Ugarit에서 보기':'View in Ugarit')}</button></div>}
      <div className="reader-toolbar-inline-actions">
        {findInDocument&&<div className="find-in-document-slot"/>}
        {memoAvailable&&<div className="memo-toggle-slot"><button type="button" className="parallels-toggle memo-toggle" aria-pressed={showMemo} onClick={()=>{captureReadingAnchor();setMemoEdit(null);toggleMemo()}}>{language==='ko'?'메모':'Memo'}</button></div>}
        {/* [평행본문] (every Reader, right of [메모]): Mishnah, curated and user links share this one toggle. */}
        {parallelsSupported(data.corpusId)&&<div className="bhs-parallels-toggle-slot"/>}
        {findInDocument&&<FindInDocument rootRef={readerElement} documentKey={documentKey}/>}
      </div>
      </div>
      {readingWidth!==undefined&&onLibraryReadingWidthChange&&<div className="library-reading-width-divider" aria-hidden="true"/>}
    </div><div className="reader-heading reader-heading-details">{data.externalTranslations&&(!automaticAkkadianTranslation||data.externalTranslations.occurrences.length>1)&&<div className="external-translation-controls translation-toggles">{!automaticAkkadianTranslation&&<button type="button" aria-pressed={showExternalTranslation} onClick={toggleExternalTranslation}>{language==='ko'?'번역':'Translation'}</button>}{showExternalTranslation&&data.externalTranslations.occurrences.length>1?<select aria-label="CDLI translation occurrence" value={effectiveExternalOccurrenceId??''} onChange={event=>setExternalOccurrenceId(Number(event.target.value)||undefined)}>{!automaticAkkadianTranslation&&<option value="">Select source occurrence…</option>}{data.externalTranslations.occurrences.map(item=><option value={item.occurrenceId} key={item.occurrenceId}>Occurrence {item.ordinal}: {item.designation??data.externalTranslations!.documentId}</option>)}</select>:null}</div>}{data.crossReferences?.map(item=><button type="button" disabled={!item.location} key={`${item.corpusId}:${item.label}`} onClick={()=>item.location&&onNavigate(item.location)}>{item.location?`Open ${item.label}`:`${item.label}: ${item.occurrenceCount} occurrences`}</button>)}{readerMetadata.length>0?<dl>{readerMetadata.map(([key,value])=><div key={key}><dt>{researchLabel(key)}</dt><dd>{String(value)}</dd></div>)}</dl>:null}</div>
    {data.translationWarning&&<p role="status" className="error-banner">{data.translationWarning}</p>}
    <main className={`reader-text${translationColumnPlan.groups.length?' has-translation-columns':''}`} onMouseUp={event=>{showSelectionMenu(event)}} onContextMenuCapture={event=>{showSelectionMenu(event)}}><ReaderTranslationLayout data={data} plan={translationColumnPlan} language={language}>{(unit,unitIndex)=>{const passage=passageTarget(data,unit.id),saved=annotationFor(passage),scriptLine=Boolean(unit.cuneiform?.length||unit.scriptText||(data.corpusId==='ugaritic'&&unit.secondaryText));return <section id={`reader-unit-${unit.id}`} className={`reader-unit${rangeSet.has(String(unit.id))?' target-unit':''}${rangeUnitIds.length>1&&rangeSet.has(String(unit.id))?' range-unit':''}${isPassageBookmark(saved)?' bookmarked-unit':''}`} data-highlight-style={saved?.highlightStyle} key={String(unit.id)} onMouseDown={event=>{if(event.shiftKey)event.preventDefault()}} onClick={event=>{const id=String(unit.id);// Shift+click selects a verse range even when click highlighting is off (the range itself is then highlighted).
if(event.shiftKey){window.getSelection()?.removeAllRanges();setRangeEndId(id===activeUnitId?null:id);return}setActiveUnitId(id);setRangeEndId(null)}} onContextMenu={event=>showAnnotationMenu(event,passage)}>{isPassageBookmark(saved)&&<button type="button" className="passage-bookmark" aria-label={language==='ko'?`${unit.label}절 북마크됨`:`Verse ${unit.label} bookmarked`} title={language==='ko'?'북마크됨 · 구절 메뉴에서 제거':'Bookmarked · remove from verse menu'} onClick={event=>event.stopPropagation()}><BookmarkIcon/></button>}{!['ugaritic','classical_greek','dss','dss_extrabiblical'].includes(data.corpusId)&&unit.groupLabel&&unit.groupLabel!==data.units[unitIndex-1]?.groupLabel&&<h3>{unit.supplementary?(language==='ko'?unit.supplementary.titleKo:unit.supplementary.titleEn):unit.groupLabel}</h3>}{data.corpusId==='ugaritic'&&unit.side&&unit.side!==data.units[unitIndex-1]?.side&&<p className="ugaritic-side">{ugaritSideLabel(unit.side,language)}</p>}<div className={`reader-line${scriptLine?' reader-script-line':''}`}><span className="reader-line-label">{unit.supplementary?.isTitle?(language==='ko'?'표제':'Title'):data.corpusId==='classical_greek'?unit.label.replaceAll('.',':'):(data.corpusId==='ugaritic'||data.corpusId==='dss'||data.corpusId==='dss_extrabiblical')&&unit.groupLabel?`${unit.groupLabel}:${unit.label}`:biblicalReader&&data.location.chapter&&!unit.label.includes(':')?`${data.location.chapter}:${unit.label}`:unit.label}{saved?.note&&!memoOn&&<button type="button" className="annotation-note-indicator" aria-label={language==='ko'?`${unit.label}절 노트 열기`:`Open note for verse ${unit.label}`} onClick={event=>{event.stopPropagation();openNoteEditor(passage,event.currentTarget)}}><NoteIcon/></button>}</span><div className="reader-line-content">{unit.cuneiform&&<CuneiformLine signs={unit.cuneiform} language={language} period={data.metadata.period} documentId={String(data.metadata.oraccId??data.title)}/>}{unit.scriptText&&<p className="script-line-text">{data.corpusId==='egyptian'&&unit.scriptWords?<HieroglyphText words={unit.scriptWords} language={language}/>:data.corpusId==='egyptian'?<HieroglyphText words={[{text:unit.scriptText}]} language={language}/>:<HittiteCuneiform scriptLanguage={unit.scriptLanguage} text={unit.scriptText} transliteration={unit.primaryText} language={language}/>}</p>}{data.corpusId==='ugaritic'&&unit.secondaryText&&<p className="reader-secondary ugaritic-script" dir="auto">{unit.tokens.some(token=>token.ugSigns)?unit.tokens.filter(token=>token.scriptForm).map((token,tokenIndex)=><span key={String(token.id)}>{tokenIndex>0&&' '}{token.ugSigns&&token.ugSigns.every(sign=>sign.s)&&token.ugSigns.map(sign=>sign.s).join('')===token.scriptForm?<UgariticWordText signs={token.ugSigns} script/>:token.scriptForm}</span>):unit.secondaryText}</p>}{showOriginal&&<p className={libraryScale===undefined?'source-context':'source-context clickable-source-text'} dir={['cairo_geniza','extra_biblical'].includes(data.corpusId)?collectionDirection(unit.primaryText,data.metadata.language):rtl?'rtl':'auto'} data-annotation-unit={String(unit.id)} data-annotation-layer="source">{unit.labelOnly?null:unit.canonicalTextMissing?<span className="canonical-text-unavailable" dir="auto">{language==='ko'?'BHS (없음)':'BHS (absent)'}</span>:libraryScale===undefined?(['oracc','cdli'].includes(data.corpusId)?<CuneiformTransliteration text={unit.primaryText||'—'}/>:unit.primaryText||'—'):clickableSource(unit)}{unit.sourceTextMarks!==undefined&&unit.sourceTextMarks.length>0&&<span className="has-manuscript-marker hittite-line-marker"><NoteMarker rows={unit.sourceTextMarks.map(mark=>[mark.title,[mark.text,...Object.entries(mark.attributes).map(([key,value])=>`${key}: ${value}`)].filter(Boolean).join(' · ')] as [string,string])} symbols={unit.sourceTextMarks.map(mark=>mark.symbol).join('')} language={language}/></span>}{data.corpusId==='bhs'&&!unit.canonicalTextMissing&&((showAleppo&&unit.aleppoWords?.length)||(showSp&&unit.spText)||(showDss&&unit.dssWitnesses?.length)||(showTg&&unit.targumVersions?.length))?<small className="dss-designation witness-label" dir="ltr" aria-hidden="true">Leningrad</small>:null}</p>}{data.corpusId==='bhs'&&showAleppo&&unit.aleppoWords!==undefined&&unit.aleppoWords.length>0&&<p className="parallel-translation bhs-witness-hebrew aleppo-hebrew" dir="rtl" lang="he" data-annotation-unit={String(unit.id)} data-annotation-layer="translation" data-annotation-edition="Aleppo">{aleppoWitnessWords(unit.aleppoWords,`aleppo:${String(unit.id)}`)} <small className="dss-designation" dir="ltr">Aleppo</small></p>}{data.corpusId==='bhs'&&showSp&&unit.spText&&<p className="parallel-translation bhs-witness-hebrew sp-hebrew" dir="rtl" lang="he" data-annotation-unit={String(unit.id)} data-annotation-layer="translation" data-annotation-edition="SP">{unit.spWords?.length?witnessWords(unit.spWords,'SP',`sp:${String(unit.id)}`):unit.spText} <small className="dss-designation" dir="ltr">SP</small></p>}{data.corpusId==='bhs'&&(showDss||unit.supplementary?.parallelRow)&&unit.dssWitnesses!==undefined&&unit.dssWitnesses.length>0&&<div className="dss-witnesses">{(expandedDss.has(String(unit.id))?unit.dssWitnesses:unit.dssWitnesses.slice(0,DSS_VISIBLE_WITNESSES)).map((witness,index)=><p className="parallel-translation bhs-witness-hebrew dss-hebrew" dir="rtl" lang="he" key={`${witness.designation}-${index}`} data-annotation-unit={String(unit.id)} data-annotation-layer="translation" data-annotation-edition="DSS">{witness.words?.length?witnessWords(witness.words,'DSS',`dss:${String(unit.id)}:${index}`,witness.designation):dssWitnessText(witness.text)} <small className="dss-designation" dir="ltr">{witness.designation}</small>{index===(expandedDss.has(String(unit.id))?unit.dssWitnesses!.length:Math.min(unit.dssWitnesses!.length,DSS_VISIBLE_WITNESSES))-1&&unit.dssWitnesses!.length>DSS_VISIBLE_WITNESSES&&<button type="button" className="dss-more" onClick={event=>{event.stopPropagation();setExpandedDss(current=>{const next=new Set(current),id=String(unit.id);if(next.has(id))next.delete(id);else next.add(id);return next})}}>{expandedDss.has(String(unit.id))?(language==='ko'?'사본 접기':'Show fewer'):(language==='ko'?`+ 사본 ${unit.dssWitnesses!.length-DSS_VISIBLE_WITNESSES}개 더 보기`:`+ ${unit.dssWitnesses!.length-DSS_VISIBLE_WITNESSES} more manuscripts`)}</button>}</p>)}</div>}{(showDss||unit.supplementary?.parallelRow)&&unit.dssWitnesses!==undefined&&unit.dssWitnesses.length>0&&unit.supplementaryWitnessTranslations?.dss&&<SupplementaryTranslations unit={unit} witness="dss" language={language} visible={visible} showKoreanInEnglishUi={showKoreanInEnglishUi}/>}{data.corpusId==='bhs'&&showTg&&unit.targumVersions?.map((tg,index)=><p className="parallel-translation bhs-witness-hebrew targum-hebrew" dir="rtl" lang="arc" key={`tg:${index}`} data-annotation-unit={String(unit.id)} data-annotation-layer="translation" data-annotation-edition={`Tg:${tg.edition}`}><TargumText text={tg.text} tokens={tg.tokens} language={language} onSelect={selectToken} selectedId={selectedToken?.id}/>{' '}<small className="dss-designation witness-label" dir="ltr" title={tg.edition}>Targum</small></p>)}{(showCatssLxx||unit.supplementary?.workKey==='ps151_lxx')&&unit.catssLxxTokens!==undefined&&unit.catssLxxTokens.length>0&&<p className="parallel-translation catss-lxx-text" dir="ltr" data-annotation-unit={String(unit.id)} data-annotation-layer="correspondence" data-annotation-edition="CATSS-LXX" onContextMenu={event=>{event.preventDefault();event.stopPropagation()}}>{clickableCatssText(unit)}</p>}{(showCatssLxx||unit.supplementary?.workKey==='ps151_lxx')&&unit.catssLxxTokens!==undefined&&unit.catssLxxTokens.length>0&&unit.supplementaryWitnessTranslations?.lxx&&<SupplementaryTranslations unit={unit} witness="lxx" language={language} visible={visible} showKoreanInEnglishUi={showKoreanInEnglishUi}/>}{data.corpusId==='nt'&&showDelitzsch&&unit.delitzsch?.text&&<p className="parallel-translation delitzsch-hebrew" dir="rtl" lang="he" data-annotation-unit={String(unit.id)} data-annotation-layer="translation" data-annotation-edition="Delitzsch">{unit.delitzsch.text}</p>}{data.corpusId!=='ugaritic'&&unit.secondaryText&&<p className="reader-secondary" dir="auto">{unit.secondaryText}</p>}{unit.translation&&!translationColumnPlan.primaryIds.has(String(unit.id))&&(egyptianReader?egyptianTranslationVisible(unit.translationLanguageCode):!nativeTranslatedReader||showAncientEnglish)&&<><p className="reader-translation" lang={unit.translationLanguageCode}>{unit.translation}</p>{!documentLevelCredits&&<TranslationCredit attribution={unit.translationAttribution} license={unit.translationLicense} sourceUrl={unit.translationSourceUrl}/>}</>}{unit.sourceTranslations?.filter(item=>!translationColumnPlan.sourceIds.has(String(unit.id))&&!(language==='en'&&item.languageCode==='ko'&&['extra_biblical','cairo_geniza'].includes(data.corpusId))).filter(item=>egyptianReader?egyptianTranslationVisible(item.languageCode):nativeTranslatedReader?(item.languageCode==='ko'?showAncientKorean&&ancientKoreanAllowed:/^(?:te\.)?en$/i.test(item.languageCode)?showAncientEnglish:true):extraBiblicalReader?(item.languageCode==='ko'?(data.corpusId==='extra_biblical'||showExtraKorean)&&language==='ko':item.languageCode==='en'?(data.corpusId==='extra_biblical'||showExtraEnglish):true):data.corpusId==='ugaritic'?(item.languageCode==='ko'?showUgariticKorean&&mishnahKoreanAllowed:showUgariticEnglish):!extraBiblicalReader&&['dss','dss_extrabiblical'].includes(data.corpusId)?(item.languageCode==='ko'?showDssKorean&&dssKoreanAvailable:item.languageCode==='en'?showDssEnglish:true):data.corpusId!=='mishnah'||(item.languageCode==='ko'?showMishnahKorean&&mishnahKoreanAllowed:showMishnahEnglish)).map(item=><Fragment key={`source-translation-${item.id}`}><p className="parallel-translation external-parallel-translation" dir="auto" lang={item.languageCode==='te.en'?'en':item.languageCode}>{data.corpusId==='egyptian'?item.text.trimStart():<>{data.corpusId!=='ugaritic'&&<small>{item.languageLabel}</small>} {data.corpusId==='dss'?dssTranslationText(item.text):item.text}</>}</p>{!documentLevelCredits&&<TranslationCredit attribution={item.attribution} license={item.license} sourceUrl={item.sourceUrl}/>}</Fragment>)}{showExternalTranslation&&translationsByUnit.get(String(unit.id))?.filter(item=>(!nativeTranslatedReader||(/^(?:te\.)?en$/i.test(item.languageCode)?showAncientEnglish:item.languageCode==='ko'?showAncientKorean&&ancientKoreanAllowed:true))).map(item=><p className="parallel-translation external-parallel-translation" dir="auto" lang={item.languageCode==='te.en'?'en':item.languageCode} key={item.id}><small>{item.languageLabel}</small> {item.text}</p>)}{unit.supplementary&&<SupplementaryTranslations unit={unit} language={language} visible={visible} showKoreanInEnglishUi={showKoreanInEnglishUi}/>}{(language==='ko'||showKoreanInEnglishUi)&&visible.KRV&&unit.parallelTranslations?.KRV&&<p className="parallel-translation parallel-korean" dir="ltr" data-annotation-unit={String(unit.id)} data-annotation-layer="translation" data-annotation-edition="KRV">{unit.parallelTranslations.KRV}</p>}{visible.WEB&&unit.parallelTranslations?.WEB&&<p className="parallel-translation parallel-english" dir="ltr" data-annotation-unit={String(unit.id)} data-annotation-layer="translation" data-annotation-edition="WEB">{unit.parallelTranslations.WEB}</p>}{showOriginal&&libraryScale===undefined&&<div className="reader-token-strip" dir={rtl?'rtl':'auto'}>{unit.tokens.map(item=>{const savedToken=annotationFor(tokenTarget(data.corpusId,item.id));return <span className="annotation-token-wrap" key={String(item.id)}><button className={`word-token ${String(item.id)===String(selectedToken?.id)?'target-token ':''}${savedToken?.highlight?'annotated-token ':''}${savedToken?.note?'annotated-note':''}`} data-highlight-style={savedToken?.highlightStyle} onClick={()=>{setAnnotationMenu(null);setSelectedToken(item)}} onContextMenu={event=>showAnnotationMenu(event,tokenTarget(data.corpusId,item.id))}>{['oracc','cdli'].includes(data.corpusId)?<CuneiformTransliteration text={item.surface}/>:item.surface}</button>{savedToken?.note&&<button type="button" className="annotation-note-trigger" aria-label={`Edit note for ${item.surface}`} onClick={event=>{event.stopPropagation();openNoteEditor(tokenTarget(data.corpusId,item.id),event.currentTarget)}}><NoteIcon/></button>}</span>})}</div>}</div></div>{memoOn&&<MemoMargin unitId={String(unit.id)} note={saved?.note??''} onResizeStart={memoLayout.below?undefined:startMemoResize} edit={memoEdit?.unitId===String(unit.id)?memoEdit.draft:undefined} language={language} onStart={startMemo} onDraft={draft=>setMemoEdit(current=>current&&{...current,draft})} onFinish={finishMemo}/>}</section>}}</ReaderTranslationLayout></main>
    <RangeNoteMarkers reader={readerElement} notes={rangeNotes} onOpen={openNoteEditor} language={language}/>
    {parallelsSupported(data.corpusId)&&<BhsParallels rootRef={readerElement} data={data} paneId={originPaneId} language={language} visibility={visible} reverseReferences={mishnahBhsReferences} mishnahTranslations={{korean:showMishnahKorean,english:showMishnahEnglish}} translationSelection={translationCorpus?{korean:mishnahKoreanAllowed&&visible.KRV,english:visible.WEB}:data.corpusId==='mishnah'?{korean:mishnahKoreanAllowed&&showMishnahKorean,english:showMishnahEnglish}:data.corpusId==='ugaritic'?{korean:mishnahKoreanAllowed&&showUgariticKorean,english:showUgariticEnglish}:extraBiblicalReader?{korean:language==='ko'&&(data.corpusId==='extra_biblical'||showExtraKorean),english:data.corpusId==='extra_biblical'||showExtraEnglish}:['dss','dss_extrabiblical'].includes(data.corpusId)?{korean:dssKoreanAvailable&&showDssKorean,english:showDssEnglish}:nativeTranslatedReader?{korean:ancientKoreanAllowed&&showAncientKorean,english:showAncientEnglish}:undefined} onOpen={()=>{setSelectedToken(null);setSelectedCatssToken(null);setSelectedAlignmentGroupIds([])}} onSplit={onOpenInSplit??onNavigate} onNavigate={onNavigate} onMain={location=>{if(originPaneId==='primary')onNavigate(location);else window.dispatchEvent(new CustomEvent('reader-open-in-main',{detail:location}))}}/>}
    {data.readerPage&&(data.readerPage.offset>0||data.readerPage.nextOffset!==undefined)&&<nav className="reader-navigation" aria-label="Document pages"><button disabled={data.readerPage.previousOffset===undefined} onClick={()=>onNavigate({...data.location,readerOffset:data.readerPage!.previousOffset})}>← Previous page</button><span>Document continues across pages</span><button disabled={data.readerPage.nextOffset===undefined} onClick={()=>onNavigate({...data.location,readerOffset:data.readerPage!.nextOffset})}>Next page →</button></nav>}
    {libraryScale!==undefined&&<ReaderNavigation data={data} language={language} navigationUnit={navigationUnit} onNavigate={navigateFromBar('bottom')} position="bottom"/>}
    <>{linkSource&&<ParallelLinkDialog source={linkSource} language={language} onClose={()=>setLinkSource(null)}/>}{annotationMenu&&<div ref={annotationMenuElement} className="annotation-menu" role="menu" style={{left:annotationMenu.x,top:annotationMenu.y}}><strong>{annotationMenu.target.targetType==='token'?(language==='ko'?'단어':'Word'):annotationMenu.target.targetType==='range'?(language==='ko'?'선택한 텍스트':'Selected text'):isDocumentTarget(annotationMenu.target)?(language==='ko'?'문헌':'Document'):(language==='ko'?'구절':'Passage')}</strong>{annotationMenu.target.targetType!=='passage'&&<div className="annotation-style-options" aria-label={language==='ko'?'하이라이트 색상':'Highlight style'}>{HIGHLIGHT_STYLES.map(style=><button type="button" key={style} className={`annotation-style-${style}`} aria-label={language==='ko'?`${({yellow:'노랑',green:'초록',blue:'파랑',pink:'분홍','red-underline':'빨간 밑줄'} as const)[style]} 하이라이트`:`${style==='red-underline'?'red underline':style} highlight`} aria-pressed={(annotationFor(annotationMenu.target)?.highlightStyle??lastHighlightStyle)===style} onClick={()=>{const target=annotationMenu.target,saved=annotationFor(target);rememberStyle(style);void updateAnnotation(target,true,saved?.note??'',style);setAnnotationMenu(null);window.getSelection()?.removeAllRanges()}}/>)}</div>}<button onClick={()=>{const target=annotationMenu.target,saved=annotationFor(target);void updateAnnotation(target,!saved?.highlight,saved?.note??'',saved?.highlightStyle??lastHighlightStyle);setAnnotationMenu(null);window.getSelection()?.removeAllRanges()}}>{annotationMenu.target.targetType==='passage'?(isPassageBookmark(annotationFor(annotationMenu.target))?(isDocumentTarget(annotationMenu.target)?(language==='ko'?'문헌 북마크 제거':'Remove document bookmark'):(language==='ko'?'북마크 제거':'Remove bookmark')):(isDocumentTarget(annotationMenu.target)?(language==='ko'?'문헌 북마크 추가':'Bookmark this document'):(language==='ko'?'북마크 추가':'Add bookmark'))):annotationFor(annotationMenu.target)?.highlight?(language==='ko'?'하이라이트 제거':'Remove highlight'):(language==='ko'?'하이라이트 추가':'Add highlight')}</button>{annotationMenu.target.targetType==='passage'&&!isDocumentTarget(annotationMenu.target)&&parallelsSupported(data.corpusId)&&!(annotationMenu.unitId&&menuUnitIds(annotationMenu.unitId).length>1)&&<button onClick={()=>{const unitId=(JSON.parse(annotationMenu.target.targetKey) as unknown[])[2],unit=data.units.find(item=>String(item.id)===String(unitId));setAnnotationMenu(null);if(unit)setLinkSource(unitEndpoint(data,unit))}}>{language==='ko'?'평행본문 연결':'Link parallel'}</button>}<button onClick={event=>openNoteEditor(annotationMenu.target,event.currentTarget)}>{annotationFor(annotationMenu.target)?.note?(language==='ko'?'노트 수정':'Edit note'):(language==='ko'?'노트 추가':'Add note')}</button>{annotationFor(annotationMenu.target)?.note&&<button onClick={()=>{const target=annotationMenu.target,saved=annotationFor(target);void updateAnnotation(target,Boolean(saved?.highlight),'');setAnnotationMenu(null)}}>{language==='ko'?'노트 삭제':'Delete note'}</button>}{annotationMenu.unitId&&(()=>{const ids=menuUnitIds(annotationMenu.unitId),many=ids.length>1,ko=language==='ko';return <>
  <button onClick={()=>void copyVerses(ids)}>{many?(biblicalReader?(ko?'절 전체 복사':'Copy all verses'):(ko?'전체 복사':'Copy all')):(biblicalReader?(ko?'절 복사':'Copy verse'):(ko?'복사':'Copy'))}</button>
  <button className="copy-picker-toggle" aria-expanded={Boolean(copyPicker)} onClick={()=>copyPicker?setCopyPicker(null):openCopyPicker(ids)}><span>{ko?'구절 선택 복사':'Copy selected editions'}</span><span className={`copy-picker-caret${copyPicker?' open':''}`} aria-hidden="true"/></button>
  {copyPicker&&<div className="copy-edition-picker" role="group" aria-label={ko?'복사할 본문':'Editions to copy'}>{many&&<div className="copy-grouping" role="group" aria-label={ko?'묶기 방식':'Grouping'}>{(['edition','verse'] as const).map(mode=><button type="button" key={mode} aria-pressed={copyGrouping===mode} onClick={()=>setCopyGrouping(mode)}>{mode==='edition'?(ko?'본문별 묶기':'By edition'):(ko?'구절별 묶기':'By verse')}</button>)}</div>}{many&&<label className="copy-verse-number-option"><input type="checkbox" role="switch" checked={copyVerseNumbers} onChange={event=>setCopyVerseNumbers(event.target.checked)}/><span className="copy-verse-number-switch" aria-hidden="true"/><span className="copy-verse-number-label">{ko?'절 번호 포함':'Include verse numbers'}</span></label>}{many&&<><label className="copy-verse-number-option"><input type="checkbox" role="switch" checked={copyLineBreaks} onChange={event=>setCopyLineBreaks(event.target.checked)}/><span className="copy-verse-number-switch" aria-hidden="true"/><span>{ko?'구절마다 줄바꿈':'Line break per verse'}</span></label></>}<div className="copy-edition-chips">{copyPicker.editions.map(item=>{const on=copyPicker.selected.has(item.key);return <button type="button" key={item.key} className="copy-edition-chip" aria-pressed={on} onClick={()=>{const next=new Set(copyPicker.selected);if(on)next.delete(item.key);else next.add(item.key);setCopyPicker({...copyPicker,selected:next})}}>{item.name}</button>})}</div><button type="button" className="copy-edition-go" disabled={!copyPicker.editions.some(item=>copyPicker.selected.has(item.key))} onClick={copySelectedEditions}>{ko?`선택한 ${copyPicker.editions.filter(item=>copyPicker.selected.has(item.key)).length}개 복사`:`Copy ${copyPicker.editions.filter(item=>copyPicker.selected.has(item.key)).length} selected`}</button></div>}
</>})()}<button onClick={()=>setAnnotationMenu(null)}>{language==='ko'?'닫기':'Close'}</button></div>}</>
    <>{noteEditor&&<div className={`annotation-editor${noteClosing?' annotation-editor-closing':''}`} ref={noteEditorElement} style={{left:noteAnchor.left,top:noteAnchor.top,maxHeight:noteAnchor.maxHeight,transformOrigin:`${noteAnchor.originX}px ${noteAnchor.originY}px`}} role="dialog" aria-label={language==='ko'?'개인 노트':'Personal note'}><h3>{language==='ko'?'개인 노트':'Personal note'}</h3><textarea aria-label={language==='ko'?'노트 내용':'Note text'} value={noteDraft} onChange={event=>setNoteDraft(event.target.value)}/><div><button onClick={closeNoteEditor}>{language==='ko'?'취소':'Cancel'}</button>{annotationFor(noteEditor)?.note&&<button className={`annotation-note-delete${noteDeleteArmed?' armed':''}`} onClick={()=>{if(!noteDeleteArmed){setNoteDeleteArmed(true);return}savePersonalNote(noteEditor,'')}}>{noteDeleteArmed?(language==='ko'?'삭제 확인':'Confirm delete'):(language==='ko'?'삭제':'Delete')}</button>}<button onClick={()=>{savePersonalNote(noteEditor,noteDraft)}}>{language==='ko'?'저장':'Save'}</button></div></div>}</>
    {annotationError&&<p role="alert" className="error-banner">{annotationError}</p>}
    <CollectionSourceNotes notes={data.sourceNotes}/>
    {documentLevelCredits&&<TranslationCredits className="document-translation-credits" credits={data.units.flatMap(unit=>[...(unit.translation?[{attribution:unit.translationAttribution,license:unit.translationLicense,sourceUrl:unit.translationSourceUrl}]:[]),...(unit.sourceTranslations??[])])}/>}
    <>{selectedWitness?.edition==='Aleppo'?<AleppoApparatusPanel word={selectedWitness.word} language={language} sigla={data.aleppoSigla} onClose={()=>setSelectedWitness(null)}/>:selectedWitness?<WordDetailSurface corpusId={selectedWitness.edition==='SP'?'sp':'dss'} className="witness-word-detail"><header><h3>{selectedWitness.edition==='SP'?(language==='ko'?'SP 단어 정보':'SP Word Detail'):(language==='ko'?'DSS 단어 정보':'DSS Word Detail')}</h3><button onClick={()=>setSelectedWitness(null)}>×</button></header><dl>{selectedWitness.designation&&<div><dt>{language==='ko'?'사본':'Manuscript'}</dt><dd dir="ltr">{selectedWitness.designation}</dd></div>}<div><dt>Form</dt><dd lang="he">{selectedWitness.word.dssSigns?<DssWordText signs={selectedWitness.word.dssSigns}/>:selectedWitness.word.text}</dd></div><ManuscriptDetail dssSigns={selectedWitness.word.dssSigns} language={language}/><div><dt>Lemma</dt><dd>{selectedWitness.word.lemma?readerLemmaSearchValue(selectedWitness.edition==='SP'?'sp':'dss',selectedWitness.word.lemma):'—'}</dd></div>{selectedWitness.word.partOfSpeech&&<div><dt>POS</dt><dd>{selectedWitness.word.partOfSpeech}</dd></div>}<DetailMorphology morphology={selectedWitness.word.morphology} partOfSpeech={selectedWitness.word.partOfSpeech}/>{selectedWitness.edition==='SP'&&<SourceAnalysisRows sourceParsing={selectedWitness.word.sourceParsing} sourcePrediction={selectedWitness.word.sourcePrediction} hideDuplicatePrediction/>}<div><dt>Meaning</dt><dd>{selectedWitness.edition==='DSS'?<DssMeaning text={selectedWitness.word.meaning}/>:selectedWitness.word.meaning??'—'}</dd></div></dl><footer><button disabled={!readerFormSearchValue(selectedWitness.edition==='SP'?'sp':'dss',selectedWitness.word.text,selectedWitness.word.searchForm)} onClick={()=>onSearchForPane('surface',readerFormSearchValue(selectedWitness.edition==='SP'?'sp':'dss',selectedWitness.word.text,selectedWitness.word.searchForm),originPaneId,selectedWitness.edition==='SP'?'sp':'dss')}>Search this form</button>{selectedWitness.word.lemma?.trim()&&<button onClick={()=>onSearchForPane('lemma',readerLemmaSearchValue(selectedWitness.edition==='SP'?'sp':'dss',selectedWitness.word.lemma!),originPaneId,selectedWitness.edition==='SP'?'sp':'dss')}>Search this lemma</button>}</footer></WordDetailSurface>:selectedCatssToken?<WordDetailSurface corpusId={selectedCatssToken?'lxx':data.corpusId}><header><h3>LXX Word Detail</h3><button onClick={()=>{setSelectedCatssToken(null);setSelectedToken(null);setSelectedAlignmentGroupIds([])}}>×</button></header><dl><div><dt>Form</dt><dd dir="ltr">{selectedCatssToken.surface}</dd></div>{selectedCatssToken.lxxPlus&&<div><dt>LXX plus</dt><dd>No equivalent in the MT</dd></div>}<CatssNoteRows notes={selectedCatssToken.notes} currentBook={data.location.book} onOpen={openCatssReference} language={language}/>{selectedCatssToken.lemma&&<div><dt>Lemma</dt><dd dir="ltr">{selectedCatssToken.lemma}</dd></div>}{selectedCatssToken.partOfSpeech&&<div><dt>POS</dt><dd>{selectedCatssToken.partOfSpeech}</dd></div>}<DetailMorphology morphology={selectedCatssToken.morphology} partOfSpeech={selectedCatssToken.partOfSpeech}/>{selectedCatssToken.relationType&&selectedCatssToken.relationType!=='aligned'&&<div><dt>Relation</dt><dd>{selectedCatssToken.relationType}</dd></div>}{selectedCatssToken.meaning&&<div><dt>Meaning</dt><dd>{selectedCatssToken.meaning}</dd></div>}</dl>{selectedCatssToken.canonicalWordId?<GreekWordDetail corpus="lxx" tokenId={selectedCatssToken.canonicalWordId} language={language} onOpen={onOpenInSplit??onNavigate}/>:!selectedCatssToken.placeholder?<GreekWordDetail corpus="lxx" form={selectedCatssToken.surface} language={language} onOpen={onOpenInSplit??onNavigate}/>:null}<section className="correspondence-detail"><h4>MT Correspondence</h4>{selectedCatssMt.length?selectedCatssMt.map(item=><div key={String(item.id)}><span dir="rtl">{item.surface}</span>{item.lemma&&<small> · {item.lemma}</small>}</div>):<p className="muted">No canonical MT counterpart for this CATSS member.</p>}</section>{!selectedCatssToken.placeholder&&selectedCatssToken.surface.trim()&&selectedCatssToken.surface!=='—'&&<footer><button onClick={()=>onSearchForPane('surface',selectedCatssToken.surface,originPaneId,'lxx')}>Search this form</button>{selectedCatssToken.lemma?.trim()&&<button onClick={()=>onSearchForPane('lemma',selectedCatssToken.lemma!,originPaneId,'lxx')}>Search this lemma</button>}</footer>}</WordDetailSurface>:selectedToken&&<WordDetailSurface corpusId={selectedTokenCorpus}><header><h3>{language==='ko'?'단어 정보':'Word Detail'}</h3><button onClick={()=>{setSelectedToken(null);setSelectedAlignmentGroupIds([])}}>×</button></header><dl><div><dt>Form</dt><dd>{selectedToken.dssSigns?<DssWordText signs={selectedToken.dssSigns}/>:selectedToken.ugSigns?<UgariticWordText signs={selectedToken.ugSigns}/>:wordDetailForm(selectedTokenCorpus,selectedToken.surface)}</dd></div><ManuscriptDetail dssSigns={selectedToken.dssSigns} targumMarks={selectedToken.targumMarks} ugSigns={selectedToken.ugSigns} egyptianTeiRawXml={selectedToken.egyptianTeiRawXml} language={language}/>{selectedToken.sourceTextMarks?.map(mark=><div key={mark.id}><dt>{mark.title}</dt><dd dir="auto">{mark.text}{Object.entries(mark.attributes).map(([key,value])=>` · ${key}: ${value}`).join('')}</dd></div>)}{selectedToken.ugAnalysis&&<UgariticAnalysisDetail analysis={selectedToken.ugAnalysis} language={language}/>}{selectedToken.ntDiscourse&&<NtDiscourseRows discourse={selectedToken.ntDiscourse} language={language} onNavigate={goToWord}/>}{!['bhs','aleppo','lxx','nt','sp','targum','syriac','dss','dss_extrabiblical','cairo_geniza','extra_biblical','ugaritic'].includes(data.corpusId)&&selectedToken.normalized&&<div><dt>Normalized form</dt><dd>{selectedToken.normalized}</dd></div>}{selectedToken.scriptForm&&<div><dt>Ugaritic Script</dt><dd className="ugaritic-script">{selectedToken.scriptForm}</dd></div>}{(lemmaSearch||selectedToken.lemma)&&<div><dt>Lemma</dt><dd dir="auto">{selectedToken.lemma?readerLemmaSearchValue(selectedTokenCorpus,selectedToken.lemma):'—'}</dd></div>}{selectedToken.partOfSpeech&&<div><dt>POS</dt><dd>{selectedToken.partOfSpeech}</dd></div>}{selectedToken.root&&<div><dt>Root</dt><dd dir="ltr">{selectedToken.root}</dd></div>}<DetailMorphology morphology={selectedToken.morphology} partOfSpeech={selectedToken.partOfSpeech}/>{selectedToken.analysisSource&&<div><dt>Analysis source</dt><dd>{selectedToken.analysisSource}</dd></div>}{selectedToken.structuralMarkers&&<div><dt>Structural markers</dt><dd>{selectedToken.structuralMarkers}</dd></div>}<SourceAnalysisRows sourceParsing={selectedToken.sourceParsing} sourcePrediction={selectedToken.sourcePrediction} hideDuplicatePrediction={data.corpusId==='sp'}/>{corpusById(data.corpusId)?.capabilities.glossSearch&&<div><dt>Meaning</dt><dd dir="auto">{(data.corpusId==='dss'||data.corpusId==='dss_extrabiblical')?<DssMeaning text={selectedToken.meaning}/>:selectedToken.meaning??'—'}</dd></div>}</dl>{selectedToken.apparatus!==undefined&&selectedToken.apparatus.length>0&&<AleppoApparatusContent word={{text:selectedToken.surface,after:'',apparatus:selectedToken.apparatus}} language={language} sigla={data.aleppoSigla}/>} {selectedToken.catssNotes!==undefined&&selectedToken.catssNotes.length>0&&<dl><CatssNoteRows notes={selectedToken.catssNotes} currentBook={data.location.book} onOpen={openCatssReference} language={language}/></dl>}{selectedToken.ugAnalysis&&<UgariticDulatSection analysis={selectedToken.ugAnalysis} meaning={selectedToken.meaning}/>}{(data.corpusId==='lxx'||data.corpusId==='nt')&&<GreekWordDetail corpus={data.corpusId} tokenId={selectedToken.id} language={language} onOpen={onOpenInSplit??onNavigate}/>} {selectedTokenCorpus==='bhs'&&!isBhsAramaicWordId(selectedToken.id)&&<BdbWordDetailSection token={selectedToken} bdbAvailable={data.metadata.bdbAvailable as boolean|undefined} onOpenInSplit={onOpenInSplit}/>} {(data.corpusId!=='bhs'||showCatssLxx)&&(selectedToken.lxxCorrespondence?.length?<section className="correspondence-detail"><h4>LXX Correspondence</h4>{selectedToken.lxxCorrespondence.map(item=><p className="lxx-correspondence-summary" key={`${item.wordId}:${item.surface}`}><strong>{item.surface}</strong>{item.lemma&&<span> · {item.lemma}</span>}{(item.partOfSpeech||item.morphology)&&<span> · <MorphologyText value={lxxCorrespondenceAnalysis(item.partOfSpeech,item.morphology)}/></span>}{item.meaning&&<span> · {item.meaning}</span>}</p>)}</section>:selectedToken.alignmentRelations?.length?<section className="correspondence-detail"><h4>LXX Correspondence</h4>{(()=>{const linked=data.units.flatMap(unit=>unit.catssLxxTokens??[]).filter(item=>selectedAlignmentGroupIds.includes(item.alignmentGroupId)&&item.surface&&item.surface!=='—');return linked.length?linked.map(item=><p className="lxx-correspondence-summary" key={`${item.id}:${item.memberId}`}><strong>{item.surface}</strong>{item.lemma&&<span> · {item.lemma}</span>}{(item.partOfSpeech||item.morphology)&&<span> · <MorphologyText value={lxxCorrespondenceAnalysis(item.partOfSpeech,item.morphology)}/></span>}{item.meaning&&<span> · {item.meaning}</span>}</p>):<p className="muted">CATSS correspondence exists, but canonical LXX lexical analysis is unavailable for this member.</p>})()}</section>:null)}{selectedToken.mtCorrespondence?.length?<section className="correspondence-detail"><h4>MT Correspondence</h4>{selectedToken.mtCorrespondence.map(item=><div key={`${item.bhsWordId??'unknown'}:${item.surface??''}`}><span>{item.surface??'—'}</span>{item.lemma&&<small> · {item.lemma}</small>}{item.relationType&&item.relationType!=='aligned'&&<small> · {item.relationType}</small>}</div>)}</section>:null}{(selectedToken.analysisStatus==='multiple_candidates'||(data.corpusId==='targum'&&selectedToken.candidateAnalyses?.some(candidate=>candidate.lemma||candidate.meaning||candidate.morphology||candidate.partOfSpeech)))&&selectedToken.candidateAnalyses?.length?<details><summary>Candidate analyses ({selectedToken.candidateAnalyses.length})</summary>{selectedToken.candidateAnalyses.map((candidate,index)=><div key={candidate.id??index}><strong>Candidate {candidate.rank??index+1}</strong><div>{[candidate.lemma,candidate.root,candidate.meaning,candidate.morphology?<MorphologyText value={candidate.morphology}/>:undefined,candidate.partOfSpeech,candidate.source].filter(Boolean).map((value,index)=><span key={index}>{index>0?' · ':''}{value}</span>)}</div></div>)}</details>:null}<footer><button disabled={!readerFormSearchValue(selectedTokenCorpus,selectedToken.surface,selectedToken.normalized)} onClick={()=>onSearch('surface',selectedToken.surface)}>Search this form</button>{lemmaSearch&&selectedToken.lemma&&<button onClick={()=>onSearch('lemma',selectedToken.lemma!)}>Search this lemma</button>}{selectedTokenCorpus==='targum'&&!selectedToken.lemma?.trim()&&selectedToken.root?.trim()&&<button onClick={()=>onSearch('root',selectedToken.root!)}>Search this root</button>}</footer></WordDetailSurface>}</>
  </section>
}

// All-corpora finder: biblical witnesses list books only; others (Targum, DSS…) keep their document name inline.
const ALL_CORPORA_NO_SUBTITLE=new Set<CorpusId>(['sp','aleppo','bhs','lxx','nt'])
const finderPlaceholder=(id:CorpusId)=>({bhs:'Book, chapter, or verse (e.g. Gen 1:2)',bdb:'Hebrew headword (e.g. כפר)',lsj:'Greek headword (e.g. λόγος)',dss:'Document (e.g. 1QS)',dss_extrabiblical:'Document (e.g. Ajrud)',cairo_geniza:'Shelfmark or PGPID',extra_biblical:'Inscription ID or document',sp:'Book or reference (e.g. Genesis 1:1)',aleppo:'Book or reference (e.g. Psalms 1:1)',targum:'Witness, book, or reference',syriac:'Work, book, or reference',mishnah:'Tractate (e.g. Berakhot)',ugaritic:'KTU number (e.g. 1.10)',oracc:'ORACC ID or designation (e.g. Q003230)',cdli:'P-ID, museum number, or designation',hittite:'CTH or document identifier',egyptian:'Document ID or title',lxx:'Book, chapter, or verse (e.g. Gen 1:2)',nt:'Book, chapter, or verse (e.g. John 3:16)',classical_greek:'Author or work'}[id])

const finderMode=(corpus:CorpusId,value:string)=>corpus==='oracc'?(/^[PQX]\d*$/i.test(value)?'identifier':'project_package'):corpus
const bibleLibraryCorpora=new Set<CorpusId>(['bhs','aleppo','lxx','nt','sp','targum','syriac','dss'])
const displayLibraryLabel=(corpus:CorpusId,value:string,language:UiLanguage)=>['cairo_geniza','extra_biblical','dss_extrabiblical'].includes(corpus)?collectionCatalogLabel(value,language):corpus==='dss'&&language==='ko'?({'Biblical Corpus':'성경 코퍼스','Sectarian':'종파 문헌'} as Record<string,string>)[value]??localizeBibleLabel(value,language):corpus==='classical_greek'&&language==='ko'?({'Archaic period':'고졸기','Classical period':'고전기','Hellenistic period':'헬레니즘 시대','Roman period':'로마 시대','Late Antiquity':'후기 고대','Byzantine period':'비잔틴 시대','Date unknown':'시대 미상','Comedy':'희극','Essays':'산문·수필','Letters':'서간','Narrative':'서사·산문','Oratory':'수사·연설','Philosophy':'철학','Poetry':'시','Religion':'종교 문헌','Technical':'기술·전문 문헌','Tragedy':'비극','Unclassified':'장르 미분류'} as Record<string,string>)[value]??value:bibleLibraryCorpora.has(corpus)?localizeBibleLabel(value,language):value


/** Quick navigation stays in the current corpus, except BHS ⇄ Greek NT: an OT reference typed in NT opens BHS and an NT reference typed in BHS opens NT. No other corpus ever switches. */
export function quickNavigationCorpus(current:CorpusId,value:string,available:CorpusId[]):CorpusId{
  if(current!=='bhs'&&current!=='nt')return current
  const parsed=parseBiblicalReference(value)
  if(!parsed||parsed.chapter===undefined)return current
  const testament=biblicalTestament(parsed.book),target:CorpusId|undefined=testament==='nt'?'nt':testament==='ot'?'bhs':undefined
  return target&&target!==current&&available.includes(target)?target:current
}
async function quickReaderTarget(reader:DocumentReaderData,input:string,available:CorpusId[]){
  const value=resolveBibleBookName(input.trim())?`${input.trim()} 1:1`:input
  const corpusId=quickNavigationCorpus(reader.corpusId,value,available),switching=corpusId!==reader.corpusId
  const found=await window.ancientSources.browseLibrary({corpusId,query:value,...(switching?{}:{currentLocation:reader.location}),page:1,pageSize:30})
  const targets=found.entries.filter(entry=>entry.location?.corpusId===corpusId),requested=(corpusId==='ugaritic'?'KTU '+value.replace(/^KTU\s*/i,''):value).normalize('NFC').trim().toLocaleLowerCase('en')
  return targets.find(entry=>entry.label.normalize('NFC').toLocaleLowerCase('en')===requested)?.location??(targets.length===1?targets[0].location:undefined)
}
/** The Library catalog a Reader document belongs to: its own corpus, or the catalog that lists it (ORACC Ugaritic texts in Ugarit). */
export const catalogCorpusOf=(data:DocumentReaderData):CorpusId=>data.location?.catalogCorpus??data.corpusId
export function sameLibraryCorpusIdentity(catalogCorpus:CorpusId,readerCorpus:CorpusId):boolean{
  if(catalogCorpus==='extra_biblical'&&readerCorpus==='dss_extrabiblical')return true
  return catalogCorpus===readerCorpus||((catalogCorpus==='dss'||catalogCorpus==='dss_extrabiblical')&&(readerCorpus==='dss'||readerCorpus==='dss_extrabiblical'))
}
export function Library({researchRoot='',activeReader=true,catalogView='book',onCatalogViewChange,statuses,language,onLexicalSearch,onOpenInSplit,paneId='primary',translationVisibility,onTranslationVisibilityChange,externalTranslationVisible,onExternalTranslationVisibleChange,fontScale=100,onFontScaleChange,readingWidth=LIBRARY_READING_WIDTH_DEFAULT,onReadingWidthChange,pendingDocument,onDocumentConsumed}:{researchRoot?:string;activeReader?:boolean;catalogView?:'book'|'list';onCatalogViewChange?:(view:'book'|'list')=>void;statuses:CorpusStatus[];language:UiLanguage;onLexicalSearch(paneId:PaneId,corpusId:CorpusId,field:'surface'|'lemma'|'root',value:string):void;onOpenInSplit?(location:DocumentLocation,remember?:boolean):void;paneId?:PaneId;translationVisibility?:AppSettings['reader']['translationVisibility'];onTranslationVisibilityChange?:(corpus:'bhs'|'nt',value:{KRV:boolean;WEB:boolean})=>void;externalTranslationVisible?:boolean;onExternalTranslationVisibleChange?:(value:boolean)=>void;fontScale?:LibraryFontScale;onFontScaleChange?:(value:LibraryFontScale)=>void;readingWidth?:number;onReadingWidthChange?:(value:number)=>void;pendingDocument?:{id:string;location:DocumentLocation;remember?:boolean}|null;onDocumentConsumed?(id:string):void}){
  const libraryTab=useContext(WorkspaceTabContext)
  type BrowseFrame={request:LibraryBrowseRequest;result?:LibraryBrowseResult;label:string}
  type FinderEntry={corpusId:CorpusId;entry:LibraryEntry}
  const [corpus,setCorpus]=useState<CorpusId|null>(null),[finderScope,setFinderScope]=useState<CorpusId|''>(''),[notesView,setNotesView]=useState(false),[suggestionsHidden,setSuggestionsHidden]=useState(false)
  const [history,setHistory]=useState<BrowseFrame[]>([]),[reader,setReader]=useState<DocumentReaderData|null>(null),[readerBackStack,setReaderBackStack]=useState<DocumentReaderData[]>([]),[readerForwardStack,setReaderForwardStack]=useState<DocumentReaderData[]>([])
  // Only the visible, focused Reader contributes an exit entry. Navigating or closing a tab does not.
  useLayoutEffect(()=>{
    if(!reader||!activeReader||!libraryTab.active)return
    const save=()=>rememberDocument(researchRoot,reader)
    window.addEventListener('pagehide',save)
    return ()=>window.removeEventListener('pagehide',save)
  },[reader,activeReader,libraryTab.active,researchRoot])
  const [query,setQuery]=useState(''),[suggestions,setSuggestions]=useState<FinderEntry[]>([]),[activeSuggestion,setActiveSuggestion]=useState<number|null>(null)
  const [loading,setLoading]=useState(false),[finding,setFinding]=useState(false),[error,setError]=useState('')
  const [revision,setRevision]=useState(0)
  const [libraryFilters,setLibraryFilters]=useState({language:'',period:''}),[finderPaletteCloseSignal,setFinderPaletteCloseSignal]=useState(0)
  const root=useRef<HTMLDivElement>(null),finderInput=useRef<HTMLInputElement>(null),navigationRequest=useRef(0),finderRequest=useRef(0)
  const finderCache=useRef(new Map<string,LibraryEntry[]>()),scrollPositions=useRef(new Map<string,number>()),finderDebounce=useRef<number|undefined>(undefined),finderPaletteTyping=useRef(false)
  const availableLibrary=LIBRARY_CORPORA.filter(def=>statuses.some(item=>item.id===def.id&&item.state==='available'))
  // the Library picker hides merged CDLI; the finder still searches it together with ORACC
  const offeredLibrary=availableLibrary.filter(def=>offeredCorpus(def.id))
  const availabilityKey=statuses.map(item=>item.id+':'+item.state).join('|')
  const current=history.at(-1)
  const collectionViews=useRef<Partial<Record<CorpusId,'collection'|'genre'>>>({})
  // [구절 검색]: Korean/English translation search of the open corpus, optionally narrowed to the open book/chapter.
  const [verseSearchOpen,setVerseSearchOpen]=useState(false)
  // the search toggle closes whenever the Library moves (into a book, back out, into a Reader)
  useEffect(()=>{setVerseSearchOpen(false)},[current,reader,corpus])
  const verseSearchCorpus=corpus&&(VERSE_SEARCH_CORPORA as readonly string[]).includes(corpus)?corpus as VerseSearchCorpus:null
  // Only the place the catalog is showing narrows the search: the open book (BHS/NT) or tractate (Mishnah); it is then the default.
  const verseSearchScopes=():VerseSearchScope[]=>{
    const parent=verseSearchCorpus&&current?.request.corpusId===verseSearchCorpus?current.request.parent:undefined
    return verseSearchCorpus?catalogVerseSearchScopes(verseSearchCorpus,parent,language):[]
  }
  const onExternalTranslationVisibilityChange=onExternalTranslationVisibleChange
  const scrollKey=()=>current?JSON.stringify(current.request):'catalog'
  const rememberScroll=()=>{const owner=root.current?.closest<HTMLElement>('.workspace-pane-scroll');if(owner&&!reader)scrollPositions.current.set(scrollKey(),owner.scrollTop)}
  const cancelNavigation=()=>{navigationRequest.current++;finderRequest.current++;setLoading(false);setFinding(false)}
  const rootExitTimer=useRef<ReturnType<typeof setTimeout>|null>(null)
  const [exitingToRoot,setExitingToRoot]=useState(false)
  useEffect(()=>()=>{if(rootExitTimer.current)clearTimeout(rootExitTimer.current)},[])
  useEffect(()=>()=>{navigationRequest.current++;finderRequest.current++},[])
  useEffect(()=>{
    finderCache.current.clear();cancelNavigation();setSuggestions([])
    if(corpus&&!availableLibrary.some(item=>item.id===corpus)){setCorpus(null);setHistory([]);setReader(null);setReaderBackStack([]);setReaderForwardStack([])}
    // Checking/initial empty statuses are not evidence that the default scope is unavailable.
    if(finderScope&&statuses.some(item=>item.id===finderScope&&(item.state==='missing'||item.state==='invalid')))setFinderScope(availableLibrary.some(item=>item.id==='bhs')?'bhs':'')
  },[availabilityKey])
  useLayoutEffect(()=>{
    if(!root.current||root.current.closest('[hidden]'))return
    const owner=root.current.closest<HTMLElement>('.workspace-pane-scroll')
    if(owner&&!reader)owner.scrollTop=scrollPositions.current.get(scrollKey())??0
    if(revision)root.current.querySelector<HTMLElement>('.library-navigation-surface h2')?.focus({preventScroll:true})
  },[revision])
  const showSurface=(commit:()=>void)=>{commit();setRevision(value=>value+1)}
  const begin=()=>{cancelNavigation();rememberScroll();setError('');setSuggestions([]);setLoading(true);return navigationRequest.current}
  const load=async(request:LibraryBrowseRequest,label:string,mode:'push'|'replace'|'root'|'finder'='push',at?:number,switchCollectionView=false)=>{
    const id=begin()
    try{
      const found=await window.ancientSources.browseLibrary(request)
      if(id!==navigationRequest.current)return
      const frame={request,result:found,label}
      if(request.corpusId==='cairo_geniza'||request.corpusId==='extra_biblical')collectionViews.current[request.corpusId]=request.parent?.catalogView==='genre'?'genre':'collection'
      const commit=()=>{
        setCorpus(request.corpusId);setFinderScope(request.corpusId);setReader(null);setReaderBackStack([]);setReaderForwardStack([]);setQuery('')
        setHistory(items=>switchCollectionView&&request.parent?.language?[
          {request:{corpusId:request.corpusId,level:'root',parent:{catalogView:request.parent.catalogView}},label:corpusById(request.corpusId)?.label??request.corpusId},
          frame
        ]:at!==undefined?[...items.slice(0,at),frame]:mode==='root'?[frame]:mode==='replace'?[...items.slice(0,-1),frame]:mode==='finder'?
          [...(items[0]?.request.corpusId===request.corpusId&&items[0]?.request.level==='root'?[items[0]]:[{request:{corpusId:request.corpusId,level:'root'},label:corpusById(request.corpusId)?.label??request.corpusId}]),frame]:[...items,frame])
      }
      // A page change is a new surface (starts at the top, previous page's scroll is remembered); other in-place replacements keep the scroll.
      const pageChanged=mode==='replace'&&(request.page??1)!==(current?.request.page??1)
      if(switchCollectionView){
        const owner=root.current?.closest<HTMLElement>('.workspace-pane-scroll')
        if(owner)scrollPositions.current.set(JSON.stringify(request),owner.scrollTop)
      }
      if(mode==='replace'&&!pageChanged){commit();return}
      showSurface(commit)
    }catch(e){if(id===navigationRequest.current)setError(e instanceof Error?e.message:String(e))}
    finally{if(id===navigationRequest.current)setLoading(false)}
  }
  const changeCollectionView=(view:'collection'|'genre')=>{
    if(corpus!=='cairo_geniza'&&corpus!=='extra_biblical')return
    const parent=current?.request.corpusId===corpus?current.request.parent:undefined
    const activeView=parent?.catalogView==='genre'?'genre':'collection'
    if(view===activeView)return
    const languageKey=parent?.language
    const sharedLanguage=languageKey==='he'||languageKey==='arc'||(corpus==='extra_biblical'&&languageKey==='grc')
    const label=corpusById(corpus)?.label??corpus
    if(!sharedLanguage){
      void load({corpusId:corpus,level:'root',parent:{catalogView:view},page:1,pageSize:50},label,'root',undefined,true)
      return
    }
    const level=view==='collection'?'collections':'genres'
    const languageLabel=history.find(frame=>frame.request.parent?.language===languageKey)?.label??label
    void load({corpusId:corpus,level,parent:{catalogView:view,language:languageKey},page:1,pageSize:50},languageLabel,'root',undefined,true)
  }
  const chooseCorpus=(id:CorpusId)=>{if(availableLibrary.some(item=>item.id===id))void load({corpusId:id,level:'root',...(collectionViews.current[id]?{parent:{catalogView:collectionViews.current[id]!}}:{}),page:1,pageSize:50},corpusById(id)?.label??id,'root')}
  const backTo=(index:number)=>{
    setNotesView(false)
    cancelNavigation();rememberScroll();setQuery('');setSuggestions([]);setError('')
    const frame=history[index]
    if(frame&&!frame.result){void load(frame.request,frame.label,'root',index);return}
    showSurface(()=>{setReader(null);setReaderBackStack([]);setReaderForwardStack([]);setHistory(items=>items.slice(0,index+1));if(index<0){setCorpus(null);setFinderScope('')}})
  }
  useLayoutEffect(()=>{
    const close=(event:Event)=>{
      const target=(event as CustomEvent<{workspaceId:string;paneId:PaneId}>).detail
      if(!libraryTab.active||target?.workspaceId!==libraryTab.id||target?.paneId!==paneId)return
      if(!reader&&!corpus&&!notesView&&!history.length)return
      event.preventDefault()
      if(rootExitTimer.current)return
      const surface=root.current?.querySelector<HTMLElement>('.library-navigation-surface'),pane=root.current?.closest<HTMLElement>('.workspace-pane-scroll')
      if(surface&&pane){
        const content=surface.getBoundingClientRect(),viewport=pane.getBoundingClientRect()
        const left=Math.max(content.left,viewport.left),right=Math.min(content.right,viewport.right),top=Math.max(content.top,viewport.top),bottom=Math.min(content.bottom,viewport.bottom)
        surface.style.setProperty('--library-exit-origin',`${(left+right)/2-content.left}px ${(top+bottom)/2-content.top}px`)
      }
      setExitingToRoot(true)
      const finish=()=>{rootExitTimer.current=null;backTo(-1);setQuery('');setSuggestions([]);setError('');setRestoreTop(undefined);setExitingToRoot(false)}
      if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)finish()
      else rootExitTimer.current=setTimeout(finish,180)
    }
    window.addEventListener('library-close-reader',close)
    return()=>window.removeEventListener('library-close-reader',close)
  },[reader,corpus,notesView,history,libraryTab.id,libraryTab.active,paneId])
  // Catalog path of a document opened from the finder / quick navigation / links: the breadcrumb shows the folders on the way
  // (Library / DSS / Sectarian / Legal and Halakhic Texts / 4Q398), each reloadable from the breadcrumb. Frames already loaded are kept.
  const trailFor=async(location:DocumentLocation)=>{
    if(typeof window.ancientSources?.libraryTrail!=='function')return null
    try{const frames=await window.ancientSources.libraryTrail(location);return frames.length?frames:null}catch{return null}
  }
  const mergeTrail=(items:BrowseFrame[],frames:Array<{request:LibraryBrowseRequest;label:string}>):BrowseFrame[]=>{
    const same=(a:LibraryBrowseRequest,b:LibraryBrowseRequest)=>a.corpusId===b.corpusId&&(a.level??'root')===(b.level??'root')&&JSON.stringify(a.parent??{})===JSON.stringify(b.parent??{})
    return frames.map((frame,index)=>{const kept=items[index];return kept&&kept.result&&same(kept.request,frame.request)?kept:{request:frame.request,label:frame.label}})
  }
  const fallbackTrail=(items:BrowseFrame[],target:CorpusId):BrowseFrame[]=>items.length&&sameLibraryCorpusIdentity(items[0].request.corpusId,target)?items:[{request:{corpusId:target,level:'root',page:1,pageSize:50},label:corpusById(target)?.label??target}]
  const open=async(entry:LibraryEntry,fromFinder=false)=>{
    if(entry.child){await load(entry.child,entry.label,fromFinder?'finder':'push');return}
    if(!entry.location)return
    const id=begin()
    try{
      prefetchRelationsForLocation(entry.location) // relation rails load alongside the chapter text
      const found=await window.ancientSources.openDocument({corpusId:entry.location.corpusId,location:entry.location})
      if(id!==navigationRequest.current)return
      if(!found.units.length)throw new Error(language==='ko'?'이 위치에 본문이 없습니다.':'No text is available at this location.')
      rememberDocument(researchRoot,found)
      // Aleppo "Differences from BHS" opens BHS but [← Library] must return to that list: keep its path, not the BHS catalog path.
      const fromDifferences=current?.request.level==='differences'||current?.request.level==='difference-readings'
      showSurface(()=>{setRestoreTop(undefined);if(!fromDifferences&&typeof window.ancientSources.libraryTrail==='function'){const catalog=catalogCorpusOf(found);setHistory(items=>fallbackTrail(items,catalog));setCorpus(catalog);setFinderScope(catalog)}setReader(found);setReaderBackStack([]);setReaderForwardStack([]);setQuery('');setSuggestions([])})
      // The text is ready: breadcrumb metadata must not delay the Reader.
      if(!fromDifferences)void trailFor(found.location).then(frames=>{if(id!==navigationRequest.current||!frames)return;setHistory(items=>mergeTrail(items,frames));setCorpus(frames[0].request.corpusId);setFinderScope(frames[0].request.corpusId)})
    }catch(e){if(id===navigationRequest.current)setError(e instanceof Error?e.message:String(e))}
    finally{if(id===navigationRequest.current)setLoading(false)}
  }
  const navigate=async(location:DocumentLocation,remember=false)=>{
    const id=begin(),previous=reader
    try{
      prefetchRelationsForLocation(location)
      let found = await window.ancientSources.openDocument({corpusId:location.corpusId,location})
      const greek = location.correspondingGreek
      if (greek && id === navigationRequest.current) {
        const available = found.units.some(unit=>unit.catssLxxTokens?.some(token=>token.canonicalWordId === Number(greek.tokenId)))
        if (available) {
          found = {...found,location:{...found.location,correspondingGreek:greek}}
        } else {
          location = greek
          found = await window.ancientSources.openDocument({corpusId:'lxx',location})
        }
      }
      if(id!==navigationRequest.current||!found.units.length)return false
      if(remember)rememberDocument(researchRoot,found)
      if(previous){const pane=paneScroll();if(pane)readerScroll.current.set(previous,pane.scrollTop);setReaderBackStack(items=>[...items,previous]);setReaderForwardStack([])}
      setRestoreTop(undefined)
      // IPC returns canonical identities and need not echo transient UI intent.
      // Keep Search's selection intent here, on the shared Library Reader host.
      setReader(location.selectToken===undefined?found:{...found,location:{...found.location,selectToken:location.selectToken}})
      if(typeof window.ancientSources.libraryTrail==='function'){const catalog=catalogCorpusOf(found);setHistory(items=>fallbackTrail(items,catalog));setCorpus(catalog);setFinderScope(catalog)}
      void trailFor(found.location).then(frames=>{if(id!==navigationRequest.current||!frames)return;setHistory(items=>mergeTrail(items,frames));setCorpus(frames[0].request.corpusId);setFinderScope(frames[0].request.corpusId)})
      return true
    }catch(e){if(id===navigationRequest.current)setError(String(e));return false}
    finally{if(id===navigationRequest.current)setLoading(false)}
  }
  const scopedQuery=(id:CorpusId,value:string)=>{
    const book=reader?.corpusId===id?reader.location.book:current?.request.corpusId===id?current.request.parent?.bookLabel??current.request.parent?.book:undefined
    return bibleLibraryCorpora.has(id)&&book&&/^\d+(?::\d+)?$/.test(value)?String(book)+' '+value:value
  }
  const quickNavigate=async(input:string)=>{
    if(!reader)return false
    const id=++navigationRequest.current,target=await quickReaderTarget(reader,input,availableLibrary.map(item=>item.id))
    if(id!==navigationRequest.current)return false
    return target?navigate({...target,selectToken:false}):false
  }
  useEffect(()=>{
    if(!pendingDocument)return
    void navigate(pendingDocument.location,pendingDocument.remember).finally(()=>onDocumentConsumed?.(pendingDocument.id))
  },[pendingDocument?.id])
  const closeReader=()=>{
    cancelNavigation()
    // After a BHS ⇄ NT quick-navigation switch the Library returns to the catalog of the corpus being read.
    // A document opened from Aleppo's Differences from BHS list returns to that list.
    if(reader&&corpus&&!sameLibraryCorpusIdentity(corpus,catalogCorpusOf(reader))&&current?.request.level!=='differences'&&current?.request.level!=='difference-readings'){void load({corpusId:reader.corpusId,level:'root',page:1,pageSize:50},corpusById(reader.corpusId)?.label??reader.corpusId,'root');return}
    // A catalog path built from quick navigation/links has frames that were never loaded: load the level being returned to.
    const last=history.length-1
    if(reader&&last>=0&&!history[last].result){void load(history[last].request,history[last].label,'root',last);return}
    showSurface(()=>{setReader(null);setReaderBackStack([]);setReaderForwardStack([]);setFinderScope(corpus??'')})
  }
  const readerScroll=useRef(new WeakMap<DocumentReaderData,number>()),[restoreTop,setRestoreTop]=useState<number|undefined>(undefined)
  const paneScroll=()=>root.current?.closest<HTMLElement>('.workspace-pane-scroll')??null
  const leaveReader=(target:DocumentReaderData)=>{const pane=paneScroll();if(reader&&pane)readerScroll.current.set(reader,pane.scrollTop);setRestoreTop(readerScroll.current.get(target))}
  const previousDocument=()=>{
    cancelNavigation()
    const previous=readerBackStack.at(-1)
    if(previous){leaveReader(previous);const here=reader;setReaderBackStack(items=>items.slice(0,-1));if(here)setReaderForwardStack(items=>[...items,here]);setReader(previous)}
  }
  // 다시 가기: return to the document that [이전 문헌] left.
  const forwardDocument=()=>{
    cancelNavigation()
    const next=readerForwardStack.at(-1)
    if(next){leaveReader(next);const here=reader;setReaderForwardStack(items=>items.slice(0,-1));if(here)setReaderBackStack(items=>[...items,here]);setReader(next)}
  }
  const runFinder=async(raw=query,openFirst=false)=>{
    const value=raw.trim()
    if(!value)return
    if(openFirst){window.clearTimeout(finderDebounce.current);cancelNavigation();setFinderPaletteCloseSignal(value=>value+1)}
    const parsedBible=parseBiblicalReference(value)
    const preferBhs=openFirst&&!finderScope&&parsedBible&&biblicalTestament(parsedBible.book)==='ot'&&availableLibrary.some(item=>item.id==='bhs')
    const id=++finderRequest.current,scope:CorpusId[]=preferBhs?['bhs']:finderScope?withMergedCorpora([finderScope]):availableLibrary.map(item=>item.id)
    setFinding(true);setError('')
    try{
      const found:FinderEntry[][]=Array(scope.length),failures:string[]=[]
      let cursor=0
      const publishPartial=()=>{if(!openFirst&&id===finderRequest.current){setSuggestions(found.flat().filter(Boolean));setActiveSuggestion(null)}}
      // Bound catalog fan-out; each corpus keeps its own existing finder grammar.
      await Promise.all(Array.from({length:Math.min(3,scope.length)},async()=>{
        while(cursor<scope.length){
          const index=cursor++,corpusId=scope[index]
          if(id!==finderRequest.current)return
          const inDifferences=corpusId==='aleppo'&&current?.request.corpusId==='aleppo'&&current.request.level==='differences'
          const lookup=scopedQuery(corpusId,value),key=corpusId+':'+(inDifferences?'differences':finderMode(corpusId,lookup))+':'+lookup.normalize('NFC').toLocaleLowerCase()
          try{
            let entries=finderCache.current.get(key)
            if(!entries){
              entries=(await window.ancientSources.browseLibrary({corpusId,query:lookup,...(inDifferences?{level:'differences',parent:current!.request.parent}:{}),page:1,pageSize:30})).entries.slice(0,30)
              if(id!==finderRequest.current)return
              if(finderCache.current.size>=100)finderCache.current.delete(finderCache.current.keys().next().value!)
              finderCache.current.set(key,entries)
            }
            found[index]=entries.slice(0,finderScope?30:3).map(entry=>({corpusId,entry}))
            publishPartial()
          }catch(e){failures.push(corpusById(corpusId)?.label??String(e));found[index]=[]}
        }
      }))
      if(id!==finderRequest.current)return
      const entries=found.flat().filter(Boolean)
      setSuggestions(entries);setActiveSuggestion(null)
      if(failures.length)setError((language==='ko'?'검색하지 못한 코퍼스: ':'Could not search: ')+failures.join(', '))
      const exact=entries.filter(item=>item.entry.label.normalize('NFC').toLocaleLowerCase()===value.normalize('NFC').toLocaleLowerCase())
      const bhsBibleTarget=preferBhs?entries.find(item=>item.corpusId==='bhs'):undefined
      if(openFirst&&bhsBibleTarget)void open(bhsBibleTarget.entry,true)
      else if(openFirst&&entries.length&&(finderScope||entries.length===1||exact.length===1)){
        const target=exact.length===1?exact[0]:entries[0];void open(target.entry,true)
      }else if(openFirst&&!entries.length&&!failures.length)setError(language==='ko'?'일치하는 문헌이 없습니다.':'No matching text.')
    }finally{if(id===finderRequest.current)setFinding(false)}
  }
  // Clicking outside the finder hides the suggestion list; focusing/clicking the input shows it again.
  useEffect(()=>{
    if(!suggestions.length||suggestionsHidden)return
    const close=(event:globalThis.MouseEvent)=>{if(!(event.target instanceof Element)||!event.target.closest('.library-finder-controls,.library-suggestions,.finder-open-split,.special-character-palette'))setSuggestionsHidden(true)}
    document.addEventListener('mousedown',close);return()=>document.removeEventListener('mousedown',close)
  },[suggestions.length,suggestionsHidden])
  useEffect(()=>{
    finderRequest.current++;setSuggestions([]);setActiveSuggestion(null);setFinding(false)
    const value=query.trim()
    if(!value)return
    // Palette input defers suggestions until Enter so the list does not cover the palette.
    if(finderPaletteTyping.current)return
    setSuggestionsHidden(false)
    const timer=window.setTimeout(()=>void runFinder(value),220);finderDebounce.current=timer
    return()=>window.clearTimeout(timer)
  },[query,finderScope])
  const selectSuggestion=()=>finderPaletteTyping.current&&finderScope&&query.trim()?(finderPaletteTyping.current=false,setFinderPaletteCloseSignal(value=>value+1),void runFinder(query.trim())):activeSuggestion!==null&&suggestions[activeSuggestion]?void open(suggestions[activeSuggestion].entry,true):void runFinder(query,true)
  const splitSuggestion=suggestions[activeSuggestion??0]?.entry.location
  // An external request enters Reader directly; do not paint the Library root while its IPC is pending.
  const enteringReader=Boolean(pendingDocument)&&!reader
  const loadingStatus=<DelayedLoadingStatus active={loading||finding} label={language==='ko'?'문헌을 불러오는 중…':'Loading library…'}/>
  const breadcrumb=<nav className="library-breadcrumb" aria-label={language==='ko'?'Library 탐색 경로':'Library breadcrumb'}>
    <button onClick={()=>backTo(-1)}>Library</button>
    {history.map((item,index)=><button key={index} onClick={()=>backTo(index)}>{displayLibraryLabel(item.request.corpusId,item.label,language)}</button>)}
    {reader&&<span aria-current="page">{(()=>{const title=displayLibraryLabel(reader.corpusId,reader.title,language),parent=history.at(-1);
      // a book's chapter would repeat the book crumb: show "창세기 1"
      return reader.location.chapter!==undefined&&parent&&displayLibraryLabel(parent.request.corpusId,parent.label,language)===title&&['bhs','lxx','nt','aleppo','sp','syriac','targum'].includes(reader.corpusId)?`${title} ${reader.location.chapter}`:title})()}</span>}
  </nav>
  const page=current?.result?.page??1,total=current?.result?.total??0,pageSize=current?.result?.pageSize??50
  return <>{loadingStatus}{verseSearchOpen&&verseSearchCorpus&&!reader&&<VerseSearchDialog corpusId={verseSearchCorpus} corpusLabel={corpusById(verseSearchCorpus)?.label??verseSearchCorpus} language={language} scopes={verseSearchScopes()} onOpen={location=>{setVerseSearchOpen(false);void navigate(location)}} onClose={()=>setVerseSearchOpen(false)}/>}<div ref={root} className={'library-workspace library-browser'+(reader?' has-reader':'')}>
    {!reader&&!notesView&&!enteringReader&&<header className="library-catalog-toolbar"><div className="catalog-heading-row"><h1>Library</h1>{!corpus&&<div className="catalog-view-toggle" role="group" aria-label="Catalog view">{(['book','list'] as const).map(view=><button key={view} aria-pressed={catalogView===view} onClick={()=>onCatalogViewChange?.(view)}>{view==='book'?'Book View':'List View'}</button>)}</div>}</div><p className="library-intro">{corpus?(language==='ko'?'검색어 없이 코퍼스 문헌을 탐색하고 읽습니다.':'Browse and read corpus documents without a search query.'):(language==='ko'?'문헌을 펼쳐 목차를 탐색하거나, 아래에서 바로 본문을 찾으세요.':'Open a volume to explore its contents, or find a text directly below.')}</p><div className="library-finder">
      <div className="library-finder-controls">{!corpus&&<select aria-label="Library corpus" value={finderScope} onChange={event=>{const id=event.target.value as CorpusId|'';setFinderScope(id);setQuery('');if(corpus&&id)chooseCorpus(id)}}>
        <option value="">{language==='ko'?'모든 코퍼스':'All corpora'}</option>{offeredLibrary.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}
      </select>}<label><span className={corpus?undefined:"sr-only"}>{language==='ko'?'문헌 찾기':'Find document'}</span><input ref={finderInput} value={query} onFocus={()=>setSuggestionsHidden(false)} onClick={()=>setSuggestionsHidden(false)} placeholder={finderScope?finderPlaceholder(finderScope):language==='ko'?'문헌 찾기…':'Find a text…'} onChange={event=>{finderPaletteTyping.current=false;setQuery(event.target.value)}} onKeyDown={event=>{
        if(event.key==='ArrowDown'){event.preventDefault();setActiveSuggestion(value=>Math.min(suggestions.length-1,(value??-1)+1))}
        else if(event.key==='ArrowUp'){event.preventDefault();setActiveSuggestion(value=>Math.max(0,(value??1)-1))}
        else if(event.key==='Enter'){event.preventDefault();selectSuggestion()}
        else if(event.key==='Escape'){finderRequest.current++;setFinding(false);setSuggestions([])}
      }}/></label>
      {!corpus&&<LibraryHistory researchRoot={researchRoot} language={language} onShow={()=>setSuggestionsHidden(true)}
        label={(id,title)=>displayLibraryLabel(id,title,language)} onOpen={location=>void navigate(location)}/>}
      {corpus==='classical_greek'&&<div className="settings-segmented classical-catalog-switch" role="radiogroup" aria-label={language==='ko'?'그리스어 문헌 분류':'Classical Greek catalog organization'}>{(['era','author'] as const).map(view=>{const selected=(current?.request.corpusId==='classical_greek'&&current.request.parent?.catalogView==='era'?'era':'author')===view;return <button key={view} type="button" role="radio" aria-checked={selected} className={selected?'selected':''} onClick={()=>void load({corpusId:'classical_greek',level:'root',parent:{catalogView:view},page:1,pageSize:50},corpusById('classical_greek')?.label??'Classical Greek','root')}>{view==='era'?(language==='ko'?'시대별':'By period'):(language==='ko'?'저자별':'By author')}</button>})}</div>}{(corpus==='cairo_geniza'||corpus==='extra_biblical')&&<div className="settings-segmented classical-catalog-switch" role="radiogroup" aria-label={language==='ko'?'문헌 분류':'Document catalog organization'}>{(['collection','genre'] as const).map(view=>{const selected=(current?.request.parent?.catalogView==='genre'?'genre':'collection')===view;return <button key={view} type="button" role="radio" aria-checked={selected} disabled={loading} className={selected?'selected':''} onClick={()=>changeCollectionView(view)}>{view==='genre'?(language==='ko'?'장르별':'By genre'):(language==='ko'?'기존 분류':'By collection')}</button>})}</div>}{verseSearchCorpus&&<button type="button" className="verse-search-open" aria-pressed={verseSearchOpen} onClick={()=>setVerseSearchOpen(value=>!value)}>{language==='ko'?'구절 검색':'Verse search'}</button>}</div>
      {(finderScope==='bdb'||finderScope==='lsj')&&<SpecialCharacterPalette activeCorpora={finderScope==='lsj'?['lxx']:['bhs']} closeSignal={finderPaletteCloseSignal} onInsert={character=>{finderPaletteTyping.current=true;const input=finderInput.current,inserted=insertAtSelection(query,character,input?.selectionStart??query.length,input?.selectionEnd??query.length);setQuery(inserted.value);window.setTimeout(()=>{input?.focus();input?.setSelectionRange(inserted.cursor,inserted.cursor)},0)}}/>}
      {!suggestionsHidden&&splitSuggestion&&onOpenInSplit&&<button className="finder-open-split" onClick={()=>onOpenInSplit(splitSuggestion,true)}>{language==='ko'?'분할 열기':'Open in Split'}</button>}
      {suggestions.length>0&&!suggestionsHidden&&<div className={'library-suggestions'+(finderScope?'':' all-corpora')} role="listbox">{suggestions.map(({corpusId,entry},index)=><button role="option" aria-selected={index===activeSuggestion} key={corpusId+':'+entry.kind+':'+entry.key+':'+index} onMouseEnter={()=>setActiveSuggestion(index)} onClick={()=>void open(entry,true)}>
        {!finderScope&&<small className="finder-corpus-label">{corpusById(corpusId)?.label}</small>}{finderScope?<><strong>{displayLibraryLabel(corpusId,entry.label,language)}</strong>{entry.subtitle&&<small>{entry.subtitle}</small>}</>:<strong>{displayLibraryLabel(corpusId,entry.label,language)}{entry.subtitle&&!ALL_CORPORA_NO_SUBTITLE.has(corpusId)&&entry.subtitle!==entry.label&&<span className="finder-inline-subtitle"> · {entry.subtitle}</span>}</strong>}
      </button>)}</div>}
    </div></header>}
    {error&&<p role="alert" className="error-banner">{error}</p>}
    {(corpus||reader)&&!enteringReader&&!(notesView&&!reader)&&<div className="library-navigation-bar">{!reader&&<button onClick={()=>backTo(history.length-2)} aria-label={language==='ko'?'이전 목차':'Previous contents'}>←</button>}{breadcrumb}</div>}
    <div key={revision} className={`library-navigation-surface${exitingToRoot?' library-exiting-to-root':''}`}>
      {enteringReader?null:notesView&&!reader?<AnnotationCollection language={language} onOpen={(location,split)=>{if(split&&onOpenInSplit)onOpenInSplit(location);else void navigate(location)}} onBack={()=>{setNotesView(false);if(!corpus)backTo(-1)}}/>:reader?<DocumentReader key={reader.corpusId} data={reader} language={language} originPaneId={paneId} backLabel="Library" onBack={closeReader} onPreviousDocument={readerBackStack.length||readerForwardStack.length?previousDocument:undefined} previousDisabled={!readerBackStack.length} onForwardDocument={readerForwardStack.length?forwardDocument:undefined} restoreScrollTop={restoreTop} onNavigate={navigate} onQuickNavigate={quickNavigate} onOpenInSplit={onOpenInSplit} onSearch={(field,value,origin,corpusId)=>onLexicalSearch(origin,corpusId??reader.corpusId,field,value)} translationVisibility={translationVisibility} onTranslationVisibilityChange={onTranslationVisibilityChange} externalTranslationVisible={externalTranslationVisible} onExternalTranslationVisibleChange={onExternalTranslationVisibilityChange} libraryFontScale={fontScale} onLibraryFontScaleChange={onFontScaleChange} libraryReadingWidth={readingWidth} onLibraryReadingWidthChange={onReadingWidthChange} findInDocument/>:corpus?<>{corpus==='aleppo'&&current?.result?.differenceTypes&&<div className="aleppo-difference-filters" role="group" aria-label={language==='ko'?'차이점 종류':'Difference types'}>{[{value:'',count:0},...current.result.differenceTypes].map(type=><button key={type.value} type="button" disabled={loading} aria-pressed={(current.request.parent?.variantType??'')===type.value} onClick={()=>void load({...current.request,page:1,parent:{...current.request.parent,variantType:type.value}},current.label,'replace')}>{type.value?(ALEPPO_TYPE[type.value]?.[language==='ko'?0:1]??type.value):(language==='ko'?'모두':'All')}</button>)}</div>}<LibraryTableOfContents title={displayLibraryLabel(corpus,current?.label??corpusById(corpus)?.label??corpus,language)} result={current?.result} reference={corpusById(corpus)?.kind==='reference'} language={language} displayLabel={value=>displayLibraryLabel(corpus,value,language)} busy={loading} onOpen={entry=>void open(entry)} onOpenInSplit={onOpenInSplit?entry=>entry.location&&onOpenInSplit(entry.location,true):undefined}/>
        {corpus==='oracc'&&current?.request.level==='documents'&&<div className="library-filters"><label>Language <input value={libraryFilters.language} onChange={event=>setLibraryFilters(value=>({...value,language:event.target.value}))}/></label><label>Period <input value={libraryFilters.period} onChange={event=>setLibraryFilters(value=>({...value,period:event.target.value}))}/></label><button onClick={()=>void load({...current.request,page:1,filters:{...current.request.filters,language:libraryFilters.language||undefined,period:libraryFilters.period||undefined}},current.label,'replace')}>Apply filters</button></div>}
        {total>pageSize&&<footer className="library-pagination"><button disabled={page<=1||loading} onClick={()=>current&&void load({...current.request,page:page-1},current.label,'replace')}>Previous</button><span>{(page-1)*pageSize+1}–{Math.min(page*pageSize,total)} / {total}</span><button disabled={page*pageSize>=total||loading} onClick={()=>current&&void load({...current.request,page:page+1},current.label,'replace')}>Next</button></footer>}
</>:<LibraryCatalog view={catalogView} statuses={statuses} language={language} onOpen={chooseCorpus} onOpenNotes={()=>showSurface(()=>{setNotesView(true)})}/>}
    </div>
  </div></>
}

type LexicalSearchRequest={id:string;field:'surface'|'lemma'|'root';value:string;autoRun?:boolean}

export function LocalSearch({selected,version,language,researchRoot='',corpusOptions=DEFAULT_CORPUS_OPTIONS,setCorpusOptions=()=>{},requestedLexicalSearch,onLexicalSearchConsumed,onOpenDocument,onOpenInSplit}:{selected:CorpusId[];version:string;language:UiLanguage;researchRoot?:string;corpusOptions?:CorpusOptions;setCorpusOptions?(options:CorpusOptions):void;requestedLexicalSearch?:LexicalSearchRequest|null;onLexicalSearchConsumed?(id:string):void;onOpenDocument?(location:DocumentLocation):void;onOpenInSplit?(location:DocumentLocation):void}){
  const [tab, setTab] = useState<'general'|'strict'|'sql'>('general'), [conditions, setConditions] = useState<SearchCondition[]>([{...initialCondition(),field:'general'}])
  const [showSplitSearchBar,setShowSplitSearchBar]=useState(false)
  const [results, setResults] = useState<CorpusSearchResult[]>([]), [loading, setLoading] = useState(false), [error, setError] = useState('')
  const [pages, setPages] = useState<Partial<Record<CorpusId,number>>>({}), [sqlCorpus, setSqlCorpus] = useState<CorpusId | ''>(()=>selected[0]??''), [sql, setSql] = useState('SELECT * FROM words LIMIT 100'), [advanced, setAdvanced] = useState<QueryResult | null>(null)
  const pageSize=50
  const [paletteCloseSignal,setPaletteCloseSignal]=useState(0)
  const [history, setHistory] = useState(() => readStringList('ancient-sources-search-history')?.slice(0,10) ?? [])
  const [includeSql, setIncludeSql] = useState(()=>readPreference('ancient-corpus-library-include-sql')==='true'), [searchStartedAt,setSearchStartedAt]=useState<number|null>(null), [searchElapsed,setSearchElapsed]=useState(0)
  const [oraccInventory,setOraccInventory]=useState<OraccInventory|null>(()=>searchMetadata(window.ancientSources,researchRoot).inventory),[detailGeneration,setDetailGeneration]=useState(0),inputRefs=useRef<Record<string,HTMLInputElement|null>>({}),activeInput=useRef<string|null>(null),workspaceElement=useRef<HTMLElement|null>(null),searchRequest=useRef(0)
  const [booksByCorpus,setBooksByCorpus]=useState<Partial<Record<CorpusId,SearchBook[]>>>(()=>searchMetadata(window.ancientSources,researchRoot).books),[bookScopes,setBookScopes]=useState<Partial<Record<CorpusId,string>>>({}),exactReaderForm=useRef(false),exactReaderValue=useRef('')
  const activeSql=useRef<string|null>(null)
  // The conditions the shown results were searched with: paging, export and the summary use them, not what is typed since.
  const [searched,setSearched]=useState<{conditions:SearchCondition[];tab:'general'|'strict';corpora:CorpusId[];corpusOptions:CorpusOptions;bookScopes:Partial<Record<CorpusId,string>>;exactHebrewForm:boolean;pageSize:number}|null>(null)
  useEffect(()=>{
    const workspace=workspaceElement.current,scroll=workspace?.closest('.workspace-pane-scroll') as HTMLElement|null
    if(!workspace||!scroll)return
    const update=()=>{
      const condition=workspace.querySelector('.query-card .condition')
      setShowSplitSearchBar(Boolean(workspace.closest('.is-split')&&condition&&condition.getBoundingClientRect().bottom<scroll.getBoundingClientRect().top))
    }
    update();scroll.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update)
    return()=>{scroll.removeEventListener('scroll',update);window.removeEventListener('resize',update)}
  },[tab])
  const stopSql=()=>{const id=activeSql.current;activeSql.current=null;searchRequest.current++;if(id)void window.ancientSources.cancelQuery(id).catch(()=>undefined);setLoading(false);setSearchStartedAt(null)}
  useEffect(()=>()=>{searchRequest.current++;const id=activeSql.current;activeSql.current=null;if(id)void window.ancientSources.cancelQuery(id).catch(()=>undefined)},[])
  useEffect(()=>{stopSql();setAdvanced(null)},[sqlCorpus])
  const availableStrictFields=useMemo(()=>strictSearchTypes(selected),[selected])
  const meaningAvailable=useMemo(()=>selected.some(id=>corpusById(id)?.capabilities.glossSearch),[selected])
  useEffect(() => { if (!selected.includes(sqlCorpus as CorpusId)) setSqlCorpus(selected[0] ?? '') }, [selected, sqlCorpus])
  useEffect(()=>writePreference('ancient-corpus-library-include-sql',String(includeSql)),[includeSql])
  useEffect(()=>{const receive=(event:Event)=>{if(workspaceElement.current?.closest('[hidden]'))return;const detail=(event as CustomEvent<{field:'surface'|'lemma'|'root';value:string}>).detail;if(!detail)return;setTab('strict');setConditions([{id:uid(),field:detail.field,operator:'equals',value:detail.value}])};window.addEventListener('ancient-sources:lexical-search',receive);return()=>window.removeEventListener('ancient-sources:lexical-search',receive)},[])
  useEffect(()=>{if(!requestedLexicalSearch)return;const request=requestedLexicalSearch,next=[{id:uid(),field:request.field,operator:'equals' as const,value:request.value}],requestedCorpora=[...selected];exactReaderForm.current=request.field==='surface'&&requestedCorpora.includes('bhs');exactReaderValue.current=request.value;setTab('strict');setConditions(next);setBookScopes({});
    const freshOptions:CorpusOptions={hittite:{...corpusOptions.hittite,language:'all'},oracc:{projectIds:[],subprojectIds:[],languageCodes:[],periods:[]},dss:{...corpusOptions.dss,corpusScope:requestedCorpora.includes('dss_extrabiblical')?'extrabiblical':'dss'}};
    setCorpusOptions(freshOptions);
    if(request.autoRun)void search(1,next,'strict',requestedCorpora,undefined,freshOptions).finally(()=>onLexicalSearchConsumed?.(request.id));else onLexicalSearchConsumed?.(request.id)},[requestedLexicalSearch?.id])
  useEffect(()=>{if(!loading||searchStartedAt===null)return;setSearchElapsed(Date.now()-searchStartedAt);const timer=window.setInterval(()=>setSearchElapsed(Date.now()-searchStartedAt),100);return()=>window.clearInterval(timer)},[loading,searchStartedAt])
  // Some projects have only subproject rows. Use the first ID of each group as the select value.
  const projectOptions=useMemo(()=>{
    const seen=new Set<string>()
    return oraccInventory?.projects.filter(({project})=>{
      if(seen.has(project))return false
      seen.add(project)
      return true
    })
  },[oraccInventory])
  useEffect(()=>{let alive=true;setOraccInventory(searchMetadata(window.ancientSources,researchRoot).inventory);if(selected.includes('oracc'))void oraccInventoryOnce(window.ancientSources,researchRoot).then(value=>{if(alive)setOraccInventory(value)}).catch(error=>{if(alive)setError(String(error))});return()=>{alive=false}},[selected.join(','),researchRoot])
  useEffect(()=>{if(typeof window.ancientSources?.getSearchBooks!=='function')return;let alive=true;setBooksByCorpus(searchMetadata(window.ancientSources,researchRoot).books);for(const id of selected.filter(id=>BOOK_SCOPE_CORPORA.includes(id))){void searchBooksOnce(window.ancientSources,researchRoot,id).then(books=>{if(!alive)return;setBooksByCorpus(current=>({...current,[id]:books}));setBookScopes(current=>current[id]&&!books.some(book=>book.id===current[id])?{...current,[id]:''}:current)}).catch(error=>{if(alive)setError(String(error))})}return()=>{alive=false}},[selected.join(','),researchRoot])
  useEffect(()=>{setConditions(items=>items.map(item=>item.field==='general'||item.field==='meaning'&&meaningAvailable||availableStrictFields.includes(item.field)?item:{...item,field:item.field==='meaning'?'general':availableStrictFields[0]??'surface'}))},[availableStrictFields,meaningAvailable])
  useEffect(()=>{if(conditions[0]?.value!==exactReaderValue.current)exactReaderForm.current=false},[conditions])
  const insertCharacter=(character:string)=>{const id=activeInput.current??conditions[0]?.id;if(!id)return;const element=inputRefs.current[id],condition=conditions.find(item=>item.id===id);if(!condition)return;const inserted=insertAtSelection(condition.value,character,element?.selectionStart??condition.value.length,element?.selectionEnd??condition.value.length);setConditions(items=>items.map(item=>item.id===id?{...item,value:inserted.value}:item));window.setTimeout(()=>{const input=inputRefs.current[id];input?.focus();input?.setSelectionRange(inserted.cursor,inserted.cursor)},0)}
  async function search(nextPage = 1,requestedConditions=conditions,forcedTab?:'general'|'strict',requestedCorpora=selected,onlyCorpus?:CorpusId,readerOptions?:CorpusOptions) { setPaletteCloseSignal(value=>value+1);if (!requestedCorpora.length) return setError('No corpus selected'); if (requestedConditions.some(c => !c.value.trim())) return setError('Enter a search value'); const requestId=++searchRequest.current;setDetailGeneration(value=>value+1);setLoading(true);setSearchElapsed(0);setSearchStartedAt(Date.now());setError(''); try { const activeTab=forcedTab??tab,active=activeTab==='general'?[{...requestedConditions[0],field:requestedConditions[0].field==='meaning'?'meaning' as const:'general' as const}]:requestedConditions;const snapshot=onlyCorpus&&searched?searched:{corpora:[...requestedCorpora],corpusOptions:JSON.parse(JSON.stringify(readerOptions??corpusOptions)) as CorpusOptions,bookScopes:readerOptions?{}:{...bookScopes},exactHebrewForm:exactReaderForm.current,pageSize};const targets=withMergedCorpora(onlyCorpus?[onlyCorpus]:snapshot.corpora);const found = await searchMergedCorpora({ corpusIds: targets, conditions:active, page: nextPage, pageSize:snapshot.pageSize,mode:activeTab==='general'&&active[0].field!=='meaning'?'general':'strict',corpusOptions:snapshot.corpusOptions,bookScopes:snapshot.bookScopes,exactHebrewForm:snapshot.exactHebrewForm },request=>window.ancientSources.simpleSearch(request));if(requestId!==searchRequest.current)return; if(onlyCorpus){setResults(current=>[...current.filter(result=>result.corpusId!==onlyCorpus),...found].sort((a,b)=>withMergedCorpora(requestedCorpora).indexOf(a.corpusId)-withMergedCorpora(requestedCorpora).indexOf(b.corpusId)));setPages(current=>({...current,[onlyCorpus]:nextPage}))}else{setResults(found);setSearched({...snapshot,conditions:requestedConditions.map(item=>({...item})),tab:activeTab==='general'?'general':'strict'});setPages(Object.fromEntries(withMergedCorpora(requestedCorpora).map(id=>[id,1])))} const entry = `${requestedCorpora.map(id => corpusById(id)?.label).join(', ')}: ${active.map(c => `${c.field} ${c.operator} ${c.value}`).join('; ')}`; const next = [entry, ...history.filter(x => x !== entry)].slice(0, 10); setHistory(next); writePreference('ancient-sources-search-history', JSON.stringify(next)) } catch(e) { if(requestId===searchRequest.current)setError(e instanceof Error ? e.message : 'Search failed') } finally { if(requestId===searchRequest.current){setLoading(false);setSearchStartedAt(null)} } }
  async function runSql() {
    if(!sqlCorpus)return setError('No corpus selected')
    stopSql();const queryId=uid(),generation=++searchRequest.current;activeSql.current=queryId
    setLoading(true);setSearchElapsed(0);setSearchStartedAt(Date.now());setError('')
    try{const found=await window.ancientSources.runReadonlyQuery({queryId,corpusId:sqlCorpus,sql,maxRows:500});if(generation===searchRequest.current)setAdvanced(found)}
    catch(error){if(generation===searchRequest.current)setError(error instanceof Error?error.message:'SQL query rejected')}
    finally{if(generation===searchRequest.current){activeSql.current=null;setLoading(false);setSearchStartedAt(null)}}
  }
  const exportResults=async(kind:'csv'|'markdown'|'pdf')=>{
    setError('')
    try {
      const {content,html}=buildSearchExport(kind,results,searched?.conditions??conditions,searched?.corpora??selected,version,includeSql,researchLabel)
      await window.ancientSources.exportFile({kind,suggestedName:'eduba-scriptorium-search',content,html})
    } catch (error) {
      setError((language==='ko'?'내보내기 실패: ':'Export failed: ') + String(error))
    }
  }
  const scopeControls=tab!=='sql'?selected.filter(id=>id!=='dss'&&BOOK_SCOPE_CORPORA.includes(id)).map(id=><fieldset className="book-scope-option" key={id}><legend>{corpusById(id)?.label}</legend><label>{language==='ko'?'검색 범위':'Search book'} <select aria-label={`${corpusById(id)?.label} book scope`} value={bookScopes[id]??''} onChange={event=>setBookScopes(current=>({...current,[id]:event.target.value}))}><option value="">{language==='ko'?'전체':'All'}</option>{booksByCorpus[id]?.map(book=><option value={book.id} key={book.id}>{language==='ko'?localizeBibleLabel(book.label,language):book.label}</option>)}</select></label></fieldset>):[]
  return <><section className="workspace" ref={workspaceElement}><div className="split-sticky-search" hidden={!showSplitSearchBar||tab==='sql'}><input aria-label={language==='ko'?'고정 검색어':'Sticky search query'} value={conditions[0]?.value??''} onChange={event=>setConditions(items=>items.map((item,index)=>index===0?{...item,value:event.target.value}:item))} onKeyDown={event=>{if(event.key==='Enter')void search(1)}}/><button type="button" onClick={()=>void search(1)}>{language==='ko'?'검색':'Search'}</button></div><header className="section-header"><div><h2>{t(language,'search')}</h2><p>{selected.map(id => corpusById(id)?.label).join(', ') || (language==='ko'?'선택된 코퍼스 없음':'No corpus selected')}</p></div><div className="tabs"><button className={tab === 'general' ? 'active' : ''} onClick={() => {setTab('general');setConditions(items=>[{...(items[0]??initialCondition()),field:'general'}])}}>{language==='ko'?'일반 단어 검색':'General Word Search'}</button><button className={tab === 'strict' ? 'active' : ''} onClick={() => {setTab('strict');setConditions(items=>[{...(items[0]??initialCondition()),field:availableStrictFields[0]??'surface'}])}}>{language==='ko'?'필드 지정 검색':'Strict Field Search'}</button><button className={tab === 'sql' ? 'active' : ''} onClick={() => setTab('sql')}>{t(language,'advancedSql')}</button></div></header>
  {loading&&<div className="local-search-progress">{t(language,'searching')} <time>{t(language,'elapsed')}: {elapsedLabel(searchElapsed)}</time></div>}{tab !== 'sql' ? <><div className="query-card"><h3>{tab==='general'?(language==='ko'?'선택한 모든 코퍼스 검색':'Search all selected corpora'):t(language,'conditions')}</h3>{conditions.map((c) => <div className="condition" key={c.id}>{tab==='general'&&<select aria-label="General search type" value={c.field==='meaning'?'meaning':'general'} onChange={e=>{const field=e.target.value as 'general'|'meaning';setConditions(items=>items.map(x=>x.id===c.id?{...x,field,operator:field==='meaning'?'equals':x.operator}:x))}}><option value="general">{language==='ko'?'일반 단어':'General word'}</option>{meaningAvailable&&<option value="meaning">Meaning</option>}</select>}{tab==='strict'&&<select value={c.field} onChange={e => {const field=e.target.value as SearchType;setConditions(items => items.map(x => x.id === c.id ? {...x,field} : x))}}>{availableStrictFields.map(v => <option value={v} key={v}>{researchLabel(v)}</option>)}</select>}<select value={c.operator} onChange={e => setConditions(items => items.map(x => x.id === c.id ? {...x, operator: e.target.value as SearchOperator} : x))}>{['equals','contains','startsWith','endsWith'].map(v => <option value={v} key={v}>{v}</option>)}</select><input ref={element=>{inputRefs.current[c.id]=element}} onFocus={()=>{activeInput.current=c.id}} value={c.value} onChange={e => setConditions(items=>items.map(x=>x.id===c.id?{...x,value:e.target.value}:x))} onKeyDown={e=>{if(e.key==='Enter')void search(1)}} placeholder={c.field==='meaning'?(language==='ko'?'영어 의미 또는 gloss':'English meaning or gloss'):(language==='ko'?'검색어':'Search value')}/>{tab==='strict'&&<button disabled={conditions.length===1} onClick={()=>setConditions(items=>items.filter(x=>x.id!==c.id))}>−</button>}</div>)}<SpecialCharacterPalette activeCorpora={selected} onInsert={insertCharacter} closeSignal={paletteCloseSignal}/>
  {(scopeControls.length>0||selected.includes('oracc')||selected.includes('dss'))&&<section className="corpus-options-area"><h3>{language==='ko'?'코퍼스 옵션':'Corpus Options'}</h3>{scopeControls.length>0&&<div className="corpus-scope-grid">{scopeControls}</div>}{(selected.includes('oracc')||selected.includes('dss'))&&<div className="corpus-reference-options">
  {selected.includes('oracc')&&<fieldset><legend>Akkadian/Sumerian</legend><small>{language==='ko'?'아카드어/수메르어 검색에만 적용됩니다.':'Applies only to Akkadian/Sumerian searches.'}</small><label>Project <select value={corpusOptions.oracc.projectIds[0]??''} onChange={event=>{const id=Number(event.target.value),project=oraccInventory?.projects.find(item=>item.id===id)?.project,ids=project?oraccInventory!.projects.filter(item=>item.project===project).map(item=>item.id):[];setCorpusOptions({...corpusOptions,oracc:{...corpusOptions.oracc,projectIds:ids,subprojectIds:[]}})}}><option value="">All ORACC</option>{projectOptions?.map(item=><option value={item.id} key={item.id}>{oraccProjectLabel(item.project)}</option>)}</select></label><label>Subproject <select disabled={!corpusOptions.oracc.projectIds.length} value={corpusOptions.oracc.subprojectIds[0]??''} onChange={event=>setCorpusOptions({...corpusOptions,oracc:{...corpusOptions.oracc,subprojectIds:event.target.value?[Number(event.target.value)]:[]}})}><option value="">All</option>{oraccInventory?.projects.filter(item=>item.subproject&&corpusOptions.oracc.projectIds.includes(item.id)).map(item=><option value={item.id} key={item.id}>{item.subproject} — {item.label}</option>)}</select></label><label>Language <select value={corpusOptions.oracc.languageCodes[0]??''} onChange={event=>setCorpusOptions({...corpusOptions,oracc:{...corpusOptions.oracc,languageCodes:event.target.value?[event.target.value]:[]}})}><option value="">All languages</option>{oraccInventory?.languageCodes.map(item=><option value={item.code} key={item.code}>{item.label} ({item.code})</option>)}</select></label><label>Period <select value={corpusOptions.oracc.periods[0]??''} onChange={event=>setCorpusOptions({...corpusOptions,oracc:{...corpusOptions.oracc,periods:event.target.value?[event.target.value]:[]}})}><option value="">All periods</option>{oraccInventory?.periods.map(period=><option value={period} key={period}>{period}</option>)}</select></label></fieldset>}
  {selected.includes('dss')&&<fieldset><legend>DSS</legend><small>{language==='ko'?'DSS 검색에만 적용됩니다.':'Applies only to DSS searches.'}</small><label>{language==='ko'?'형태 분석 출처':'Morphology Source'} <select value={corpusOptions.dss.morphologySource} onChange={event=>setCorpusOptions({...corpusOptions,dss:{...corpusOptions.dss,morphologySource:event.target.value as CorpusOptions['dss']['morphologySource']}})}><option value="preferred">Preferred (ETCBC → Abegg fallback)</option><option value="abegg">Abegg only</option><option value="etcbc">ETCBC-derived only</option><option value="all">All analyses</option></select></label><label>{language==='ko'?'문서':'Document'} <select aria-label="DSS document scope" value={bookScopes.dss??''} onChange={event=>setBookScopes(current=>({...current,dss:event.target.value}))}><option value="">{language==='ko'?'모든 문서':'All documents'}</option>{booksByCorpus.dss?.map(book=><option key={book.id} value={book.id}>{book.label}</option>)}</select></label></fieldset>}</div>}</section>}<div className="button-row">{tab==='strict'&&<button onClick={() => setConditions(items => [...items, initialCondition()])}>{language==='ko'?'+ 조건 추가':'+ Add Condition'}</button>}<button className="primary" disabled={loading} onClick={() => search(1)}>{loading ? t(language,'searching') : t(language,'search')}</button></div></div>
  {history.length > 0 && <details className="history"><summary>{language==='ko'?'최근 검색':'Recent Searches'}</summary>{history.map(h => <div key={h}>{h}</div>)}</details>}
  {results.length > 0 && <section className="search-summary"><h3>Search</h3><p>{(searched?.conditions??conditions).map(c=>`${researchLabel(c.field)} ${c.operator} ${c.value}`).join('; ')}</p><h3>Corpus</h3><p>{selected.map(id=>corpusById(id)?.label).join(', ')}</p><h3>Results</h3><p>{results.map(r=>`${corpusById(r.corpusId)?.label}: ${r.total}`).join(' · ')}</p></section>}
  {results.map(r => {const currentPage=pages[r.corpusId]??1,totalPages=Math.max(1,Math.ceil(r.total/(searched?.pageSize??pageSize))),start=r.total?(currentPage-1)*(searched?.pageSize??pageSize)+1:0,end=Math.min(r.total,currentPage*(searched?.pageSize??pageSize));return <article className="result-block" key={r.corpusId}><h3>{corpusById(r.corpusId)?.label} <span>{r.total} results · {start}–{end}</span></h3>{r.searchDescription&&<p className="muted search-description">{r.searchDescription}</p>}{r.error ? <><p className="error">{r.error}</p>{r.fallbackField&&<button onClick={()=>{const next=[{...conditions[0],field:r.fallbackField!}];setTab('strict');setConditions(next);void search(1,next)}}>{language==='ko'?'단어 형태 검색':'Search word forms'}</button>}</> : <>{r.suggestions?.length?<aside className="search-suggestions"><strong>{language==='ko'?'정확히 일치하는 표제어가 없습니다. TLH 표기 후보:':'No exact lemma match. Possible TLH spellings:'}</strong>{r.suggestions.map(item=><button key={item.value} title={item.note} onClick={()=>{const next=conditions.map((condition,index)=>index===0?{...condition,value:item.value}:condition);setConditions(next);void search(1,next)}}>{item.value} ({item.distinctWords})</button>)}</aside>:null}{r.result&&<ResultTable language={language} result={r.result} corpusId={r.corpusId} searchTerms={(searched?.conditions??conditions).map(item=>item.value)} searchField={(searched?.conditions??conditions)[0]?.field} searchInterpretation={r.searchInterpretation} onOpenDocument={onOpenDocument} onOpenInSplit={onOpenInSplit} selectionResetKey={detailGeneration} pagination={<nav className="corpus-pagination" aria-label={`${corpusById(r.corpusId)?.label} pagination`}><button disabled={loading||currentPage<=1} onClick={()=>void search(currentPage-1,searched?.conditions??conditions,searched?.tab??(tab==='general'?'general':'strict'),searched?.corpora??selected,r.corpusId)}>Prev</button><span>{currentPage} / {totalPages}</span><button disabled={loading||currentPage>=totalPages} onClick={()=>void search(currentPage+1,searched?.conditions??conditions,searched?.tab??(tab==='general'?'general':'strict'),searched?.corpora??selected,r.corpusId)}>Next</button></nav>}/>}</>}</article>})}</> : <div className="query-card advanced"><label>{t(language,'corpus')}<select value={sqlCorpus} onChange={e => setSqlCorpus(e.target.value as CorpusId)}>{selected.map(id => <option value={id} key={id}>{corpusById(id)?.label}</option>)}</select></label><textarea value={sql} onChange={e => setSql(e.target.value)} spellCheck={false}/><button className="primary" disabled={loading} onClick={runSql}>{language==='ko'?'실행':'Run'}</button>{loading&&activeSql.current&&<button onClick={stopSql}>Cancel query</button>}{advanced && <ResultTable language={language} result={advanced}/>}</div>}
  {error && <div className="error-banner">{error}</div>}<footer className="export-bar"><label><input type="checkbox" checked={includeSql} onChange={e=>setIncludeSql(e.target.checked)}/> {t(language,'includeSql')}</label><button onClick={() => exportResults('csv')}>{language==='ko'?'CSV 내보내기':'Export CSV'}</button><button onClick={() => exportResults('markdown')}>{t(language,'exportMd')}</button><button onClick={() => exportResults('pdf')}>{t(language,'exportPdf')}</button></footer></section></>
}

export function Chat({ selected, codexStatus, refreshStatus, onSignIn, onSignOut, version = '', language = 'en', corpusOptions=DEFAULT_CORPUS_OPTIONS }: { selected: CorpusId[]; codexStatus: CodexStatus | null; refreshStatus(checkService?: boolean): void; onSignIn?(): Promise<void>; onSignOut?(): Promise<void>; version?: string; language?: UiLanguage; corpusOptions?:CorpusOptions }) {
  const [session, setSession] = useState<ChatSession>(() => newSession(selected))
  const [connectingApplication,setConnectingApplication]=useState(false)
  const connectApplication=async(force=false,kind:'application'|'cli'='application')=>{
    if(!window.ancientSources.connectCodexApplication)return
    setConnectingApplication(true)
    try{const result=await window.ancientSources.connectCodexApplication(force,kind);if(result.status==='error')setError(result.detail??'Codex connection failed');else if(result.status==='selected'){setError('');window.dispatchEvent(new Event('codex-application-changed'));refreshStatus(true)}}catch(error){setError(String(error))}finally{setConnectingApplication(false)}
  }
  useEffect(()=>{void connectApplication()},[])

  const [input, setInput] = useState(''), [busy, setBusy] = useState(false), [progress, setProgress] = useState<ResearchActivityStep[]>([]), [elapsedMs,setElapsedMs] = useState(0), [startedAt,setStartedAt] = useState<number|null>(null), [evidence, setEvidence] = useState<ChatMessage | null>(null), [error, setError] = useState(''), [signingIn,setSigningIn] = useState(false), [includeSql,setIncludeSql] = useState(()=>readPreference('ancient-corpus-library-include-sql')==='true'),[paletteCloseSignal,setPaletteCloseSignal]=useState(0)
  const [modelPreferencePending,setModelPreferencePending]=useState(false)
  const messagesRef=useRef<HTMLDivElement>(null)
  const composerRef=useRef<HTMLTextAreaElement|null>(null),activeOperation=useRef<string|null>(null)
  // Conversation history (persisted by the main process in codex-conversations.json). `activeId` always mirrors the session on screen so late async
  // results for another conversation are stored under their own id and never rendered into the one being viewed.
  const [conversations,setConversations]=useState<ConversationSummary[]>([]),[confirmDelete,setConfirmDelete]=useState<string|null>(null),[busySessionId,setBusySessionId]=useState<string|null>(null)
  const activeId=useRef(session.id),openRequest=useRef(0)
  const showSession=(next:ChatSession)=>{activeId.current=next.id;setSession(next);setEvidence(null);setError('');setConfirmDelete(null)}
  const store=(next:ChatSession)=>{const api=window.ancientSources;if(!next.messages.length||!api?.saveConversation)return;void api.saveConversation(next).then(list=>setConversations(list),()=>undefined)}
  // Save under the session's own id; only touch the visible state when that session is still the one on screen.
  const persist = (next:ChatSession)=>{store(next);if(activeId.current===next.id)setSession(next)}
  useEffect(()=>{
    const api=window.ancientSources;if(!api?.listConversations)return
    let cancelled=false
    void (async()=>{try{
      const [list,active]=await Promise.all([api.listConversations(),api.getActiveConversationId?.()??Promise.resolve(null)])
      if(cancelled)return;setConversations(list)
      // Restore the last open conversation unless the user has already started typing/sending in a fresh one.
      if(active&&activeId.current===session.id&&session.messages.length===0){const found=await api.getConversation(active);if(!cancelled&&found&&activeId.current===session.id&&session.messages.length===0)showSession(found)}
    }catch{/* history is optional; the chat still works */}})()
    return()=>{cancelled=true}
  },[])
  const openConversation=async(id:string)=>{
    if(id===activeId.current)return
    const request=++openRequest.current
    try{const found=await window.ancientSources.getConversation(id);if(request!==openRequest.current||!found)return;showSession(found);void window.ancientSources.setActiveConversationId(id)}catch{/* keep the current conversation */}
  }
  const removeConversation=async(id:string)=>{
    setConfirmDelete(null)
    if(busy&&busySessionId===id&&activeOperation.current)void window.ancientSources.cancelCodex(activeOperation.current)
    try{
      const list=await window.ancientSources.deleteConversation(id);setConversations(list)
      if(id===activeId.current){
        const next=list[0]?await window.ancientSources.getConversation(list[0].id):null
        if(next){showSession(next);void window.ancientSources.setActiveConversationId(next.id)}else{showSession(newSession(selected));void window.ancientSources.setActiveConversationId(null)}
      }
    }catch(e){setError(e instanceof Error?e.message:'Delete failed')}
  }
  useEffect(()=>{if(!busy||startedAt===null)return;setElapsedMs(Date.now()-startedAt);const timer=window.setInterval(()=>setElapsedMs(Date.now()-startedAt),1000);return()=>window.clearInterval(timer)},[busy,startedAt])
  useEffect(()=>writePreference('ancient-corpus-library-include-sql',String(includeSql)),[includeSql])
  async function send() { if (!selected.length) return setError(language==='ko'?'코퍼스를 하나 이상 선택하세요.':'Select at least one corpus.'); if (busy) return setError(t(language,'conversationBusy')); if (!input.trim() || modelPreferencePending) return; if (!codexStatus?.ready && import.meta.env.VITE_MOCK_CODEX !== '1') return setError(codexStatus?.authentication.state === 'codex_missing' ? `${t(language,'codexNotFound')}. ${t(language,'codexNotFoundHelp')}` : codexStatus?.authentication.state === 'signed_out' ? (language==='ko'?'Codex에 먼저 로그인하세요.':'Sign in to Codex first.') : (language==='ko'?'Codex 또는 연구 backend가 준비되지 않았습니다.':'Codex or the research backend is not ready. Refresh status for details.')); const user: ChatMessage = { id: uid(), role:'user', content:input.trim(), timestamp:new Date().toISOString(), selectedCorpora:selected }; const working = {...session, title: session.messages.length ? session.title : input.trim().slice(0,70), selectedCorpora:selected, updatedAt:new Date().toISOString(), messages:[...session.messages,user]}; const operationId=uid(), activityStartedAt=new Date(), activitySteps:ResearchActivityStep[]=[];activeOperation.current=operationId;setPaletteCloseSignal(value=>value+1);persist(working); setInput(''); setBusy(true); setBusySessionId(working.id); setError(''); setProgress([]); setElapsedMs(0); setStartedAt(activityStartedAt.getTime()); const receive=(event:ResearchProgressEvent)=>{const index=activitySteps.findIndex(step=>step.id===event.step.id);if(index<0)activitySteps.push(event.step);else activitySteps[index]=event.step;setProgress([...activitySteps])}; try { const response = await window.ancientSources.askCodex({session:working,prompt:user.content,selectedCorpora:selected,corpusOptions,operationId,uiLanguage:language},receive); const completedAt=new Date(); const activity:ResearchActivity={startedAt:activityStartedAt.toISOString(),completedAt:completedAt.toISOString(),totalDurationMs:completedAt.getTime()-activityStartedAt.getTime(),status:activitySteps.some(step=>step.status==='failed')?'failed':'completed',steps:[...activitySteps]}; const ai: ChatMessage = {id:uid(),role:'assistant',content:response.content,timestamp:completedAt.toISOString(),selectedCorpora:selected,queriesExecuted:response.evidence,sourceVerificationRecommended:response.sourceVerificationRecommended,sourceVerification:response.sourceVerification,researchActivity:activity}; persist({...working,threadId:response.threadId,messages:[...working.messages,ai],updatedAt:completedAt.toISOString()}) } catch(e) { const completedAt=new Date(), message=e instanceof Error?e.message:'Codex connection failed'; if(activeId.current===working.id)setError(message); const activity:ResearchActivity={startedAt:activityStartedAt.toISOString(),completedAt:completedAt.toISOString(),totalDurationMs:completedAt.getTime()-activityStartedAt.getTime(),status:'failed',steps:[...activitySteps]}; const failed:ChatMessage={id:uid(),role:'assistant',content:`${language==='ko'?'연구 실패':'Research failed'}: ${message}`,timestamp:completedAt.toISOString(),selectedCorpora:selected,researchActivity:activity};persist({...working,messages:[...working.messages,failed],updatedAt:completedAt.toISOString()});refreshStatus(true) } finally { activeOperation.current=null;setBusy(false);setBusySessionId(null); setStartedAt(null) } }
  const createConversation=()=>{if(session.messages.length===0)return;openRequest.current++;showSession(newSession(selected));void window.ancientSources.setActiveConversationId?.(null)}
  const exportChat = async (kind:'markdown'|'pdf') => {
    setError('')
    try {
      const queries=session.messages.flatMap(m=>m.queriesExecuted??[])
      const methods=queries.map(q=>`### ${corpusById(q.corpusId)?.label}\n\nPurpose: ${q.metadata?.purpose??'Read-only corpus query'}\n\n${q.metadata?.conditions?.map(c=>`- ${researchLabel(c.field)} ${c.operator??'='} ${c.value}`).join('\n')??''}\n\nCount unit: ${q.metadata?.countUnit??'Rows returned'}\n\nResult: ${q.rowCount}\n\nDeduplication: ${q.metadata?.deduplication??'Not specified'}\n\nAnnotation layers: ${q.metadata?.annotationLayers?.join(', ')??'Not specified'}`).join('\n\n')
      const appendix=includeSql?`\n\n## SQL Appendix\n\n${queries.map(q=>`### ${corpusById(q.corpusId)?.label}\n\n\`\`\`sql\n${q.sql}\n\`\`\`\n\nParameters: \`${JSON.stringify(q.params)}\``).join('\n\n')}`:''
      const sourceMethods=session.messages.flatMap(m=>m.sourceVerification?.evidence??[]).map(item=>`### ${corpusById(item.corpusId)?.label} Source\n\nReference: ${item.reference??'Not specified'}\n\nStatus: ${item.state}\n\nFile: ${item.sourceFile??'Not found'}\n\nExcerpt: ${item.excerpt?.slice(0,500)??''}`).join('\n\n')
      const content=`# Eduba Scriptorium Research Session\n\nGenerator: Eduba Scriptorium ${version}\nDate: ${new Date().toISOString()}\nSelected Corpora: ${selected.join(', ')}\nMode: Codex\n\n${session.messages.map(m=>`## ${m.role==='assistant'?'AI':'User'}\n\n${m.content}`).join('\n\n')}\n\n## Search Method\n\n${methods}\n\n## Source Verification\n\n${sourceMethods||'No source verification was performed.'}${appendix}`
      const rendered=messagesRef.current?.innerHTML??`<pre>${htmlEscape(content)}</pre>`
      const methodHtml=queries.map(q=>`<h3>${htmlEscape(corpusById(q.corpusId)?.label)}</h3><p>${htmlEscape(q.metadata?.purpose??'Read-only corpus query')}</p><p>Count unit: ${htmlEscape(q.metadata?.countUnit??'Rows returned')} · Result: ${q.rowCount}</p><p>Deduplication: ${htmlEscape(q.metadata?.deduplication??'Not specified')}</p>`).join('')
      const sqlHtml=includeSql?`<h2>SQL Appendix</h2>${queries.map(q=>`<h3>${htmlEscape(corpusById(q.corpusId)?.label)}</h3><pre>${htmlEscape(q.sql)}</pre><p>Parameters: ${htmlEscape(JSON.stringify(q.params))}</p>`).join('')}`:''
      const html=`<h1>Eduba Scriptorium Research Session</h1><p>${new Date().toLocaleString()} · Version ${htmlEscape(version)} · ${htmlEscape(selected.join(', '))} · Codex</p>${rendered}<h2>Search Method</h2>${methodHtml}${sqlHtml}`
      await window.ancientSources.exportFile({kind,suggestedName:'eduba-scriptorium-session',content,html:kind==='pdf'?html:undefined})
    } catch (error) {
      setError((language==='ko'?'내보내기 실패: ':'Export failed: ') + String(error))
    }
  }
  const displayStatus = signingIn ? { ...(codexStatus ?? { authentication:{state:'checking'},service:{state:'checking'},backend:{state:'checking',sqliteHealthy:false,availableCorpusCount:0},ready:false,sdkAvailable:true }), authentication:{state:'authenticating' as const}, ready:false } : codexStatus
  const signIn=async()=>{setSigningIn(true);setError('');try{if(onSignIn)await onSignIn();else{await window.ancientSources.signInCodex();refreshStatus(true)}}catch(e){setError(e instanceof Error?e.message:'Codex sign-in failed')}finally{setSigningIn(false)}}
  return <section className="chat">
    <header className="section-header"><div><h2>Codex</h2><CodexState status={displayStatus} language={language}/></div><div className="chat-head-actions">
      {window.ancientSources.connectCodexApplication&&<button disabled={busy||connectingApplication} onClick={()=>void connectApplication(true)}>{language==='ko'?(connectingApplication?'연결 확인 중…':'ChatGPT 앱 선택…'):(connectingApplication?'Checking connection…':'Select ChatGPT app…')}</button>}
      {displayStatus?.authentication.state !== 'signed_in' && displayStatus?.authentication.state !== 'codex_missing' && <button disabled={signingIn} onClick={signIn}>{signingIn?t(language,'signingIn'):t(language,'signIn')}</button>}
      {window.ancientSources.connectCodexApplication&&displayStatus?.authentication.state==='codex_missing'&&<button disabled={busy||connectingApplication} onClick={()=>void connectApplication(true,'cli')}>{language==='ko'?'Codex CLI 선택…':'Select Codex CLI…'}</button>}
      <button disabled={busy} onClick={()=>refreshStatus(true)}>{t(language,'refreshStatus')}</button>
      {displayStatus?.authentication.state==='signed_in'&&onSignOut&&<button disabled={busy} onClick={()=>void onSignOut()}>{t(language,'signOut')}</button>}
    </div></header>
    {/* Toolbar row: model controls on the left; compact conversation selector, delete and new on the right. */}
    <div className="chat-toolbar">
      <CodexModelPicker language={language} busy={busy} onPendingChange={setModelPreferencePending}/>
      <div className="conversation-controls">
        {typeof window.ancientSources?.listConversations==='function'&&<select className="conversation-select" aria-label={t(language,'conversations')} value={session.messages.length?session.id:''} onChange={event=>{if(event.target.value)void openConversation(event.target.value)}}>
          {session.messages.length===0&&<option value="">{t(language,'untitledConversation')}</option>}
          {conversations.map(item=><option key={item.id} value={item.id}>{item.title||t(language,'untitledConversation')}</option>)}
        </select>}
        {confirmDelete===session.id
          ?<button type="button" className="conversation-delete confirm" onClick={()=>void removeConversation(session.id)} onBlur={()=>setConfirmDelete(null)} autoFocus>{language==='ko'?'삭제 확인':'Confirm'}</button>
          :<button type="button" className="conversation-delete" disabled={!conversations.some(item=>item.id===session.id)} onClick={()=>setConfirmDelete(session.id)}>{t(language,'deleteConversation')}</button>}
        <button type="button" onClick={createConversation}>{t(language,'new')}</button>
      </div>
    </div>
    <div className="messages" ref={messagesRef}>{session.messages.length === 0 && <div className="empty-state"><h3>{language==='ko'?'Codex 코퍼스 연구':'Corpus research with Codex'}</h3><p>{language==='ko'?'코퍼스를 선택하면 Codex가 읽기 전용 Research Root의 SQLite 데이터베이스를 조사합니다.':'Select corpora, then Codex investigates SQLite databases inside the read-only Research Root.'}</p></div>}{session.messages.map(m => <article className={`message ${m.role}`} key={m.id}><div className="message-role">{m.role === 'assistant' ? 'AI' : (language==='ko'?'사용자':'User')}</div><div className="markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown></div>{m.sourceVerificationRecommended && (m.sourceVerification?.state === 'source_unavailable' || m.sourceVerification?.state === 'source_verification_required') && <p className="verification">Source verification recommended</p>}{m.researchActivity&&<SavedActivity activity={m.researchActivity} onEvidence={()=>setEvidence(m)} language={language}/>} {m.queriesExecuted?.length ? <button onClick={() => setEvidence(m)}>{t(language,'evidence')} ({m.queriesExecuted.length})</button> : null}</article>)}
      {busy && busySessionId===session.id && <section className="research-progress" aria-live="polite"><header><strong>{t(language,'researching')}</strong><time>{t(language,'elapsed')}: {elapsedLabel(elapsedMs)}</time></header>{progress.length?<ActivitySteps steps={progress} elapsedMs={elapsedMs} live language={language}/>:<p className="muted">{language==='ko'?'Codex 요청을 시작하는 중…':'Starting Codex request…'}</p>}</section>}
    </div>
    {error && <div className="error-banner">{error}</div>}<div className="composer"><textarea ref={composerRef} placeholder={t(language,'ask')} value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e => { if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();void send()} }}/><SpecialCharacterPalette activeCorpora={selected} compact closeSignal={paletteCloseSignal} onInsert={character=>{const element=composerRef.current,inserted=insertAtSelection(input,character,element?.selectionStart??input.length,element?.selectionEnd??input.length);setInput(inserted.value);window.setTimeout(()=>{element?.focus();element?.setSelectionRange(inserted.cursor,inserted.cursor)},0)}}/>{busy&&busySessionId===session.id?<button className="destructive-text" onClick={()=>activeOperation.current&&window.ancientSources.cancelCodex(activeOperation.current)}>Cancel</button>:<button className="primary" disabled={!displayStatus?.ready||modelPreferencePending||busy} title={busy?t(language,'conversationBusy'):undefined} onClick={send}>{t(language,'send')}</button>}</div><footer className="export-bar"><label><input type="checkbox" checked={includeSql} onChange={e=>setIncludeSql(e.target.checked)}/> {t(language,'includeSql')}</label><button onClick={()=>exportChat('markdown')}>{t(language,'exportMd')}</button><button onClick={()=>exportChat('pdf')}>{t(language,'exportPdf')}</button></footer>
    {evidence && <div className="drawer"><header><h3>Evidence & Method</h3><button onClick={()=>setEvidence(null)}>Close</button></header><section className="source-verification-list"><h4>Source Verification</h4>{evidence.sourceVerification?.evidence?.length?evidence.sourceVerification.evidence.map(item=><article className={`source-card ${item.state}`} key={item.id}><h5>{corpusById(item.corpusId)?.label} · {item.reference??item.kind}</h5><p><strong>Database</strong> ✓ SQLite evidence</p><p><strong>Source</strong> {item.state==='source_verified'?'✓ Verified':item.state==='source_mismatch'?'⚠ Difference detected':'○ Not verified'}</p>{item.sourceFile&&<code>{item.sourceFile}</code>}{item.excerpt&&<details><summary>Open Source Viewer</summary><pre>{item.excerpt}</pre>{item.databaseValue&&<p>SQLite value: {item.databaseValue}</p>}<button onClick={()=>item.sourceFile&&window.ancientSources.revealSource(item.sourceFile)}>Reveal in Finder</button></details>}</article>):<p className="muted">Source ○ Not checked</p>}</section>{evidence.queriesExecuted?.map(q=><EvidenceCard key={q.queryId} evidence={q}/>)}</div>}
  </section>
}

export type WorkspaceMode='local'|'codex'|'library'
export interface WorkspacePaneState { id:PaneId;selected:CorpusId[];mode:WorkspaceMode;mountedModes:WorkspaceMode[];corpusOptions:CorpusOptions;requestedLexicalSearch:LexicalSearchRequest|null;pendingDocument:{id:string;location:DocumentLocation;remember?:boolean}|null;libraryFontScale:LibraryFontScale;libraryReadingWidth:number }
export const cloneCorpusOptions=(value:CorpusOptions):CorpusOptions=>structuredClone(value)
