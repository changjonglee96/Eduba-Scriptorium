export type CorpusId = 'bhs' | 'aleppo' | 'bdb' | 'lsj' | 'dss' | 'dss_extrabiblical' | 'cairo_geniza' | 'extra_biblical' | 'sp' | 'targum' | 'syriac' | 'mishnah' | 'ugaritic' | 'oracc' | 'cdli' | 'hittite' | 'egyptian' | 'lxx' | 'nt' | 'classical_greek'
export type CorpusState = 'checking' | 'available' | 'missing' | 'invalid'
export type Theme = 'system' | 'light' | 'dark' | 'terracotta' | 'maine-forest' | 'eduba-light' | 'eduba-dark'
export type UiLanguage = 'ko' | 'en'
export type SearchType = 'general' | 'surface' | 'normalizedSurface' | 'lemma' | 'root' | 'meaning' | 'morphology' | 'fullText' | 'reference'
export type SearchOperator = 'equals' | 'contains' | 'startsWith' | 'endsWith'

export interface CorpusDefinition {
  id: CorpusId
  label: string
  filename: string
  filenameAliases?: string[]
  sourceRoots: string[]
  preferredRelations: string[]
  semanticFields: Record<SearchType, string[]>
  capabilities: SearchCapabilities
  kind?: 'corpus' | 'reference'
  selectableAsCorpus?: boolean
  supportsLibrary?: boolean
  sourceDescriptors?: Array<{ root: string; kind: SourceReaderKind; label: string }>
}
export interface SearchCapabilities { lemma: boolean; root: boolean; glossSearch: boolean; surface: boolean; normalizedSurface: boolean; morphology: boolean; fullText: boolean }

export interface SourceRootStatus { relativePath: string; path: string; available: boolean; error?: string }

export interface CorpusStatus {
  id: CorpusId
  label: string
  expectedFilename: string
  state: CorpusState
  path?: string
  error?: string
  tables?: number
  views?: number
  sourceRoots: SourceRootStatus[]
}

export interface ColumnInfo { name: string; type: string; notNull: boolean; primaryKey: boolean; defaultValue: unknown }
export interface RelationInfo { name: string; type: 'table' | 'view'; columns: ColumnInfo[] }
export interface DatabaseSchema {
  corpusId: CorpusId
  tables: RelationInfo[]
  views: RelationInfo[]
  indexes: Array<{ name: string; table: string; unique: boolean; columns: string[] }>
  foreignKeys: Array<{ table: string; from: string; toTable: string; to: string }>
}

export interface QueryRequest { queryId?:string; readerWindow?:{offset?:number;targetUnitId?:string|number}; corpusId: CorpusId; sql: string; params?: unknown[]; maxRows?: number; timeoutMs?: number }
export interface QueryResult {
  readerPage?:{offset:number;previousOffset?:number;nextOffset?:number}
  queryId: string
  corpusId: CorpusId
  columns: string[]
  rows: Record<string, unknown>[]
  rowCount: number
  truncated: boolean
  durationMs: number
  sql: string
  params: unknown[]
}

export type ContextType='line'|'verse'|'sentence'|'passage'
export interface ContextTokenAnalysis { id?:number; rank?:number; selected?:boolean|number; lemma?:string; root?:string; meaning?:string; morphology?:string; partOfSpeech?:string; source?:string }
export interface BdbEntrySummary { entryId:number; parentEntryId?:number; headword:string; shortDefinition?:string; partOfSpeech?:string; language?:string; mappingStatus:string; isPreferred:boolean; location:DocumentLocation }
/** One DSS letter with the edition's sign-level marks (DSS TF `signs`): r reconstructed by the editor, u uncertain reading (degree),
 *  lac lacuna, c scribal correction (degree), x removed by the scribe, v vacat, alt part of an alternative reading, paleo Paleo-Hebrew script. */
