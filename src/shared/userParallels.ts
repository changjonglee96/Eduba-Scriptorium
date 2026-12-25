import type { CorpusId,DocumentLocation } from './types'

/** Target groups for the Parallels rail: one dot colour per group (Settings › Parallels filters by group). */
export type ParallelGroup='ot'|'nt'|'dss'|'mishnah'|'cairo_geniza'|'extra_biblical'|'ugaritic'|'cuneiform'|'classical_greek'|'hittite'|'egyptian'
export const PARALLEL_GROUPS:ParallelGroup[]=['ot','nt','mishnah','dss','ugaritic','cuneiform','classical_greek','cairo_geniza','extra_biblical','hittite','egyptian']
const GROUP_OF:Partial<Record<CorpusId,ParallelGroup>>={bhs:'ot',aleppo:'ot',lxx:'ot',dss:'dss',sp:'ot',targum:'ot',syriac:'ot',nt:'nt',mishnah:'mishnah',cairo_geniza:'cairo_geniza',extra_biblical:'extra_biblical',dss_extrabiblical:'extra_biblical',ugaritic:'ugaritic',oracc:'cuneiform',cdli:'cuneiform',classical_greek:'classical_greek',hittite:'hittite',egyptian:'egyptian'}
export const parallelGroupOf=(corpusId:CorpusId):ParallelGroup|undefined=>GROUP_OF[corpusId]
export const parallelGroupLabel=(group:ParallelGroup,ko:boolean)=>({ot:ko?'구약':'Old Testament',nt:ko?'신약':'New Testament',dss:'DSS',mishnah:ko?'미쉬나':'Mishnah',cairo_geniza:ko?'카이로 게니자':'Cairo Geniza',extra_biblical:ko?'이스라엘 비문':'Inscriptions of Israel',ugaritic:ko?'우가릿':'Ugaritic',cuneiform:ko?'아카드':'Akkadian',classical_greek:ko?'그리스어':'Greek',hittite:ko?'히타이트':'Hittite',egyptian:ko?'이집트':'Egyptian'} as const)[group]
/** Alternate biblical witnesses do not get a generic rail; DSS is enabled for curated and cross-corpus links. */
const OT_WITNESSES=new Set<CorpusId>(['aleppo','sp','lxx','targum','syriac'])
export const parallelsSupported=(corpusId:CorpusId)=>Boolean(GROUP_OF[corpusId])&&!OT_WITNESSES.has(corpusId)
/** Corpora a user link can point to (lexicons are not texts; OT witnesses are linked through BHS). */
export const LINKABLE_CORPORA=(Object.keys(GROUP_OF) as CorpusId[]).filter(parallelsSupported)
/** The same Old Testament text in other witnesses: such pairs are not linked by hand. */
const OT_TEXTS=new Set<CorpusId>(['bhs','aleppo','sp','lxx','syriac'])
export const userLinkForbidden=(a:CorpusId,b:CorpusId)=>a!==b&&OT_TEXTS.has(a)&&OT_TEXTS.has(b)

/** A Reader unit's identity for links: Bible/Mishnah unit ids are globally unique; other corpora are scoped by document. */
export function unitLinkKey(location:Pick<DocumentLocation,'corpusId'|'documentId'|'documentOccurrenceId'>,unitId:string|number){
  // DSS Library entries carry the occurrence but omit the redundant document id.
  // Search/open routes may include it, so use a stable occurrence + line key.
  // dss_extrabiblical keeps its historical document-scoped key: its Library
  // and curated endpoints were created with that identity and still use it.
  if(location.corpusId==='dss')return JSON.stringify([null,location.documentOccurrenceId??null,String(unitId)])
  return ['bhs','nt','mishnah'].includes(location.corpusId)?String(unitId):JSON.stringify([location.documentId??null,location.documentOccurrenceId??null,String(unitId)])
}
export interface ParallelEndpoint {corpusId:CorpusId;key:string;label:string;location:DocumentLocation;excerpt?:string;referenceOnly?:boolean;referenceTranslations?:Partial<Record<'ko'|'en',string>>;referenceNoteKo?:string;referenceTranslationSource?:string}
/** One stored link seen from the side that was queried: `other` is the far end (links are bidirectional). */
/** `curated` links come from Parallels.sqlite (endpoint_links): they can now be deleted like any other link. */
export interface UserParallelLink {id:number;other:ParallelEndpoint;curated?:boolean;basis?:{kind:'direct'|'indirect'|'topic';evidence:string}}
export interface UserParallelRecord {id:number;source:ParallelEndpoint;target:ParallelEndpoint;createdAt:string}
/** Hidden-list key of a curated endpoint link (the far end). */
export const curatedLinkKey=(other:Pick<ParallelEndpoint,'corpusId'|'key'>)=>`e:${other.corpusId}:${other.key}`
export interface UserParallelsForUnits {available:boolean;byKey:Record<string,UserParallelLink[]>;hidden:Record<string,string[]>}
export interface HiddenParallel {id:number;sourceCorpus:CorpusId;sourceKey:string;targetKey:string;sourceLabel:string;targetLabel:string;hiddenAt:string}
export interface HideParallelRequest {sourceCorpus:CorpusId;sourceKey:string;targetKey:string;sourceLabel:string;targetLabel:string}
export interface CreateUserParallelsResult {created:number;skipped:Array<{label:string;reason:'duplicate'|'same'|'forbidden'}>}

export interface DeleteParallelRequest {source:ParallelEndpoint;target:ParallelEndpoint}
export interface ParallelListRequest {page?:number;pageSize?:number;query?:string;corpusId?:CorpusId;groupKey?:string;includeGroups?:boolean}
export interface ParallelListResult {records:UserParallelRecord[];total:number;page:number;pageSize:number;collectionTotal?:number;groups?:Array<{key:string;corpusId:CorpusId;book:string;total:number}>}
