import type {DocumentLocation} from './types'

/** Library [구절 검색]: Korean/English translation search inside one corpus, optionally narrowed to the open book/chapter. */
export type VerseSearchCorpus='bhs'|'nt'|'mishnah'|'dss'|'ugaritic'|'extra_biblical'|'oracc'|'egyptian'|'classical_greek'
export const VERSE_SEARCH_CORPORA:readonly VerseSearchCorpus[]=['bhs','nt','mishnah','dss','ugaritic','extra_biblical','oracc','egyptian','classical_greek']
export interface VerseSearchRequest{corpusId:VerseSearchCorpus;query:string;page:number;pageSize:number
  /** BHS/NT book code (and chapter) */ book?:string;chapter?:number|string
  /** Mishnah tractate or chapter (chapters.id) */ tractateId?:number;chapterId?:number
  /** DSS designation or Ugaritic KTU tablet */ document?:string
  /** IIP identifier or ETCBC document designation */ extraDocument?:string
  oraccProject?:string;oraccSubproject?:string;oraccDocumentId?:number;
  collectionLanguage?:string;collectionGroup?:string
  collectionCatalogView?:'genre';collectionSource?:'iip'|'etcbc';collectionGenre?:string
  /** Visible Ugarit catalog group (KTU 1, 2, or 3), independent of a previously opened tablet. */ ktuGroup?:number
  /** Egyptian catalog period / genre keys */ egyptianEra?:string;egyptianGenre?:string
  /** Classical Greek catalog: period / genre keys, author or work row id */ classicalEra?:string;classicalGenre?:string;classicalAuthorId?:number;classicalWorkId?:number}
export interface VerseSearchHit{key:string;language:'ko'|'en'|'de';edition:string;text:string;location:DocumentLocation;book?:string;chapter?:number;verse?:number;title?:string}
export interface VerseSearchResult{hits:VerseSearchHit[];total:number;error?:string}