export interface DssSign { g:string; /** illegible trace (◦) */ ill?:1; r?:1; u?:number; lac?:1; c?:number; x?:1; v?:1; alt?:1; paleo?:1 }
/** Targum source mark on a word (ETCBC Targum segment type): variant, addition, editorial/scribal deletion, interlinear, marked text, … */
export type TargumMark='variant'|'addition'|'editorial_deletion'|'scribal_deletion'|'interlinear'|'marked_text'|'broken_text'|'incomplete'
export interface ContextToken { dssSigns?:DssSign[]; targumMarks?:TargumMark[]; /** Exact AED-TEI source markup, preserved unchanged; the renderer projects its manuscript spans. */ egyptianTeiRawXml?:string; aedTeiLemmaId?:string; aedTeiMorphologyRaw?:string; id:string|number; position:number; surface:string; trailer?:string; normalized?:string; scriptForm?:string; lemma?:string; meaning?:string; morphology?:string; root?:string; partOfSpeech?:string; analysisSource?:string; language?:string; annotationSource?:string; sourcePrediction?:string; sourceParsing?:string; structuralMarkers?:string; sourceNodeId?:string|number; analysisStatus?:'selected'|'sole_candidate'|'multiple_candidates'|'unannotated'; glossLanguage?:string; candidateAnalyses?:ContextTokenAnalysis[]; bdbEntries?:BdbEntrySummary[]; bdbMappingState?:'exact'|'ambiguous'|'unmatched'; alignmentRelations?:Array<{alignmentGroupId:number;relationType?:string;isOmission?:boolean;isAddition?:boolean;isTransposition?:boolean;isContinuation?:boolean;hasRetroversion?:boolean}>; lxxCorrespondence?:Array<{wordId:number;surface:string;lemma?:string;meaning?:string;morphology?:string;partOfSpeech?:string;relationType?:string;mappingStatus?:string;alignmentGroupId?:number;isOmission?:boolean;isAddition?:boolean;isTransposition?:boolean;isContinuation?:boolean;hasRetroversion?:boolean}>; mtCorrespondence?:Array<{bhsWordId?:number;surface?:string;lemma?:string;relationType?:string;mappingStatus?:string;edition?:string;alignmentGroupId?:number;isOmission?:boolean;isAddition?:boolean;isTransposition?:boolean;isContinuation?:boolean;hasRetroversion?:boolean}> }
export interface CatssLxxToken { id:number; surface:string; alignmentGroupId:number; memberId:number; memberOrder:number; sourceOrder:number; edition?:string; canonicalWordId?:number; lemma?:string; meaning?:string; morphology?:string; partOfSpeech?:string; mappingStatus?:string; relationType?:string; isOmission?:boolean; isAddition?:boolean; isTransposition?:boolean; isContinuation?:boolean; hasRetroversion?:boolean; rawValue?:string; notes?:import('./catssNotes').CatssNote[]; placeholder?:boolean; /** LXX plus: a Greek group with no MT word to anchor it (no MT column or only a retroversion), placed in CATSS source order */ lxxPlus?:boolean }
export interface ParallelTranslations { KRV?:string; WEB?:string; alignment?:Partial<Record<'KRV'|'WEB',string>> }
export interface DocumentLocation {
  /** One-shot Search entry presentation; never part of passage/token identity. */
  selectToken?:boolean
  correspondingGreek?:DocumentLocation
  /** Optional Library shelfmark/name-prefix folder; never part of relation identity. */
  collectionCatalogView?:'genre'
  collectionSource?:import('./collectionCatalog').CollectionCatalogSource
  collectionGenre?:string
  collectionGroup?:string
  /** The Library catalog that listed this document when it belongs to another corpus (ORACC Ugaritic texts in the Ugarit catalog):
   *  previous/next follow that catalog and the Library button returns to it. Never part of passage/token identity. */
  catalogCorpus?:CorpusId
  /** Optional Library language scope; never part of passage/token identity. */
  collectionLanguage?:'he'|'arc'|'grc'|'other'
  readerOffset?:number; corpusId:CorpusId; documentId?:string|number; documentOccurrenceId?:number; workId?:string|number; editionId?:string|number; book?:string; chapter?:string|number; tablet?:string; surface?:string; column?:string; line?:string; verse?:string|number; section?:string; contextUnitId:string|number; tokenId:string|number; tokenPosition:number
}
export interface CorpusContext {
  type:ContextType; primaryText:string; secondaryText?:string; translation?:string; translationAttribution?:string; translationSourceUrl?:string; translationLicense?:string; primaryLabel:string; secondaryLabel?:string; translationLabel?:string; reference:string; contextUnitId:string|number; source:string; targetTokenId:string|number; targetTokenPosition:number; tokens:ContextToken[]; location:DocumentLocation
}
export interface DelitzschVerse { text?: string; sourceRefs: string[]; includedIn?: string }
/** One word of an SP/DSS witness line in the BHS Reader; `after` is the joiner ('' after a one-letter prefix). Mark-only words ([…], ׃) have no id. */
export interface WitnessWord { /** Indexed lexical form, separate from manuscript display. */ searchForm?:string; /** MAM notes beyond the apparatus (Aleppo only). */ masorahNotes?:import('./aleppoNotes').AleppoNote[]; dssSigns?:DssSign[]; text:string; after:string; id?:number; differs?:boolean; lemma?:string; meaning?:string; partOfSpeech?:string; morphology?:string; sourcePrediction?:string; sourceParsing?:string; apparatus?:AleppoApparatus[] }
/** One Aleppo-relevant MAM apparatus note (aleppo.sqlite `apparatus`). Only `differsFromLeningrad==='true'` is underlined. */
export interface AleppoApparatus { id:number; wordIds:number[]; kind:'reading'|'apparatus_only'; siglum:string; readingStatus:'direct'|'anomalous'|'uncertain'|'reconstructed'; marker:'*'|'!'|'?'|'R'
  aleppoReading?:string; statedReading?:string; leningradReading?:string; leningradSource:'apparatus'|'bhs'|'none'; mamReading?:string
  differsFromLeningrad:'true'|'false'|'unknown'; variantType?:string; certainty:string; apparatusOriginal:string; comment?:string; applied:boolean }
export interface DssWitness { designation:string; text:string; words?:WitnessWord[] }
/** Separate witness compositions; these translations are not canonical KRV/WEB verses. */
export interface SupplementaryPassage {
  workKey:'ps151_lxx'|'ps151a_dss'|'ps151b_dss'
  titleKo:string
  titleEn:string
  sourceReference:string
  sourceWordIds?:number[]
  isTitle?:boolean
  translations?:{ko?:string;en?:string}
  /** BHS Reader Psalm 151: an LXX verse row carrying its approximate 11Q5 parallel. */
  parallelRow?:boolean
  parallelReference?:string
}
export interface DocumentReaderUnit { canonicalTextMissing?:boolean; supplementary?:SupplementaryPassage; /** Edition-specific Greek additions hidden from the main reading until expanded. */ editionAdditions?:Array<{edition:'JoshB';reference:string;text:string;tokens:CatssLxxToken[];afterReference?:string}> }
export interface DocumentReaderUnit { /** Source side/column header displayed only in the line gutter. */ labelOnly?:boolean }
/** Source-declared scope for a native translation, never a parallel-passage draft. */
export interface TranslationPlacement { kind:'block'|'document'; startUnitId:string|number }
export interface DocumentReaderUnit { translationPlacement?:TranslationPlacement }
export interface DocumentReaderUnit { /** Separate, non-canonical witness translations; never attributed to KRV/WEB. */ supplementaryWitnessTranslations?:{lxx?:{ko?:string;en?:string};dss?:{ko?:string;en?:string}} }
/** One cuneiform sign of an ORACC line: from ORACC ('direct') or the corpus-derived name/value map; 'missing' = not identifiable. */
export interface CuneiformSign { text:string; source:'direct'|'name'|'value'|'missing'; broken?:'damaged'|'missing'; value?:string; /** ORACC sign name (e.g. LUGAL) */ name?:string; wordStart?:boolean }
/** One Egyptian word in hieroglyphs with the source's own sign codes (shown when a glyph is clicked). */
export interface ScriptWord { text:string; word?:string; gardiner?:string; inventory?:string }
export interface DocumentReaderUnit { sourceTextMarks?:SourceTextMark[]; cuneiform?: CuneiformSign[]; /** Hittite line cuneiform / Egyptian hieroglyphs */ scriptText?: string; scriptWords?: ScriptWord[]; scriptLanguage?: string; delitzsch?: DelitzschVerse; spText?: string; spWords?: WitnessWord[]; aleppoWords?:WitnessWord[]; dssWitnesses?:DssWitness[]; id:string|number; groupLabel?:string; label:string; primaryText:string; safeHtml?:string; secondaryText?:string; translation?:string; translationAttribution?:string; translationSourceUrl?:string; translationLicense?:string; translationLanguageCode?:string; sourceTranslations?:Array<{id:number;languageCode:string;languageLabel:string;text:string;attribution?:string;sourceUrl?:string;license?:string;/** Curated EN/KO added for a parallel passage: parallel popups follow the Reader's translation switches. */parallelPassage?:boolean}>; parallelTranslations?:ParallelTranslations; catssLxxText?:string; catssLxxAvailable?:boolean; catssLxxTokens?:CatssLxxToken[]; tokens:ContextToken[] }
export interface ExternalTranslationUnit { id:number;lineId:number;targetUnitId:string|number;lineLabel?:string;text:string;languageCode:string;languageLabel:string;alignmentStatus:string }
export interface ExternalTranslationOccurrence { occurrenceId:number; ordinal:number; designation?:string; alignment:'full'|'partial'; mappedLineCount:number; sourceLineCount:number; translations:ExternalTranslationUnit[]; location?:DocumentLocation }
export interface ExternalTranslationLayer { sourceCorpus:'cdli'; documentId:string; occurrences:ExternalTranslationOccurrence[] }
export interface BdbScriptureReference { referenceId:number;rawCitation:string;sourceReferenceValue?:string;parseStatus:string;location?:DocumentLocation }
export interface DocumentReaderData { delitzschAvailable?:boolean; aleppoSigla?:Array<readonly [siglum:string,meaning:string]>; spAvailable?:boolean; dssAvailable?:boolean; aleppoAvailable?:boolean; greekLexicon?:import('./greekLexicon').GreekLexiconArticle; readerPage?:{offset:number;previousOffset?:number;nextOffset?:number}; translationWarning?:string; corpusId:CorpusId; title:string; subtitle?:string; source:string; metadata:Record<string,unknown>; units:DocumentReaderUnit[]; location:DocumentLocation; previous?:DocumentLocation; next?:DocumentLocation; truncated?:boolean; translationQueryCount?:number; translationQueryMs?:number; externalTranslations?:ExternalTranslationLayer; scriptureReferences?:BdbScriptureReference[]; crossReferences?:Array<{corpusId:CorpusId;label:string;location?:DocumentLocation;locations?:Array<{label:string;location:DocumentLocation}>;occurrenceCount:number}> }
export interface DocumentReaderRequest { corpusId:CorpusId; location:DocumentLocation; passageOnly?:boolean }
export interface DocumentReaderData { sourceNotes?:Array<{id:string;title:string;text:string;url?:string}> }
export interface SourceTextMark {id:string;kind:string;symbol:string;title:string;attributes:Record<string,string>;text:string}
export interface ContextToken {sourceTextMarks?:SourceTextMark[];sourceTextParts?:Array<{text:string;kinds:string[]}>}

export type LibraryEntryKind='group'|'book'|'chapter'|'author'|'work'|'document'
export interface LibraryEntry {
  key:string
  label:string
  subtitle?:string
  kind:LibraryEntryKind
  metadata?:Record<string,unknown>
  child?:LibraryBrowseRequest
  location?:DocumentLocation
}
export interface LibraryBrowseRequest {
  corpusId:CorpusId
  level?:string
  parent?:Record<string,string|number>
  page?:number
  pageSize?:number
  query?:string
  currentLocation?:DocumentLocation
  filters?:{project?:string;subproject?:string;language?:string;period?:string;scope?:string}
}
export interface LibraryBrowseResult {
  /** Unique documents represented by this catalogue; independent of folder pagination. */
  documentCount?:number
  differenceTypes?:Array<{value:string;count:number}>
  entries:LibraryEntry[]
  total:number
  page:number
  pageSize:number
  hierarchy:string[]
  queryMs:number
}

export interface SearchCondition { id: string; field: SearchType; operator: SearchOperator; value: string }
export interface ContextToken { masorahNotes?:import('./aleppoNotes').AleppoNote[]; editorialNote?:{kind:'addition'|'variant';text:string}; apparatus?:AleppoApparatus[]; differs?:boolean; catssNotes?:import('./catssNotes').CatssNote[]; lxxPlus?:boolean }
export interface AleppoApparatus { translationKo?:string; translationEn?:string }
export interface DocumentReaderUnit { targumVersions?:Array<{edition:string;sourceReference:string;tokens:ContextToken[];text:string}> }
export interface DocumentReaderData { targumAvailable?:boolean }
/** The same tablet in the other corpus (Ugarit ↔ ORACC), opened by the [View in …] button beside the translation toggles. */
export interface DocumentReaderData { counterpart?:DocumentLocation; /** Corpus that Search this form/lemma uses when it is not the Reader's own (ORACC Ugaritic texts → Ugarit) */ searchCorpus?:CorpusId }
export interface ReaderPreferences { egyptianGerman?:boolean; egyptianEnglish?:boolean; egyptianKorean?:boolean; ancientKorean?:boolean; ancientEnglish?:boolean; extraBiblicalKorean?:boolean; extraBiblicalEnglish?:boolean; dssKorean?:boolean; dssEnglish?:boolean; ugariticKorean?:boolean; ugariticEnglish?:boolean; bhsMishnah?:boolean; bhsTg?:boolean; mishnahEnglish?:boolean; mishnahKorean?:boolean; mishnahBhs?:boolean; showKoreanInEnglishUi?:boolean; verseStyle?:'separators'|'selection'; verseClickHighlight?:boolean }
export type HittiteMorphologySource = 'selected'|'all_candidates'
export type DssMorphologySource = 'preferred'|'abegg'|'etcbc'|'all'
export interface CorpusOptions {
  hittite: { morphologySource: HittiteMorphologySource; language: string|'all' }
  oracc: { projectIds: number[]; subprojectIds: number[]; languageCodes: string[]; periods: string[]; /** ORACC texts searched with another corpus (Ugaritic texts of the Ugarit catalog) */ excludeTextIds?: number[] }
  dss: { morphologySource: DssMorphologySource; corpusScope: 'dss'|'extrabiblical'|'all' }
}
export interface OraccInventory {
  projects: Array<{ id: number; project: string; subproject?: string; label: string }>
  languageCodes: Array<{ code: string; label: string }>
  periods: string[]
}
export interface SimpleSearchRequest { corpusIds: CorpusId[]; conditions: SearchCondition[]; page: number; pageSize: number; mode?: 'general'|'strict'; maxPreview?: number; corpusOptions?: Partial<CorpusOptions>; bookScopes?:Partial<Record<CorpusId,string>>; exactHebrewForm?:boolean; hittite?: { morphologySource?: HittiteMorphologySource; language?: string|'all' } }
export interface SearchBook { id:string; label:string; scope?:string }
export type { AnnotationTarget,UserAnnotation } from './annotations'
export interface LxxProfileFilters { surface?: boolean; book?: string; edition?: string; correspondenceLemma?: string }
export interface LxxProfileEntry { greekLemma: string; meaning?: string; alignedBhsOccurrenceCount: number; greekOccurrenceCount: number; percentage: number; references: string[] }
export interface LxxHebrewProfile { direction: 'hebrew-to-greek'; hebrewLemma: string; totalBhsOccurrences: number; confidentlyMappedOccurrences: number; omissionCount: number; ambiguousCount: number; unmatchedCount: number; entries: LxxProfileEntry[]; book?: string; edition?: string }
export interface LxxGreekProfileEntry { hebrewLemma: string; alignedOccurrenceCount: number; percentage: number; references: string[] }
export interface LxxGreekProfile { direction: 'greek-to-hebrew'; greekLemma: string; totalGreekOccurrences: number; confidentlyMappedOccurrences: number; entries: LxxGreekProfileEntry[]; book?: string; edition?: string }
export interface LxxCorrespondenceOccurrence { reference: string; mtReference?: string; greekLocation?: DocumentLocation; hebrewLocation?: DocumentLocation; hebrewForm?: string; hebrewLemma?: string; greekForm?: string; greekLemma?: string; meaning?: string; edition?: string; relationType?: string; mappingStatus?: string; alignmentGroupId?: number }
export interface SearchSuggestion { value: string; distinctWords: number; note?: string }
export interface CorpusSearchResult { corpusId: CorpusId; result?: QueryResult; total: number; relation?: string; fieldMap?: Partial<Record<SearchType, string>>; resultUnit?:'tokens'|'lexical_entries'; searchInterpretation?:'lxx-hebrew-form'|'lxx-hebrew-lemma'; error?: string; errorCode?: 'unsupported_field'; fallbackField?: SearchType; searchDescription?: string; suggestions?: SearchSuggestion[] }

export interface TranslationVisibility { KRV:boolean; WEB:boolean }
export interface ReaderPreferences { translationVisibility:{ bhs:TranslationVisibility; nt:TranslationVisibility }; bhsOriginal?:boolean; ntOriginal?:boolean; oraccCdliEnglish?:boolean; bhsCatssLxx?:boolean; bhsAleppo?:boolean; bhsSp?:boolean; bhsDss?:boolean; memoMargin?:boolean; ntDelitzsch?:boolean }
export interface CodexPreferences { model?:string; reasoningEffort?:string }
export interface CodexModel { model:string; displayName:string; supportedReasoningEfforts:string[] }
export interface AppSettings { codexAppPath?:string; codexExecutablePath?:string; schemaVersion: number; researchRoot: string | null; theme: Theme; language: UiLanguage; reader:ReaderPreferences; codex?:CodexPreferences; libraryCatalogView?:'book'|'list'; memoFontSize?:number; memoStyle?:MemoStyle; memoPlacement?:MemoPlacement; memoWidth?:number; /** paper look for bookmarked verses/documents (default off) */ bookmarkPaper?:boolean; /** Parallels rail: target groups switched off in Settings › Parallels */ parallelHiddenGroups?:import('./userParallels').ParallelGroup[]; }
/** Verse memo look: plain margin note (A) or sticky note (B). */
export type MemoStyle='margin'|'postit'
/** Where verse memos go: by available whitespace (auto), always in the left margin, or always under the verse. */
export type MemoPlacement='auto'|'left'|'below'
export interface EvidenceMetadata {
  purpose: string
  conditions?: Array<{ field: string; operator?: string; value: string }>
  countUnit?: string
  deduplication?: string
  annotationLayers?: string[]
  notes?: string[]
  excludedLayers?: string[]
  procedure?: string[]
}
export interface QueryEvidence extends QueryResult { error?: string; metadata?: EvidenceMetadata }
export type SourceVerificationState = 'database_evidence_sufficient' | 'database_only' | 'source_available' | 'source_verified' | 'source_mismatch' | 'source_not_found' | 'source_parse_error' | 'source_unavailable' | 'source_verification_required' | 'source_not_required'
export type SourceReaderKind = 'text'|'markdown'|'json'|'xml'|'tf'
export interface SourceReadRequest { id: string; corpusId: CorpusId; root: string; kind: SourceReaderKind; relativePath?: string; fileName?: string; query?: string; reference?: string; nodeId?: number; feature?: string; expected?: string; contextLines?: number }
export interface SourceEvidence { id: string; corpusId: CorpusId; kind: SourceReaderKind; state: 'source_verified'|'source_mismatch'|'source_not_found'|'source_parse_error'; sourceFile?: string; sourceVersion?: string; reference?: string; excerpt?: string; rawValue?: string; databaseValue?: string; matched?: boolean; note?: string }
export interface SourceVerificationResult { state: SourceVerificationState; required: boolean; corpora: CorpusId[]; sourceFiles?: string[]; evidence?: SourceEvidence[]; note?: string }
export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: string
  selectedCorpora: CorpusId[]
  queriesExecuted?: QueryEvidence[]
  verificationLevel?: string
  sourceVerificationRecommended?: boolean
  sourceVerification?: SourceVerificationResult
  researchActivity?: ResearchActivity
}
export interface ChatSession {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  researchRoot: string | null
  selectedCorpora: CorpusId[]
  backend: 'codex'
  model?: string
  threadId?: string
  messages: ChatMessage[]
}
export interface ConversationSummary { id: string; title: string; createdAt: string; updatedAt: string; messageCount: number }
export type AuthenticationState = 'checking' | 'signed_in' | 'signed_out' | 'authenticating' | 'error' | 'codex_missing'
export type CodexServiceState = 'checking' | 'reachable' | 'unavailable' | 'error'
export type ResearchBackendState = 'checking' | 'ready' | 'sqlite_error' | 'database_unavailable' | 'codex_error'
export interface CodexStatus {
  authentication: { state: AuthenticationState; method?: 'chatgpt' | 'api_key' | 'access_token' | 'unknown'; accountIdentifier?: string; detail?: string }
  service: { state: CodexServiceState; detail?: string; checkedAt?: string }
  backend: { state: ResearchBackendState; sqliteHealthy: boolean; availableCorpusCount: number; detail?: string }
  ready: boolean
  sdkAvailable: boolean
  /** Which external Codex executable is in use; `found:false` means none is installed (not an authentication failure). */
  executable?: { found: boolean; path?: string; source?: string }
}
export type ResearchProgressPhase = 'preparing' | 'planning' | 'querying' | 'validating' | 'verifying_source' | 'writing' | 'complete'
export type ResearchActivityStepStatus = 'running' | 'completed' | 'warning' | 'failed'
export interface ResearchActivityStep {
  id: string
  type: ResearchProgressPhase
  label: string
  corpusId?: CorpusId
  startedAt: string
  completedAt?: string
  durationMs?: number
  status: ResearchActivityStepStatus
  resultSummary?: string
  queryId?: string
  error?: string
  phaseId?: string
}
export interface ResearchActivityPhase { id: string; phaseNumber: number; label: string; description?: string; startedAt: string; completedAt?: string; durationMs?: number; status: ResearchActivityStepStatus; steps: ResearchActivityStep[] }
export interface ResearchActivity {
  startedAt: string
  completedAt: string
  totalDurationMs: number
  status: 'completed' | 'failed'
  steps: ResearchActivityStep[]
  phases?: ResearchActivityPhase[]
}
export interface ResearchProgressEvent {
  operationId: string
  step: ResearchActivityStep
  elapsedMs: number
}
export interface CodexRequest { session: ChatSession; prompt: string; selectedCorpora: CorpusId[]; corpusOptions?: Partial<CorpusOptions>; operationId?: string; uiLanguage?: UiLanguage }
export interface CodexResponse { content: string; threadId?: string; evidence: QueryEvidence[]; sourceVerificationRecommended: boolean; sourceVerification: SourceVerificationResult }
export interface ExportRequest { kind: 'csv' | 'markdown' | 'pdf'; suggestedName: string; content: string; html?: string }

export interface AncientSourcesApi {
  lookupGreekToken(corpus:'lxx'|'nt',tokenId:string|number):Promise<import('./greekLexicon').GreekLexiconMatch>
  lookupGreekForm(corpus:'lxx'|'nt',form:string):Promise<import('./greekLexicon').GreekLexiconMatch>
  getSettings(): Promise<AppSettings>
  readCuneiformFont(id: import('./cuneiformScript').CuneiformFontId): Promise<ArrayBuffer | null>
  chooseResearchRoot(): Promise<AppSettings>
  saveSettings(settings: AppSettings): Promise<AppSettings>
  detectCorpora(): Promise<CorpusStatus[]>
  getDatabaseSchema(corpusId: CorpusId): Promise<DatabaseSchema>
  getDatabaseStatuses(): Promise<CorpusStatus[]>
  runReadonlyQuery(request: QueryRequest): Promise<QueryResult>
  cancelQuery(queryId: string): Promise<boolean>
  simpleSearch(request: SimpleSearchRequest): Promise<CorpusSearchResult[]>
  getSearchBooks(corpusId:CorpusId):Promise<SearchBook[]>
  getUserParallels(corpusId:CorpusId,keys:string[],locations?:DocumentLocation[]):Promise<import('./userParallels').UserParallelsForUnits>
  listParallels(request:import('./userParallels').ParallelListRequest):Promise<import('./userParallels').ParallelListResult>
  deleteParallel(request:import('./userParallels').DeleteParallelRequest):Promise<void>
  listUserParallels():Promise<import('./userParallels').UserParallelRecord[]>
  createUserParallels(source:import('./userParallels').ParallelEndpoint,targets:import('./userParallels').ParallelEndpoint[]):Promise<import('./userParallels').CreateUserParallelsResult>
  deleteUserParallel(id:number):Promise<void>
  hideParallel(request:import('./userParallels').HideParallelRequest):Promise<void>
  unhideParallel(id:number):Promise<void>
  listHiddenParallels():Promise<import('./userParallels').HiddenParallel[]>
  listAnnotations(corpusId:CorpusId):Promise<import('./annotations').UserAnnotation[]>
  saveAnnotation(target:import('./annotations').AnnotationTarget,highlight:boolean,note:string,style?:import('./annotations').HighlightStyle,context?:import('./annotations').AnnotationContext):Promise<import('./annotations').UserAnnotation|null>
  listAllAnnotations():Promise<import('./annotations').UserAnnotation[]>
  setAnnotationContext(target:import('./annotations').AnnotationTarget,context:import('./annotations').AnnotationContext):Promise<boolean>
  getLxxHebrewProfile(lemma: string, filters?: LxxProfileFilters): Promise<LxxHebrewProfile>
  getLxxHebrewOccurrences(lemma: string, filters?: LxxProfileFilters, page?: number, pageSize?: number): Promise<{ rows: LxxCorrespondenceOccurrence[]; total: number }>
  getLxxGreekProfile(lemma: string, filters?: LxxProfileFilters): Promise<LxxGreekProfile>
  getLxxGreekOccurrences(lemma: string, filters?: LxxProfileFilters, page?: number, pageSize?: number): Promise<{ rows: LxxCorrespondenceOccurrence[]; total: number }>
  contextTranslations(request:DocumentReaderRequest):Promise<import('./contextTranslations').ContextTranslation[]>
  openDocument(request:DocumentReaderRequest):Promise<DocumentReaderData>
  getBhsParallels(book:string,chapter:number):Promise<import('./parallels').ParallelChapter>
  getParallelChapter(corpus:'bhs'|'nt',book:string,chapter:number):Promise<import('./parallels').ParallelChapter>
  getParallelPassage(book:string,chapter:number,verse:number):Promise<import('./parallels').ParallelPassage>
  getCrossPassage(corpus:'bhs'|'nt',book:string,chapter:number,verse:number):Promise<import('./parallels').ParallelPassage>
  getMishnahLinksForBhsChapter(book:string,chapter:number):Promise<import('./mishnahBhs').MishnahBhsChapter>
  searchVerseTranslations(request:import('./verseSearch').VerseSearchRequest):Promise<import('./verseSearch').VerseSearchResult>
  libraryTrail(location:DocumentLocation):Promise<Array<{request:LibraryBrowseRequest;label:string}>>
  getMishnahBhsPassage(segmentId:number):Promise<import('./mishnahBhs').MishnahBhsPassage>
  getBhsReferencesForMishnahChapter(chapterId:number):Promise<import('./mishnahBhs').BhsReferencesForMishnah>
  browseLibrary(request:LibraryBrowseRequest):Promise<LibraryBrowseResult>
  getOraccInventory(): Promise<OraccInventory>
  readSource(request: SourceReadRequest): Promise<SourceEvidence>
  revealSource(path: string): Promise<boolean>
  openExternal(url:string):Promise<boolean>
  exportFile(request: ExportRequest): Promise<{ saved: boolean; path?: string }>
  listConversations(): Promise<ConversationSummary[]>
  getConversation(id: string): Promise<ChatSession | null>
  saveConversation(session: ChatSession): Promise<ConversationSummary[]>
  deleteConversation(id: string): Promise<ConversationSummary[]>
  getActiveConversationId(): Promise<string | null>
  setActiveConversationId(id: string | null): Promise<void>
  connectCodexApplication?(force?:boolean,kind?:'application'|'cli'):Promise<{status:'selected'|'cancelled'|'error';appPath?:string;detail?:string}>
  getCodexStatus(checkService?: boolean): Promise<CodexStatus>
  getCodexModels():Promise<CodexModel[]>
  getCodexPreferences():Promise<CodexPreferences>
  saveCodexPreferences(preferences:CodexPreferences):Promise<CodexPreferences>
  signInCodex(): Promise<CodexStatus>
  signOutCodex(): Promise<CodexStatus>
  askCodex(request: CodexRequest, onProgress?: (progress: ResearchProgressEvent) => void): Promise<CodexResponse>
  cancelCodex(operationId: string): Promise<boolean>
  /** Cmd/Ctrl+W: return true when the renderer handled it (e.g. closed Split View); false lets the window close. */
  onCloseShortcut?(handler: () => boolean): () => void
  getAppVersion(): Promise<string>
  checkForUpdates?(): Promise<void>
}

declare global { interface Window { ancientSources: AncientSourcesApi } }

/** CUC (Ugaritic) sign-level marks, shown like the DSS letter marks: g Latin letter, s Ugaritic script glyph,
 *  r restored, lac missing, x excised, red redundant, rem editorial remark, u uncertain reading (KTU italic), alt alternative reading, cont continued onto the next line. */
export interface UgariticSign { g:string; s?:string; r?:1; lac?:1; x?:1; red?:1; rem?:1; u?:1; alt?:string; cont?:1 }
export interface ContextToken { ugSigns?:UgariticSign[] }
export interface DocumentReaderUnit { /** Ugaritic tablet side of this line (obv., rev., le.e., …) */ side?:string }

/** CUC morphological analysis of one Ugaritic word (best analysis; manually reviewed ones are flagged): morpheme division and grammar. */
export interface UgariticMorpheme { type:string; surface:string; analysis?:string; lemma?:string; root?:string; pos?:string; stem?:string; form?:string; person?:string; gender?:string; number?:string; case?:string; state?:string; voice?:string; suffix?:{person?:string;gender?:string;number?:string}; gloss?:string }
export interface UgariticAnalysis { reviewed?:1; others?:number; pos?:string; gender?:string; etymology?:string; dulatAnalysis?:string; dulatPos?:string; dulatGloss?:string; dulat?:{lemma?:string;homonym?:string;page?:string}; morphemes:UgariticMorpheme[] }
export interface ContextToken { ugAnalysis?:UgariticAnalysis }

/** A word that another word points to (NT referent / implied subject / semantic role), with where to open it. */
export interface WordPointer { surface:string; book:string; chapter:number; verse:number; location:DocumentLocation }
/** MACULA Greek discourse data of an NT word: what a pronoun refers to, the implied subject of a verb, a verb's semantic roles (A0 agent, A1 patient, A2 other), the pronoun type. */
export interface NtDiscourse { referents?:WordPointer[]; subject?:WordPointer[]; roles?:Array<{role:string;words:WordPointer[]}>; pronounType?:string }
/** BHSA pronominal suffix of a word (p1–p3, m/f, sg/pl). */
export interface BhsSuffix { person?:string; gender?:string; number?:string }
export interface ContextToken { ntDiscourse?:NtDiscourse; bhsSuffix?:BhsSuffix }
