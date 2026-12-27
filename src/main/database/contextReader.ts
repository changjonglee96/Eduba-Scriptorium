import {oraccDocumentTitle} from './oraccDocumentTitle'
import {bhsMorphology,oraccMorphology} from '../../shared/structuredMorphology'
import {documentBookTitle} from '../../shared/documentReference'
import {readableTargumMorphology} from '../../shared/targumMorphology'
import {readableEgyptianMorphology} from '../../shared/egyptianMorphology'
import {oraccTextsInUgaritCatalog,ugariticCatalogNeighbours,ugariticOraccCounterpart} from './ugariticOracc'
import {attachEgyptianTranslations} from './egyptianTranslation'
import {attachClassicalGreekTranslations} from './classicalGreekTranslation'
import {readableHittiteMorphology} from '../../shared/hittiteMorphology'
import {attachOraccCoveringTranslations,attachOraccTranslations,oraccTranslations} from './oraccTranslation'
import {sidecarPassageTranslations,storedTranslationsForCorpus} from './passageTranslationStore'
import {oraccProjectLabel,oraccPackageLabel} from '../../shared/oraccProjectNames'
import {dssDesignationCompare,isDssSectarianDuplicate} from '../../shared/collectionPresentation'
import {memoForFile,openPooledReadonly} from './readonlyPool'
import {dssFolderSequence} from './libraryBrowser'
import {readableDssMorphology} from '../../shared/dssMorphology'
import {readableNtMorphology} from '../../shared/ntMorphology'
import {readableMorphology} from '../../shared/readableMorphology'
import {readableLxxMorphology} from '../../shared/lxxMorphology'
import {loadAleppoChapter,loadAleppoSigla,loadSpChapter} from './bhsWitnesses'
import {dssDifferenceIds} from './dssDifferences'
import {resolveBiblicalBookCode} from '../../shared/biblicalBooks'
import {isProclitic} from './bhsWitnesses'
import { attachMishnahEnglish } from './mishnahTranslation'
import { loadSefariaTargum,sefariaSearchContext } from './sefariaTargum'
import { attachOraccCuneiform } from './oraccCuneiform'
import { attachEgyptianHieroglyphs,attachHittiteCuneiform } from './scriptLayers'
import { attachDssReaderSigns,attachTargumMarks,attachUgariticMarks } from './manuscriptMarks'
import { attachUgariticAnalysis } from './ugariticAnalysis'
import { readableUgariticMorphology } from './ugariticMorphology'
import {attachUgariticTranslations,ugariticTranslationPaths} from './ugariticTranslation'
import { attachBhsSuffixes,attachNtDiscourse } from './wordLayers'
import { getCatssNotes,getCatssEditorialProjection } from './catssNotes'
import {moveCatssEditorialMembers} from '../../shared/catssEditorial'
import { keepFirstCatssLxxVerseLabels } from '../../shared/catssNotes'
import { stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import type { CatssLxxToken, ContextToken, CorpusContext,CorpusId,DocumentLocation,DocumentReaderData,DocumentReaderRequest,DocumentReaderUnit,QueryResult } from '../../shared/types'
import { runReadonlyQuery } from './readonlyExecutor'
import { loadParallelTranslations } from './translationLayer'
import { attachDssTranslations,dssTranslationPath } from './dssTranslation'
import { BHS_RUNTIME_CONTRACT, BHS_RUNTIME_CONTRACT_KEY } from './bhsRuntimeContract'
import { getBhsWordsCatssMembers, getCatssBhsChapterBlocks, getCatssGroupsInVerseBlocks, getBhsWordsLxxCorrespondence, getLxxWordsMtCorrespondence, getJoshBEditionNotesForLxxWords, getJoshBEditionReadingsForLxxWords, JOSHB_UNMAPPED_ADDENDUMS, requireLxxCatssDatabase } from './lxxCatss'
import { biblicalBookDisplayName,biblicalBookOrder,resolveBibleBookName } from '../../shared/biblicalBooks'
import {tidyPaseq} from '../../shared/biblicalBooks'
import { getBdbEntriesForBhsWords, loadBdbEntry } from './bdb'
import {hasSupplementaryBhsPassage,loadBhsPsalm151,loadBhsPsalm151Parallel,psalm151Location,projectPsalm145Additions} from './bhsSupplementary'
import {attachExtraBiblicalTranslations} from './extraBiblicalTranslation'
import {collectionNeighbours,loadCollectionReader} from './documentCollections'

const placeholders=(values:unknown[])=>values.map(()=>'?').join(',')
// Book order of a Bible database, as the Library lists it (BHS: canonical order of the words; LXX/NT: the books table).
const bookOrders=new Map<string,Promise<string[]>>()
function bibleBookOrder(dbPath:string,corpusId:CorpusId){
  const key=`${corpusId}:${dbPath}`
  let pending=bookOrders.get(key)
  if(!pending){
    const sql=corpusId==='bhs'?'SELECT book AS code FROM words GROUP BY book ORDER BY MIN(id)':corpusId==='lxx'?'SELECT code FROM books ORDER BY book_order':'SELECT code FROM books ORDER BY book_number'
    pending=asRows(dbPath,corpusId,sql,[],500,true).then(rows=>rows.map(row=>text(row.code)))
    pending.catch(()=>bookOrders.delete(key));bookOrders.set(key,pending)
  }
  return pending
}
const text=(value:unknown)=>value===null||value===undefined?'':String(value)
const number=(value:unknown)=>Number(value??0)
const unique=<T>(values:T[])=>[...new Set(values)]
const asRows=async(dbPath:string,corpusId:CorpusId,sql:string,params:unknown[]=[],maxRows=5000,inProcess=false)=>(await runReadonlyQuery(dbPath,{corpusId,sql,params,maxRows,timeoutMs:45_000},{inProcess})).rows
// Bible readers (BHS/LXX/NT) read one indexed chapter; run in-process to skip the worker spawn.
const biblicalReader=(corpusId:CorpusId)=>corpusId==='bhs'||corpusId==='lxx'||corpusId==='nt'
const targetIds=(result:QueryResult,keys:string[])=>unique(result.rows.map(row=>keys.map(key=>row[key]).find(value=>value!==undefined&&value!==null)).filter((value):value is string|number=>value!==undefined&&value!==null))
// Hittite TLHdig candidates (the only corpus with candidate_analyses): morphology codes shown readably.
const parsedCandidates=(value:unknown)=>{if(!value)return undefined;try{const parsed=JSON.parse(String(value));return Array.isArray(parsed)&&parsed.length?parsed.map(item=>item&&typeof item==='object'&&item.morphology?{...item,morphology:readableHittiteMorphology(item.morphology)??item.morphology}:item):undefined}catch{return undefined}}
const hittiteAnnotationText=(value:unknown)=>text(value).replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(x[\da-f]+|\d+);/gi,(match,code:string)=>{const point=code[0]?.toLowerCase()==='x'?parseInt(code.slice(1),16):parseInt(code,10);return Number.isInteger(point)&&point>=0&&point<=0x10ffff?String.fromCodePoint(point):match}).trim()
// Most TLHdig textual_annotations are inline XML tags (d, sGr, laes_in, …), not footnotes.
// Only note rows contain reader-facing commentary; never turn empty tag values into a fake “—” note.
const hittiteSourceMarks=(rows:Record<string,unknown>[])=>rows.filter(row=>text(row.annotation_type)==='note'&&hittiteAnnotationText(row.value)).map((row,index)=>({id:`hittite-${text(row.id)}`,kind:'note',symbol:index===0?'†':'',title:'TLHdig · note',attributes:{},text:hittiteAnnotationText(row.value)}))
// Only the layers a corpus actually has: undefined keys would still be copied over IPC for every token.
const defined=<T extends object>(value:T):T=>{for(const key in value)if(value[key]===undefined)delete value[key];return value}
const token=(row:Record<string,unknown>):ContextToken=>defined({id:row.token_id as string|number,position:number(row.position),surface:text(row.surface),trailer:row.trailer===undefined?undefined:tidyPaseq(text(row.trailer)),normalized:text(row.normalized)||undefined,scriptForm:text(row.script_form)||undefined,lemma:text(row.lemma)||undefined,meaning:text(row.meaning)||undefined,morphology:row.bhs_grammar_json?bhsMorphology(JSON.parse(String(row.bhs_grammar_json))):row.oracc_grammar_json?oraccMorphology({...JSON.parse(String(row.oracc_grammar_json)),morph:row.morphology}):row.analysis_status!==undefined?readableHittiteMorphology(row.morphology):row.dss_analysis_json?readableDssMorphology(text(row.morphology),row.dss_analysis_json):row.nt_morphology_json?readableNtMorphology(text(row.morphology),row.nt_morphology_json):readableMorphology(row.morphology),egyptianTeiRawXml:text(row.egyptian_tei_raw_xml)||undefined,aedTeiLemmaId:text(row.aed_tei_lemma_id)||undefined,aedTeiMorphologyRaw:text(row.aed_tei_morphology_raw)||undefined,language:text(row.language??row.effective_language)||undefined,annotationSource:text(row.annotation_source)||undefined,sourcePrediction:text(row.source_prediction)||undefined,sourceParsing:text(row.etcbc_parsing)||undefined,structuralMarkers:text(row.structural_markers)||undefined,analysisStatus:text(row.analysis_status) as 'selected'|'sole_candidate'|'multiple_candidates'|'unannotated'||undefined,glossLanguage:text(row.gloss_language)||undefined,candidateAnalyses:parsedCandidates(row.candidate_analyses)})
const groupRows=<K>(rows:Record<string,unknown>[],keyOf:(row:Record<string,unknown>)=>K|undefined)=>{const map=new Map<K,Record<string,unknown>[]>();for(const row of rows){const key=keyOf(row);if(key===undefined)continue;const items=map.get(key);if(items)items.push(row);else map.set(key,[row])}return map}
const grouped=(rows:Record<string,unknown>[])=>{const map=new Map<string,ContextToken[]>();for(const row of rows){const key=text(row.unit_id),items=map.get(key)??[];items.push(token(row));map.set(key,items)}return map}
// DSS tokens split one-letter prefixes (ו ב כ ל מ ה ש) into their own words; the Reader line attaches them to the next word (transcription marks untouched).
const joinedDssLine=(tokens:ReturnType<typeof token>[])=>tokens.sort((a,b)=>a.position-b.position).map((item,index,all)=>item.surface+(index<all.length-1&&isProclitic(item.surface)?'':' ')).join('').trim()
const reconstructed=(tokens:ReturnType<typeof token>[],joiner=' ')=>tokens.sort((a,b)=>a.position-b.position).map(item=>item.surface).join(joiner).trim()
const reconstructedWithTrailers=(tokens:ReturnType<typeof token>[])=>tokens.sort((a,b)=>a.position-b.position).map(item=>`${item.surface}${item.trailer??''}`).join('').trim()
const reconstructedScript=(tokens:ReturnType<typeof token>[])=>tokens.sort((a,b)=>a.position-b.position).map(item=>item.scriptForm).filter(Boolean).join(' ').trim()
const cdliLanguageLabel=(code:string)=>({en:'English','te.en':'English',de:'Deutsch',fr:'Français',it:'Italiano',es:'Español',ca:'Català',dk:'Dansk',fa:'فارسی',tr:'Translation'}[code]??code)
const transliterationSearchKey=(value:string)=>value.normalize('NFC').toLocaleLowerCase('en').replace(/[áéíú]/g,character=>`${({á:'a',é:'e',í:'i',ú:'u'} as Record<string,string>)[character]}2`).replace(/[àèìù]/g,character=>`${({à:'a',è:'e',ì:'i',ù:'u'} as Record<string,string>)[character]}3`).replace(/[₀₁₂₃₄₅₆₇₈₉]/g,character=>String('₀₁₂₃₄₅₆₇₈₉'.indexOf(character))).replace(/š/g,'sz').replace(/ṣ/g,'s,').replace(/ṭ/g,'t,').replace(/[ĝŋ]/g,'j').replace(/[⸢⸣⌈⌉\[\]<>#?!]/g,'').replace(/\s+/g,' ').trim()
const editDistance=(left:string,right:string)=>{if(left===right)return 0;if(!left.length)return right.length;if(!right.length)return left.length;let previous=Array.from({length:right.length+1},(_,index)=>index);for(let i=1;i<=left.length;i++){const current=[i];for(let j=1;j<=right.length;j++)current[j]=Math.min(current[j-1]+1,previous[j]+1,previous[j-1]+(left[i-1]===right[j-1]?0:1));previous=current}return previous[right.length]}
export const cdliOraccLineSimilarity=(cdliText:string,oraccText:string)=>{const left=transliterationSearchKey(cdliText),right=transliterationSearchKey(oraccText),length=Math.max(left.length,right.length);return length?1-editDistance(left,right)/length:1}
// the number of a line label ("5.", "i 5", "15'.") for matching CDLI and ORACC lines that sit far apart because the CDLI side omits lines
const lineNumber=(label:string|undefined)=>/(\d+['′]*)\.?\s*$/.exec((label??'').trim())?.[1]
export function alignCdliTranslationLines(oraccUnits:DocumentReaderUnit[],cdliLines:Array<{lineId:number;lineOrder:number;transliteration:string;label?:string}>){const fullThreshold=.82,partialThreshold=.9,sorted=[...cdliLines].sort((a,b)=>a.lineOrder-b.lineOrder),mapping=new Map<number,string|number>();if(sorted.length===oraccUnits.length&&sorted.every((line,index)=>cdliOraccLineSimilarity(line.transliteration,oraccUnits[index].primaryText)>=fullThreshold)){sorted.forEach((line,index)=>mapping.set(line.lineId,oraccUnits[index].id));return{mode:'full' as const,mapping}}let cursor=0;for(const line of sorted){const candidates:Array<{index:number;score:number}>=[];const wanted=lineNumber(line.label);for(let index=cursor;index<oraccUnits.length;index++){if(index>=cursor+6&&!(wanted&&lineNumber(oraccUnits[index].label)===wanted))continue;const score=cdliOraccLineSimilarity(line.transliteration,oraccUnits[index].primaryText);if(score>=partialThreshold)candidates.push({index,score})}candidates.sort((a,b)=>b.score-a.score||a.index-b.index);if(candidates.length===1||candidates[0]?.score>(candidates[1]?.score??0)+.03){const match=candidates[0];if(match){mapping.set(line.lineId,oraccUnits[match.index].id);cursor=match.index+1}}}return{mode:'partial' as const,mapping}}
const bhsCompatibilityChecks=new Map<string,Promise<void>>()
async function requireSqliteOnlyBhs(dbPath:string){const info=await stat(dbPath),cacheKey=`${dbPath}:${info.ino}:${info.size}:${info.mtimeMs}`;const cached=bhsCompatibilityChecks.get(cacheKey);if(cached)return cached;const pending=(async()=>{const columns=await asRows(dbPath,'bhs','PRAGMA table_info(words)',[],100,true),trailer=columns.find(row=>text(row.name)==='trailer');if(!trailer)throw new Error('Incompatible BHS SQLite database: words.trailer is missing. Replace it with a SQLite-only BHS database rebuilt by build_bhs_sqlite.py (schema version 2 or later).');if(number(trailer.notnull)!==1)throw new Error('Incompatible BHS SQLite database: words.trailer is not a required source-fidelity field. Rebuild or replace the BHS SQLite database.');const contract=await asRows(dbPath,'bhs',`SELECT value FROM metadata WHERE key='${BHS_RUNTIME_CONTRACT_KEY}'`,[],1,true);if(text(contract[0]?.value)!==BHS_RUNTIME_CONTRACT)throw new Error('Incompatible BHS SQLite database: the SQLite-only runtime contract is missing. Rebuild or replace the BHS SQLite database.')})();bhsCompatibilityChecks.clear();bhsCompatibilityChecks.set(cacheKey,pending);try{await pending}catch(error){bhsCompatibilityChecks.delete(cacheKey);throw error}}

export async function enrichSearchContexts(dbPath:string,corpusId:CorpusId,result:QueryResult,oraccTranslationFile?:string):Promise<QueryResult>{
  if(corpusId==='cairo_geniza'||corpusId==='extra_biblical')return result
  if(!result.rows.length)return result
  const ids=targetIds(result,corpusId==='egyptian'?['word_occurrence_id','id']:['word_id','id'])
  if(!ids.length)return result
  let targets:Record<string,unknown>[]=[],siblings:Record<string,unknown>[]=[],source='',type:CorpusContext['type']='line',primaryLabel='Line Text',secondaryLabel:string|undefined
  const marks=placeholders(ids)
  if(corpusId==='cdli'){
    source='CDLI ATF / derived search units';primaryLabel='Source Transliteration';targets=await asRows(dbPath,corpusId,`SELECT su.search_unit_id target_id,su.line_id unit_id,su.unit_order target_position,o.occurrence_id document_occurrence_id,o.p_id document,l.line_label_raw line_label,l.transliteration_raw,o.p_id||' '||COALESCE(l.line_label_raw,'') reference FROM search_units su JOIN transliteration_lines l ON l.line_id=su.line_id JOIN atf_occurrences o ON o.occurrence_id=su.occurrence_id WHERE su.search_unit_id IN (${marks})`,ids)
    const units=unique(targets.map(row=>row.unit_id));if(units.length)siblings=await asRows(dbPath,corpusId,`SELECT line_id unit_id,search_unit_id token_id,unit_order position,surface_raw surface,search_form normalized FROM search_units WHERE line_id IN (${placeholders(units)}) ORDER BY line_id,unit_order`,units)
  }else if(corpusId==='bhs'){
    await requireSqliteOnlyBhs(dbPath);type='verse';primaryLabel='Verse Text';source='BHSA 2021 SQLite';targets=await asRows(dbPath,corpusId,`SELECT id AS target_id,book,chapter,verse,word_number AS target_position,book||' '||chapter||':'||verse AS reference,book||':'||chapter||':'||verse AS unit_id FROM words WHERE id IN (${marks})`,ids)
    const tuples=targets.flatMap(row=>[row.book,row.chapter,row.verse]);if(tuples.length)siblings=await asRows(dbPath,corpusId,`SELECT book||':'||chapter||':'||verse AS unit_id,id AS token_id,word_number AS position,surface,trailer,lexeme AS lemma,gloss AS meaning,COALESCE(verbal_stem||' ','')||COALESCE(verbal_tense,'') AS morphology,json_object('verbal_stem',verbal_stem,'verbal_tense',verbal_tense,'person',person,'gender',gender,'number',number,'state',state,'pronominal_suffix_person',pronominal_suffix_person,'pronominal_suffix_gender',pronominal_suffix_gender,'pronominal_suffix_number',pronominal_suffix_number) AS bhs_grammar_json FROM words WHERE (book,chapter,verse) IN (${targets.map(()=>'(?,?,?)').join(',')}) ORDER BY book,chapter,verse,word_number`,tuples)
  }else if(corpusId==='lxx'||corpusId==='nt'){
    type='verse';primaryLabel='Verse Text';source=corpusId==='lxx'?'LXX database':'MACULA Greek';targets=await asRows(dbPath,corpusId,`SELECT id AS target_id,verse_id AS unit_id,book,chapter,verse,word_position AS target_position,book||' '||chapter||':'||verse AS reference FROM words WHERE id IN (${marks})`,ids)
    const units=unique(targets.map(row=>row.unit_id));if(units.length)siblings=await asRows(dbPath,corpusId,`SELECT verse_id AS unit_id,id AS token_id,word_position AS position,surface,normalized,lemma,${corpusId==='lxx'?'gloss':'COALESCE(NULLIF(english,\'\'),gloss)'} AS meaning,morphology_raw AS morphology${corpusId==='nt'?',raw_tsv_json AS nt_morphology_json':''} FROM words WHERE verse_id IN (${placeholders(units)}) ORDER BY verse_id,word_position`,units)
  }else if(corpusId==='ugaritic'){
    source='CUC 0.2.8';primaryLabel='Line Transliteration';targets=await asRows(dbPath,corpusId,`SELECT w.id AS target_id,w.line_id AS unit_id,w.word_position AS target_position,t.id AS document_id,t.ktu AS tablet,tc.column_label AS column_label,l.line_number,l.side,t.ktu||' '||COALESCE(tc.column_label||':','')||l.line_number AS reference FROM words w JOIN lines l ON l.id=w.line_id JOIN tablets t ON t.id=l.tablet_id LEFT JOIN tablet_columns tc ON tc.id=l.tablet_column_id WHERE w.id IN (${marks})`,ids)
    const units=unique(targets.map(row=>row.unit_id));if(units.length)siblings=await asRows(dbPath,corpusId,`SELECT w.line_id AS unit_id,w.id AS token_id,w.word_position AS position,w.surface,w.trailer,w.surface_normalized AS normalized,w.ugaritic_unicode AS script_form,group_concat(DISTINCT COALESCE(lx.project_lemma,m.lemma,lx.dulat_lemma,m.root,CASE WHEN ma.id IS NULL OR (m.morpheme_type='lexical_core' AND lx.id IS NULL AND (lxs.homonym IS NULL OR instr(m.analysis_segment,'('||lxs.homonym||')')>0) AND (instr(m.analysis_segment,'[')>0)=(COALESCE(lxs.part_of_speech,'') LIKE 'vb%')) THEN COALESCE(lxs.project_lemma,lxs.dulat_lemma) END)) AS lemma,group_concat(DISTINCT COALESCE(lx.gloss,m.gloss,CASE WHEN m.id IS NULL OR m.morpheme_type='lexical_core' THEN ma.gloss_raw END,CASE WHEN ma.id IS NULL OR (m.morpheme_type='lexical_core' AND lx.id IS NULL AND (lxs.homonym IS NULL OR instr(m.analysis_segment,'('||lxs.homonym||')')>0) AND (instr(m.analysis_segment,'[')>0)=(COALESCE(lxs.part_of_speech,'') LIKE 'vb%')) THEN lxs.gloss END)) AS meaning,group_concat(DISTINCT ma.analysis_raw) AS morphology,group_concat(DISTINCT ma.id) AS morphology_ids FROM words w LEFT JOIN preferred_morphology ma ON ma.word_id=w.id LEFT JOIN morphemes m ON m.analysis_id=ma.id LEFT JOIN morpheme_lexicon_links ml ON ml.morpheme_id=m.id LEFT JOIN lexicon lx ON lx.id=ml.lexicon_id LEFT JOIN lexicon lxs ON lxs.project_lemma=w.surface WHERE w.line_id IN (${placeholders(units)}) GROUP BY w.id ORDER BY w.line_id,w.word_position`,units)
  }else if(corpusId==='oracc'){
    source='ORACC';primaryLabel='Line Transliteration';secondaryLabel='Line Transcription';const hasSources=Boolean((await asRows(dbPath,corpusId,"SELECT 1 FROM sqlite_master WHERE type='table' AND name='oracc_translation_sources'",[],1))[0]);targets=await asRows(dbPath,corpusId,`SELECT w.id AS target_id,w.line_id AS unit_id,w.line_token_order AS target_position,t.id AS document_id,t.oracc_id,t.designation,t.period,p.project,p.subproject,l.label AS line_label,l.transliteration,l.normalized_text,l.translation${hasSources?',ots.source_attribution AS translation_attribution,ots.source_url AS translation_source_url,ots.project_license AS translation_license':''},t.oracc_id||' '||COALESCE(l.label,'') AS reference FROM words w JOIN texts t ON t.id=w.text_id JOIN projects p ON p.id=t.project_id LEFT JOIN lines l ON l.id=w.line_id ${hasSources?'LEFT JOIN oracc_translation_sources ots ON ots.line_id=l.id':''} WHERE w.id IN (${marks})`,ids)
    const units=unique(targets.map(row=>row.unit_id).filter(Boolean));if(units.length)siblings=await asRows(dbPath,corpusId,`SELECT w.line_id AS unit_id,w.id AS token_id,w.line_token_order AS position,w.form AS surface,w.norm AS normalized,w.cf AS lemma,CASE WHEN TRIM(w.gw) IN ('0','00','00/00') THEN NULL ELSE w.gw END AS meaning,w.morph AS morphology,(SELECT json_object('stem',om.stem,'verb_form',om.verb_form,'tense',om.tense,'mood',om.mood,'voice',om.voice,'grammatical_case',om.grammatical_case,'person',om.person,'gender',om.gender,'grammatical_number',om.grammatical_number,'state',om.state) FROM morphology om WHERE om.word_id=w.id ORDER BY om.analysis_id LIMIT 1) AS oracc_grammar_json FROM words w WHERE w.line_id IN (${placeholders(units)}) ORDER BY w.line_id,w.line_token_order`,units)
  }else if(corpusId==='dss'||corpusId==='dss_extrabiblical'){
    source=corpusId==='dss'?'DSS TF':'ExtraBiblical TF';primaryLabel='Line Text';targets=await asRows(dbPath,corpusId,`SELECT w.id AS target_id,w.line_id AS unit_id,w.word_position AS target_position,o.id AS document_occurrence_id,d.id AS document_id,d.canonical_designation AS document,pu.label AS physical_unit,l.line_label,d.canonical_designation||' '||COALESCE(pu.label||':','')||COALESCE(l.line_label,'') AS reference FROM words w JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN documents d ON d.id=o.document_id LEFT JOIN lines l ON l.id=w.line_id LEFT JOIN physical_units pu ON pu.id=l.physical_unit_id WHERE w.id IN (${marks})`,ids)
    const units=unique(targets.map(row=>row.unit_id).filter(Boolean));if(units.length)siblings=await asRows(dbPath,corpusId,`SELECT w.line_id AS unit_id,w.id AS token_id,w.word_position AS position,w.surface_full AS surface,w.surface_normalized AS normalized,group_concat(DISTINCT COALESCE(NULLIF(m.lemma,''),(SELECT ab.lemma FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.lemma,'') IS NOT NULL ORDER BY ab.id LIMIT 1))) AS lemma,group_concat(DISTINCT COALESCE(NULLIF(le.thb_definition,''),NULLIF(le.strongs_definition,''),NULLIF(le.bdb_definition,''))) AS meaning,group_concat(DISTINCT COALESCE(COALESCE(NULLIF(m.morphology_raw,''),(SELECT ab.morphology_raw FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.morphology_raw,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),TRIM(COALESCE(COALESCE(NULLIF(m.verbal_stem,''),(SELECT ab.verbal_stem FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.verbal_stem,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'')||' '||COALESCE(COALESCE(NULLIF(m.verbal_form,''),(SELECT ab.verbal_form FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.verbal_form,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'')))) AS morphology,json_group_array(json_object('morphology_raw',COALESCE(NULLIF(m.morphology_raw,''),(SELECT ab.morphology_raw FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.morphology_raw,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'pos',COALESCE(NULLIF(m.pos,''),(SELECT ab.pos FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.pos,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'verbal_stem',COALESCE(NULLIF(m.verbal_stem,''),(SELECT ab.verbal_stem FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.verbal_stem,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'verbal_form',COALESCE(NULLIF(m.verbal_form,''),(SELECT ab.verbal_form FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.verbal_form,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'person',COALESCE(NULLIF(m.person,''),(SELECT ab.person FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.person,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'gender',COALESCE(NULLIF(m.gender,''),(SELECT ab.gender FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.gender,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'grammatical_number',COALESCE(NULLIF(m.grammatical_number,''),(SELECT ab.grammatical_number FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.grammatical_number,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'state',COALESCE(NULLIF(m.state,''),(SELECT ab.state FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.state,'') IS NOT NULL ORDER BY ab.id LIMIT 1)))) AS dss_analysis_json FROM words w LEFT JOIN morphology_analyses m ON m.id=(SELECT dm.id FROM morphology_analyses dm WHERE dm.word_id=w.id ORDER BY CASE dm.morphology_layer WHEN 'ETCBC-derived' THEN 0 WHEN 'Abegg' THEN 1 ELSE 2 END,dm.id LIMIT 1) LEFT JOIN lexicon_links ll ON ll.morphology_analysis_id=m.id LEFT JOIN lexicon_entries le ON le.id=ll.lexicon_entry_id WHERE w.line_id IN (${placeholders(units)}) GROUP BY w.id ORDER BY w.line_id,w.word_position`,units)
  }else if(corpusId==='hittite'){
    source='TLHdig';primaryLabel='Line Transliteration';targets=await asRows(dbPath,corpusId,`SELECT w.id AS target_id,w.line_id AS unit_id,w.source_word_position AS target_position,o.id AS document_occurrence_id,d.id AS document_id,d.canonical_document_id AS document,o.cth_number,l.line_label,d.canonical_document_id||' '||COALESCE(l.line_label,'') AS reference FROM words w JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN documents d ON d.id=o.document_id LEFT JOIN lines l ON l.id=w.line_id WHERE w.id IN (${marks})`,ids)
    const units=unique(targets.map(row=>row.unit_id).filter(Boolean));if(units.length)siblings=await asRows(dbPath,corpusId,`WITH relevant_words AS MATERIALIZED (SELECT w.line_id AS unit_id,w.id AS token_id,w.source_word_position AS position,w.transliteration AS surface,w.normalized_form AS normalized,w.effective_language FROM words w WHERE w.line_id IN (${placeholders(units)})),analysis_stats AS MATERIALIZED (SELECT ma.word_id,COUNT(*) AS candidate_count,SUM(ma.is_selected) AS selected_count,MAX(CASE WHEN ma.is_selected=1 THEN ma.id END) AS selected_id,MIN(ma.id) AS sole_id FROM relevant_words rw CROSS JOIN morphology_analyses ma ON ma.word_id=rw.token_id GROUP BY ma.word_id),candidate_rows AS MATERIALIZED (SELECT ca.word_id,ca.id,ca.candidate_rank,ca.is_selected,ca.lemma,ca.lexical_gloss_de,ca.morphology_raw,ca.paradigm_class_raw,cs.source_name FROM morphology_analyses ca JOIN relevant_words rw ON rw.token_id=ca.word_id JOIN annotation_sources cs ON cs.id=ca.annotation_source_id ORDER BY ca.word_id,ca.is_selected DESC,COALESCE(ca.candidate_rank,2147483647),ca.id),candidate_json AS MATERIALIZED (SELECT word_id,json_group_array(json_object('id',id,'rank',candidate_rank,'selected',is_selected,'lemma',lemma,'meaning',lexical_gloss_de,'morphology',morphology_raw,'partOfSpeech',paradigm_class_raw,'source',source_name)) AS analyses FROM candidate_rows GROUP BY word_id) SELECT rw.*,ma.lemma,ma.lexical_gloss_de AS meaning,ma.morphology_raw AS morphology,s.source_name AS annotation_source,CASE WHEN st.selected_count=1 THEN 'selected' WHEN st.candidate_count=1 THEN 'sole_candidate' WHEN st.candidate_count>1 THEN 'multiple_candidates' ELSE 'unannotated' END AS analysis_status,CASE WHEN ma.lexical_gloss_de IS NOT NULL AND ma.lexical_gloss_de<>'' THEN 'German' END AS gloss_language,cj.analyses AS candidate_analyses FROM relevant_words rw LEFT JOIN analysis_stats st ON st.word_id=rw.token_id LEFT JOIN morphology_analyses ma ON ma.id=CASE WHEN st.selected_count=1 THEN st.selected_id WHEN st.candidate_count=1 THEN st.sole_id END LEFT JOIN annotation_sources s ON s.id=ma.annotation_source_id LEFT JOIN candidate_json cj ON cj.word_id=rw.token_id ORDER BY rw.unit_id,rw.position`,units)
  }else if(corpusId==='mishnah'){
    type='passage';source='Mishnah source / derived tokenization';primaryLabel='Mishnah Segment';targets=await asRows(dbPath,corpusId,`SELECT w.id target_id,w.segment_id unit_id,w.word_position target_position,w.chapter_id document_id,w.reference,t.name_en tractate,c.chapter_number,s.label,s.text segment_text,w.reference FROM words w JOIN segments s ON s.id=w.segment_id JOIN chapters c ON c.id=w.chapter_id JOIN tractates t ON t.id=w.tractate_id WHERE w.id IN (${marks})`,ids)
    const units=unique(targets.map(row=>row.unit_id));if(units.length)siblings=await asRows(dbPath,corpusId,`SELECT segment_id unit_id,id token_id,word_position position,surface,normalized FROM words WHERE segment_id IN (${placeholders(units)}) ORDER BY segment_id,word_position`,units)
  }else if(corpusId==='targum'||corpusId==='sp'||corpusId==='syriac'){
    type='verse';source=corpusId==='targum'?'ETCBC Targum':corpusId==='sp'?'DT-UCPH / CACCHT Samaritan Pentateuch':'ETCBC / CACCHT Syriac';primaryLabel='Verse Text';targets=await asRows(dbPath,corpusId,`SELECT w.id target_id,w.verse_id unit_id,w.word_position target_position,w.document_id document_id,v.book,v.chapter,v.verse,d.name document,d.name||' · '||v.book||' '||v.chapter||':'||v.verse reference FROM words w JOIN verses v ON v.id=w.verse_id JOIN documents d ON d.id=w.document_id WHERE w.id IN (${marks})`,ids)
    for(const target of targets)target.reference=`${documentBookTitle(target.document,target.book,' · ')} ${target.chapter}:${target.verse}`
    const units=unique(targets.map(row=>row.unit_id));if(units.length)siblings=await asRows(dbPath,corpusId,`SELECT verse_id unit_id,id token_id,word_position position,surface,trailer,search_form normalized,${corpusId==='sp'?"COALESCE(NULLIF(lemma_utf8,''),lemma)":'lemma'} AS lemma,gloss meaning,morphology_json morphology,language,'source Text-Fabric' annotation_source FROM words WHERE verse_id IN (${placeholders(units)}) ORDER BY verse_id,word_position`,units)
  }else if(corpusId==='egyptian'){
    type='sentence';source='Egyptian corpus source';primaryLabel='Sentence Transliteration';secondaryLabel=undefined;targets=await asRows(dbPath,corpusId,`SELECT wo.id AS target_id,wo.sentence_occurrence_id AS unit_id,wo.word_position AS target_position,so.document_occurrence_id,se.document_id,d.canonical_document_id AS document,d.title,so.tla_sentence_id,so.surface_text,so.translation_en,so.translation_de,d.canonical_document_id||' · '||so.tla_sentence_id AS reference FROM word_occurrences wo JOIN sentence_occurrences so ON so.id=wo.sentence_occurrence_id JOIN sentences se ON se.id=so.sentence_id JOIN documents d ON d.id=se.document_id WHERE wo.id IN (${marks})`,ids)
    const units=unique(targets.map(row=>row.unit_id));if(units.length)siblings=await asRows(dbPath,corpusId,`SELECT wo.sentence_occurrence_id AS unit_id,wo.id AS token_id,wo.word_position AS position,wo.transcription AS surface,wo.normalized_form AS normalized,(SELECT group_concat(DISTINCT ma.lemma_form) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence WHERE ma.word_occurrence_id=wo.id) AS lemma,(SELECT group_concat(DISTINCT le.gloss_en) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence JOIN lexicon_entries le ON le.namespace=ma.lemma_namespace AND le.source_lemma_id=ma.lemma_id WHERE ma.word_occurrence_id=wo.id AND NULLIF(le.gloss_en,'') IS NOT NULL) AS meaning,(SELECT group_concat(DISTINCT ma.morphology_raw) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence WHERE ma.word_occurrence_id=wo.id) AS morphology,(SELECT ma.aed_tei_lemma_id FROM morphology_analyses ma WHERE ma.word_occurrence_id=wo.id AND ma.aed_tei_lemma_id IS NOT NULL LIMIT 1) AS aed_tei_lemma_id,(SELECT mv.morphology_raw FROM morphology_analyses ma JOIN egyptian_morphology_values mv ON mv.id=ma.aed_tei_morphology_value_id WHERE ma.word_occurrence_id=wo.id LIMIT 1) AS aed_tei_morphology_raw,(SELECT tm.raw_tei_xml FROM egyptian_text_marks tm WHERE tm.word_occurrence_id=wo.id) AS egyptian_tei_raw_xml FROM word_occurrences wo WHERE wo.sentence_occurrence_id IN (${placeholders(units)}) ORDER BY wo.sentence_occurrence_id,wo.word_position`,units)
  }else if(corpusId==='classical_greek'){
    type='passage';source='Greek TEI / CTS';primaryLabel='Passage Text';targets=await asRows(dbPath,corpusId,`SELECT t.id AS target_id,t.passage_id AS unit_id,t.token_position AS target_position,p.edition_id,e.work_id,p.citation,p.book,p.chapter,p.section,w.title AS work_title,a.canonical_name AS author,e.urn,e.source_corpus,a.canonical_name||' · '||w.title||' '||p.citation AS reference,p.text AS passage_text FROM tokens t JOIN passages p ON p.id=t.passage_id JOIN editions e ON e.id=p.edition_id JOIN works w ON w.id=e.work_id JOIN authors a ON a.id=w.author_id WHERE t.id IN (${marks})`,ids)
    const units=unique(targets.map(row=>row.unit_id));if(units.length)siblings=await asRows(dbPath,corpusId,greekRanges(dbPath)?`SELECT p.id AS unit_id,t.id AS token_id,t.token_position AS position,t.surface,t.normalized FROM passages p JOIN tokens t ON t.id BETWEEN p.first_token_id AND p.last_token_id WHERE p.id IN (${placeholders(units)}) ORDER BY p.id,t.token_position`:`SELECT passage_id AS unit_id,id AS token_id,token_position AS position,surface,normalized FROM tokens WHERE passage_id IN (${placeholders(units)}) ORDER BY passage_id,token_position`,units)
  }
  if(corpusId==='oracc'){const translations=oraccTranslations(dbPath,targets.map(r=>r.unit_id as number),oraccTranslationFile);for(const row of targets){const translated=translations.get(Number(row.unit_id));if(translated)Object.assign(row,translated)}}
  if(corpusId==='lxx')for(const row of siblings)row.morphology=readableLxxMorphology(text(row.morphology))
  if(corpusId==='targum')for(const row of siblings)row.morphology=readableTargumMorphology(row.morphology)
  if(corpusId==='ugaritic')for(const row of siblings)row.morphology=readableUgariticMorphology(dbPath,row.morphology,row.morphology_ids)
  if(corpusId==='egyptian')for(const row of siblings)row.morphology=readableEgyptianMorphology(row.morphology)
  const byUnit=grouped(siblings),byTarget=new Map(targets.map(row=>[text(row.target_id),row]))
  if(corpusId==='dss'||corpusId==='dss_extrabiblical'){
    // Search context uses the same retained per-letter evidence as Library;
    // batch all result lines rather than opening a DB for each result row.
    const marked=attachDssReaderSigns(dbPath,[...byUnit].map(([id,tokens])=>({id,label:id,primaryText:'',tokens})))
    for(const unit of marked)byUnit.set(String(unit.id),unit.tokens)
  }
  const rows=result.rows.map(row=>{
    if(corpusId==='targum'&&String(row.word_id).startsWith('sefaria-token:')){
      const context=sefariaSearchContext(dbPath,String(row.word_id))
      if(!context)return row
      const detail=context.tokens.find(token=>String(token.id)===String(row.word_id))
      return {...row,...(detail?{lemma:detail.lemma??null,meaning:detail.meaning??null,part_of_speech:detail.partOfSpeech??null,morphology:detail.morphology??null,root:detail.root??null}:{}),context,context_reference:context.reference,context_primary_label:context.primaryLabel,context_primary_text:context.primaryText}
    }
    const id=text((corpusId==='egyptian'?row.word_occurrence_id:row.word_id)??row.id),target=byTarget.get(id);if(!target)return row
    const tokens=byUnit.get(text(target.unit_id))??[],primaryText=corpusId==='bhs'||corpusId==='ugaritic'?reconstructedWithTrailers(tokens):corpusId==='cdli'?text(target.transliteration_raw):corpusId==='oracc'?text(target.transliteration):corpusId==='mishnah'?text(target.segment_text):corpusId==='egyptian'?text(target.surface_text):corpusId==='classical_greek'?text(target.passage_text):corpusId==='targum'||corpusId==='sp'||corpusId==='syriac'||corpusId==='aleppo'?reconstructedWithTrailers(tokens):reconstructed(tokens),secondaryText=corpusId==='oracc'?text(target.normalized_text):undefined,translation=corpusId==='oracc'?text(target.translation):corpusId==='egyptian'?(text(target.translation_en)||text(target.translation_de)):undefined
    const location:DocumentLocation={corpusId,documentId:(target.document_id??target.document??target.oracc_id) as string|number|undefined,documentOccurrenceId:target.document_occurrence_id?number(target.document_occurrence_id):undefined,workId:target.work_id as string|number|undefined,editionId:target.edition_id as string|number|undefined,book:text(target.book)||undefined,chapter:text(target.chapter)||undefined,tablet:text(target.tablet)||undefined,column:text(target.column_label)||undefined,line:text(target.line_label??target.line_number)||undefined,verse:text(target.verse)||undefined,section:text(target.section)||undefined,contextUnitId:target.unit_id as string|number,tokenId:target.target_id as string|number,tokenPosition:number(target.target_position)}
    const context:CorpusContext={type,primaryText,secondaryText:secondaryText||undefined,translation:translation||undefined,translationAttribution:text(target.translation_attribution)||undefined,translationSourceUrl:text(target.translation_source_url)||undefined,translationLicense:text(target.translation_license)||undefined,primaryLabel,secondaryLabel:secondaryText?secondaryLabel:undefined,translationLabel:translation?'Translation':undefined,reference:corpusId==='bhs'?`${biblicalBookDisplayName('bhs',text(target.book))} ${target.chapter}:${target.verse}`:text(target.reference),contextUnitId:target.unit_id as string|number,source,targetTokenId:target.target_id as string|number,targetTokenPosition:number(target.target_position),tokens,location}
    return {
      ...row,
      context,
      context_reference:context.reference,
      context_primary_label:context.primaryLabel,
      context_primary_text:context.primaryText,
      context_secondary_label:context.secondaryLabel??null,
      context_secondary_text:context.secondaryText??null,
      context_translation:context.translation??null,
      context_source:context.source
    }
  })
  const contextColumns=['context_reference','context_primary_label','context_primary_text','context_secondary_label','context_secondary_text','context_translation','context_source','context']
  return {...result,rows,columns:[...result.columns,...contextColumns.filter(column=>!result.columns.includes(column))]}
}

const readerUnits=(rows:Record<string,unknown>[],primary:(row:Record<string,unknown>,tokens:ReturnType<typeof token>[])=>string,secondary?:(row:Record<string,unknown>,tokens:ReturnType<typeof token>[])=>string|undefined):DocumentReaderUnit[]=>{
  const map=new Map<string,Record<string,unknown>[]>()
  for(const row of rows){const key=text(row.unit_id),items=map.get(key)??[];items.push(row);map.set(key,items)}
  return [...map.values()].map(items=>{const first=items[0],tokens=items.filter(item=>item.token_id!==null&&item.token_id!==undefined).map(token).sort((a,b)=>a.position-b.position);return{id:first.unit_id as string|number,groupLabel:text(first.group_label)||undefined,label:text(first.unit_label),primaryText:primary(first,tokens),secondaryText:secondary?.(first,tokens),translation:text(first.translation)||undefined,translationLanguageCode:text(first.translation_language_code)||undefined,translationAttribution:text(first.translation_attribution)||undefined,translationSourceUrl:text(first.translation_source_url)||undefined,translationLicense:text(first.translation_license)||undefined,tokens}})
}

// Synthetic negative ids for stored passage translations. Unit ids may be strings (e.g. 'Genesis:1:1'):
// hash those instead of producing NaN, which would collide as React keys and toggle ids.
const passageTranslationId=(unitId:string|number,offset:number)=>{
  const numeric=Number(unitId)
  if(Number.isSafeInteger(numeric))return -3_000_000_000-numeric*2-offset
  let hash=0;for(const char of String(unitId))hash=(hash*31+char.codePointAt(0)!)%1_000_000_007
  return -5_000_000_000-hash*2-offset
}
const parallelPassageTranslations=(file:string|undefined,corpusId:CorpusId)=>{
  if(!file||!existsSync(file))return new Map<string,Array<{id:number;languageCode:string;languageLabel:string;text:string;parallelPassage?:boolean}>>()
  return memoForFile(file,`parallel-passage-translations:${corpusId}`,()=>{
    const db=openPooledReadonly(file),rows=db.prepare('SELECT a_corpus,a_json,b_corpus,b_json FROM endpoint_links WHERE a_corpus=? OR b_corpus=?').all(corpusId,corpusId) as Array<{a_corpus:string;a_json:string;b_corpus:string;b_json:string}>,byUnit=new Map<string,Array<{id:number;languageCode:string;languageLabel:string;text:string;parallelPassage?:boolean}>>()
    for(const row of storedTranslationsForCorpus(db,corpusId)){
      const list=byUnit.get(row.unit_id)??[]
      list.push({id:passageTranslationId(row.unit_id,row.language_code==='en'?1:0),languageCode:row.language_code,languageLabel:'',text:row.text,parallelPassage:true})
      byUnit.set(row.unit_id,list)
    }
    for(const row of rows)for(const [rowCorpus,raw] of [[row.a_corpus,row.a_json],[row.b_corpus,row.b_json]] as const){
      if(rowCorpus!==corpusId)continue
      try{
        const endpoint=JSON.parse(raw) as {location?:{contextUnitId?:string|number};referenceOnly?:boolean;referenceTranslations?:Partial<Record<'ko'|'en',string>>}
        const unitId=endpoint.location?.contextUnitId,translations=endpoint.referenceTranslations
        if(unitId===undefined||endpoint.referenceOnly||!translations)continue
        const list=byUnit.get(String(unitId))??[]
        for(const [index,languageCode] of (['ko','en'] as const).entries()){
          const value=translations[languageCode]?.trim()
          if(value&&!list.some(item=>item.languageCode===languageCode))list.push({id:passageTranslationId(unitId,index),languageCode,languageLabel:'',text:value,parallelPassage:true})
        }
        if(list.length)byUnit.set(String(unitId),list)
      }catch{/* Ignore malformed user-edited endpoint metadata. */}
    }
    return byUnit
  })
}

// 1.0.14: compact Classical Greek files have no (passage_id, token_position) index; the tokens of a passage are the contiguous
// id range passages.first_token_id..last_token_id. Older files keep the passage_id join.
const greekRanges=(dbPath:string)=>memoForFile(dbPath,'greek-token-ranges',()=>Boolean(openPooledReadonly(dbPath).prepare("SELECT 1 FROM pragma_table_info('passages') WHERE name='first_token_id'").get()))
// A LEFT JOIN onto the compat `tokens` view makes SQLite materialize all 33.6M tokens, so outer joins use the base tables.
const greekTokens=(dbPath:string)=>greekRanges(dbPath)?{table:'token_rows',on:'t.id BETWEEN p.first_token_id AND p.last_token_id',forms:' LEFT JOIN token_forms f ON f.form_id=t.form_id',text:'f'}:{table:'tokens',on:'t.passage_id=p.id',forms:'',text:'t'}
// Keep a small number of page lookups, invalidated when either database changes.
function readerBdbMappings(bdb:string,bhs:string,ids:Array<string|number>){
  const version=memoForFile(bhs,'reader-bdb-version',()=>({}))
  const pages=memoForFile(bdb,'reader-bdb-pages',()=>new Map<string,{version:object;rows:ReturnType<typeof getBdbEntriesForBhsWords>}>())
  const key=JSON.stringify([bhs,ids])
  const hit=pages.get(key)
  if(hit?.version===version)return hit.rows
  const rows=getBdbEntriesForBhsWords(bdb,ids,bhs)
  pages.set(key,{version,rows})
  if(pages.size>4)pages.delete(pages.keys().next().value!)
  return rows
}

export async function loadDocumentReader(dbPath:string,request:DocumentReaderRequest,translationsDbPath?:string,relatedPaths?:{cdli?:string;oracc?:string;lxx?:string;dss?:string;bhs?:string;bdb?:string;iip?:string;extra?:string;extraTranslations?:string;cairoTranslations?:string;egyptianTranslations?:string;classicalGreekTranslations?:string;oraccTranslations?:string;dssTranslation?:string;ugariticTranslations?:string[];parallels?:string;ugaritic?:string}):Promise<DocumentReaderData>{
  if(request.corpusId==='cairo_geniza'||request.corpusId==='extra_biblical')return loadCollectionReader(dbPath,request,relatedPaths?.extra,request.corpusId==='cairo_geniza'?relatedPaths?.cairoTranslations:relatedPaths?.extraTranslations)
  if(request.corpusId==='targum'&&String(request.location.documentId).startsWith('sefaria:'))return loadSefariaTargum(dbPath,request.location)
  // A legacy CDLI bookmark/open request for a duplicate P-ID resolves to the
  // canonical ORACC edition at read time. No annotation or user-link database
  // is rewritten; CDLI-only occurrences continue through the native branch.
  if(request.corpusId==='cdli'&&relatedPaths?.oracc){
    const occurrenceId=request.location.documentOccurrenceId
    if(occurrenceId!==undefined){
      let alias:Record<string,unknown>[]=[]
      try{alias=await asRows(dbPath,'cdli',"SELECT p_id FROM cdli_location_alias WHERE occurrence_id=? AND alias_status='duplicate-body-removed'",[occurrenceId],1)}catch{/* Separate legacy CDLI database: no merge alias table. */}
      if(alias[0]){
        const targets=await asRows(relatedPaths.oracc,'oracc',`SELECT t.id FROM texts t JOIN lines l ON l.text_id=t.id JOIN words w ON w.line_id=l.id WHERE t.oracc_id=? ORDER BY t.id,l.line_order,w.line_token_order LIMIT 1`,[text(alias[0].p_id)],1)
        if(targets[0])return loadDocumentReader(relatedPaths.oracc,{corpusId:'oracc',location:{corpusId:'oracc',documentId:number(targets[0].id),contextUnitId:0,tokenId:0,tokenPosition:1}},translationsDbPath,relatedPaths)
      }
    }
  }
  const {corpusId,location}=request;let rows:Record<string,unknown>[]=[],title='',subtitle='',source='',metadata:Record<string,unknown>={},truncated=false,previous:DocumentLocation|undefined,next:DocumentLocation|undefined,cdliLayers:Record<string,unknown>[]=[]
  if(corpusId==='bdb'){const lexical=String(location.contextUnitId).match(/^lexical:(\d+)$/),focus=String(location.contextUnitId).match(/^focus:(\d+)$/);return loadBdbEntry(dbPath,Number(location.documentId??location.contextUnitId),relatedPaths?.bhs,lexical?Number(lexical[1]):undefined,focus?Number(focus[1]):undefined)}
  let readerPage:QueryResult['readerPage']
  const documentRows=async(path:string,id:CorpusId,sql:string,params:unknown[])=>{
    // Popup reads retain the Reader's exact text/sign/translation pipeline but
    // constrain the source before its joins and morphology aggregation.
    const filters:Partial<Record<CorpusId,[string,string]>>={hittite:['WHERE o.id=?','l.id'],oracc:['WHERE t.id=?','l.id'],ugaritic:['WHERE t.id=?','l.id'],egyptian:['WHERE so.document_occurrence_id=?','so.id'],cdli:['WHERE o.occurrence_id=?','l.line_id'],dss:['WHERE o.id=?','l.id'],dss_extrabiblical:['WHERE o.id=?','l.id'],classical_greek:['p.passage_order BETWEEN ? AND ?','p.id']}
    const filter=filters[id]
    if(request.passageOnly&&filter&&location.contextUnitId!==undefined){
      if(!sql.includes(filter[0]))throw new Error('Passage query scope is unavailable')
      sql=sql.replace(filter[0],`${filter[0]} AND ${filter[1]}=?`);params=[...params,location.contextUnitId]
    }
    const result=await runReadonlyQuery(path,{corpusId:id,sql,params,maxRows:5000,readerWindow:{offset:request.passageOnly?undefined:location.readerOffset,targetUnitId:location.contextUnitId}},{inProcess:biblicalReader(id)})
    readerPage=result.readerPage;truncated=result.truncated;return result.rows
  }
  if(corpusId==='bhs'||corpusId==='lxx'||corpusId==='nt'){
    if(corpusId==='bhs')await requireSqliteOnlyBhs(dbPath)
    const table='words',book=location.book!,chapter=String(location.chapter!);source=corpusId==='bhs'?'BHS / BHSA':corpusId==='lxx'?'LXX database':'MACULA Greek';title=biblicalBookDisplayName(corpusId,book);subtitle=`Chapter ${chapter}`
    rows=await documentRows(dbPath,corpusId,`SELECT ${corpusId==='bhs'?"book||':'||chapter||':'||verse":"verse_id"} AS unit_id,verse AS unit_label,id AS token_id,${corpusId==='bhs'?'word_number':'word_position'} AS position,surface,${corpusId==='bhs'?'trailer,':''}${corpusId==='bhs'?'surface':'normalized'} AS normalized,${corpusId==='bhs'?'lexeme':'lemma'} AS lemma,${corpusId==='nt'?"COALESCE(NULLIF(english,''),gloss)":corpusId==='bhs'?'gloss':'gloss'} AS meaning,${corpusId==='bhs'?"COALESCE(verbal_stem||' ','')||COALESCE(verbal_tense,'')":'morphology_raw'} AS morphology${corpusId==='nt'?',raw_tsv_json AS nt_morphology_json':corpusId==='bhs'?`,json_object('verbal_stem',verbal_stem,'verbal_tense',verbal_tense,'person',person,'gender',gender,'number',number,'state',state,'pronominal_suffix_person',pronominal_suffix_person,'pronominal_suffix_gender',pronominal_suffix_gender,'pronominal_suffix_number',pronominal_suffix_number) AS bhs_grammar_json`:''} FROM ${table} WHERE book=? AND chapter=? ORDER BY verse,${corpusId==='bhs'?'word_number':'word_position'}`,[book,chapter])
    const positionColumn=corpusId==='bhs'?'word_number':'word_position',unitExpression=corpusId==='bhs'?"book||':'||chapter||':'||verse":'verse_id'
    const adjacent=async(direction:'previous'|'next')=>{if(request.passageOnly)return undefined;const comparison=direction==='previous'?'<':'>',ordering=direction==='previous'?'DESC':'ASC',found=await asRows(dbPath,corpusId,`SELECT id AS token_id,book,chapter,verse,${positionColumn} AS token_position,${unitExpression} AS unit_id FROM words WHERE book=? AND CAST(chapter AS INTEGER) ${comparison} CAST(? AS INTEGER) ORDER BY CAST(chapter AS INTEGER) ${ordering},verse ASC,${positionColumn} ASC LIMIT 1`,[book,chapter],1,true),item=found[0];return item?{corpusId,book:text(item.book),chapter:item.chapter as string|number,verse:item.verse as string|number,contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}:undefined}
    // Past the first/last chapter of a book, continue in the neighbouring book (Genesis 50 → Exodus 1), in Library book order.
    const acrossBook=async(direction:'previous'|'next')=>{
      const order=await bibleBookOrder(dbPath,corpusId)
      for(let index=order.indexOf(book)+(direction==='next'?1:-1);index>=0&&index<order.length;index+=direction==='next'?1:-1){
        const found=await asRows(dbPath,corpusId,`SELECT id AS token_id,book,chapter,verse,${positionColumn} AS token_position,${unitExpression} AS unit_id FROM words WHERE book=? ORDER BY CAST(chapter AS INTEGER) ${direction==='next'?'ASC':'DESC'},verse ASC,${positionColumn} ASC LIMIT 1`,[order[index]],1,true),item=found[0]
        if(item)return {corpusId,book:text(item.book),chapter:item.chapter as string|number,verse:item.verse as string|number,contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}
      }
      return undefined
    }
    previous=await adjacent('previous')??await acrossBook('previous');next=await adjacent('next')??await acrossBook('next')
  }else if(corpusId==='ugaritic'){
    // lxs: see the Ugaritic search in simpleSearch.ts (homograph-safe fallback to the lexicon by surface)
    title=location.tablet??text(location.documentId);source='CUC 0.2.8';rows=await documentRows(dbPath,corpusId,`SELECT t.ktu AS tablet_title,l.id AS unit_id,tc.column_label AS group_label,l.line_number AS unit_label,w.id AS token_id,w.word_position AS position,w.surface,w.trailer,w.surface_normalized AS normalized,w.ugaritic_unicode AS script_form,group_concat(DISTINCT COALESCE(lx.project_lemma,m.lemma,lx.dulat_lemma,m.root,CASE WHEN ma.id IS NULL OR (m.morpheme_type='lexical_core' AND lx.id IS NULL AND (lxs.homonym IS NULL OR instr(m.analysis_segment,'('||lxs.homonym||')')>0) AND (instr(m.analysis_segment,'[')>0)=(COALESCE(lxs.part_of_speech,'') LIKE 'vb%')) THEN COALESCE(lxs.project_lemma,lxs.dulat_lemma) END)) AS lemma,group_concat(DISTINCT COALESCE(lx.gloss,m.gloss,CASE WHEN m.id IS NULL OR m.morpheme_type='lexical_core' THEN ma.gloss_raw END,CASE WHEN ma.id IS NULL OR (m.morpheme_type='lexical_core' AND lx.id IS NULL AND (lxs.homonym IS NULL OR instr(m.analysis_segment,'('||lxs.homonym||')')>0) AND (instr(m.analysis_segment,'[')>0)=(COALESCE(lxs.part_of_speech,'') LIKE 'vb%')) THEN lxs.gloss END)) AS meaning,group_concat(DISTINCT ma.analysis_raw) AS morphology,group_concat(DISTINCT ma.id) AS morphology_ids FROM lines l JOIN tablets t ON t.id=l.tablet_id LEFT JOIN tablet_columns tc ON tc.id=l.tablet_column_id JOIN words w ON w.line_id=l.id LEFT JOIN preferred_morphology ma ON ma.word_id=w.id LEFT JOIN morphemes m ON m.analysis_id=ma.id LEFT JOIN morpheme_lexicon_links ml ON ml.morpheme_id=m.id LEFT JOIN lexicon lx ON lx.id=ml.lexicon_id LEFT JOIN lexicon lxs ON lxs.project_lemma=w.surface WHERE t.id=? GROUP BY w.id ORDER BY tc.position,l.position,w.word_position`,[location.documentId])
    title=location.tablet??(text(rows[0]?.tablet_title)||title)
    for(const row of rows)row.morphology=readableUgariticMorphology(dbPath,row.morphology,row.morphology_ids)
    const adjacent=async(direction:'previous'|'next')=>{if(request.passageOnly)return undefined;const cmp=direction==='previous'?'<':'>',order=direction==='previous'?'DESC':'ASC',found=await asRows(dbPath,corpusId,`SELECT t2.id document_id,t2.ktu,l.id unit_id,w.id token_id,w.word_position token_position FROM tablets current JOIN tablets t2 ON t2.corpus_version_id=current.corpus_version_id JOIN lines l ON l.tablet_id=t2.id JOIN words w ON w.line_id=l.id WHERE current.id=? AND t2.id ${cmp} current.id ORDER BY t2.id ${order},l.position,w.word_position LIMIT 1`,[location.documentId],1),item=found[0];return item?{corpusId,documentId:item.document_id as string|number,tablet:text(item.ktu),contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}:undefined};previous=await adjacent('previous');next=await adjacent('next')
  }else if(corpusId==='oracc'){
    source='ORACC';const textId=location.documentId,hasOraccTranslationSources=Boolean((await asRows(dbPath,corpusId,"SELECT 1 FROM sqlite_master WHERE type='table' AND name='oracc_translation_sources'",[],1))[0]);rows=await documentRows(dbPath,corpusId,`SELECT l.id AS unit_id,NULL AS group_label,l.label AS unit_label,l.transliteration,l.normalized_text,l.translation${hasOraccTranslationSources?`,ots.source_attribution AS translation_attribution,ots.source_url AS translation_source_url,ots.project_license AS translation_license`:''},w.id AS token_id,w.line_token_order AS position,w.form AS surface,w.norm AS normalized,w.cf AS lemma,CASE WHEN TRIM(w.gw) IN ('0','00','00/00') THEN NULL ELSE w.gw END AS meaning,w.morph AS morphology,(SELECT json_object('stem',om.stem,'verb_form',om.verb_form,'tense',om.tense,'mood',om.mood,'voice',om.voice,'grammatical_case',om.grammatical_case,'person',om.person,'gender',om.gender,'grammatical_number',om.grammatical_number,'state',om.state) FROM morphology om WHERE om.word_id=w.id ORDER BY om.analysis_id LIMIT 1) AS oracc_grammar_json,t.oracc_id,t.designation,t.period,t.provenience,p.project,p.subproject,p.project_name FROM texts t JOIN projects p ON p.id=t.project_id JOIN lines l ON l.text_id=t.id ${hasOraccTranslationSources?'LEFT JOIN oracc_translation_sources ots ON ots.line_id=l.id':''} LEFT JOIN words w ON w.line_id=l.id WHERE t.id=? ORDER BY l.line_order,w.line_token_order`,[textId]);const first=rows[0]??{};title=text(first.oracc_id);subtitle=text(first.designation);metadata={oraccId:first.oracc_id,project:oraccProjectLabel(first.project),subproject:oraccPackageLabel(first.project,first.subproject,first.project_name),period:first.period,provenience:first.provenience}
    const adjacent=async(direction:'previous'|'next')=>{if(request.passageOnly)return undefined;const cmp=direction==='previous'?'<':'>',order=direction==='previous'?'DESC':'ASC',found=await asRows(dbPath,corpusId,`SELECT t2.id document_id,t2.oracc_id,l.id unit_id,w.id token_id,w.line_token_order token_position FROM texts current JOIN texts t2 ON t2.project_id=current.project_id JOIN lines l ON l.text_id=t2.id JOIN words w ON w.line_id=l.id WHERE current.id=? AND t2.oracc_id ${cmp} current.oracc_id ORDER BY t2.oracc_id ${order},t2.id ${order},l.line_order,w.line_token_order,w.id LIMIT 1`,[textId],1),item=found[0];return item?{corpusId,documentId:item.document_id as string|number,contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}:undefined};previous=await adjacent('previous');next=await adjacent('next')
  }else if(corpusId==='cdli'){
    source='CDLI ATF';const occurrenceId=location.documentOccurrenceId??Number(location.documentId);rows=await documentRows(dbPath,corpusId,`SELECT l.line_id unit_id,COALESCE(l.object_context||' ','')||COALESCE(l.surface_context||' ','')||COALESCE(l.column_context,'') group_label,l.line_label_raw unit_label,l.transliteration_raw,su.search_unit_id token_id,su.unit_order position,su.surface_raw surface,su.search_form normalized,o.p_id,o.p_occurrence_ordinal,o.header_designation,o.content_status,c.designation,c.period,c.provenience,c.genre,c.language,c.collection,c.museum_no FROM atf_occurrences o LEFT JOIN catalogue c ON c.catalogue_id=o.catalogue_id JOIN transliteration_lines l ON l.occurrence_id=o.occurrence_id LEFT JOIN search_units su ON su.line_id=l.line_id WHERE o.occurrence_id=? ORDER BY l.line_order,su.unit_order`,[occurrenceId]);const integrated=await asRows(dbPath,corpusId,"SELECT 1 present FROM sqlite_master WHERE type='table' AND name='cdli_translations'",[],1);// A long occurrence (Hammurabi has >5,000 translation rows) exceeds the query row cap.
    // Read only the displayed page's explicit source-line alignments, never attach a document-wide translation.
    const layerTable=integrated.length?'cdli_translations':'translations',lineIds=[...new Set(rows.map(row=>row.unit_id))]
    for(let offset=0;offset<lineIds.length;offset+=200){const ids=lineIds.slice(offset,offset+200);cdliLayers.push(...await asRows(dbPath,corpusId,`SELECT translation_id,line_id,language_or_type,raw_text,alignment_status FROM ${layerTable} INDEXED BY idx_translations_occurrence WHERE occurrence_id=? AND line_id IN (${placeholders(ids)}) ORDER BY source_order`,[occurrenceId,...ids],5000,true))}
    const first=rows[0]??{};title=text(first.p_id||location.documentId);subtitle=text(first.header_designation||first.designation);metadata={occurrence:occurrenceId,occurrenceOrdinal:first.p_occurrence_ordinal,period:first.period,provenience:first.provenience,genre:first.genre,language:first.language,collection:first.collection,museumNumber:first.museum_no,contentStatus:first.content_status,searchUnits:'Derived search units; no lexical annotation'}
    const unresolved=await asRows(dbPath,corpusId,integrated.length?"SELECT COUNT(*) total FROM cdli_translations WHERE occurrence_id=? AND language_or_type IN ('en','te.en','ts') AND alignment_status='unresolved'":"SELECT COUNT(*) total FROM translations WHERE occurrence_id=? AND language_or_type IN ('en','te.en','ts') AND alignment_status='unresolved'",[occurrenceId],1);if(number(unresolved[0]?.total))metadata.unresolvedTranslationUnits=number(unresolved[0]?.total)
    const adjacent=async(direction:'previous'|'next')=>{if(request.passageOnly)return undefined;const cmp=direction==='previous'?'<':'>',order=direction==='previous'?'DESC':'ASC',occurrences=await asRows(dbPath,corpusId,`SELECT occurrence_id,p_id FROM atf_occurrences WHERE occurrence_id ${cmp} ? AND has_transliteration_content=1 ORDER BY occurrence_id ${order} LIMIT 1`,[occurrenceId],1),occurrence=occurrences[0];if(!occurrence)return undefined;const found=await asRows(dbPath,corpusId,'SELECT l.line_id,su.search_unit_id,su.unit_order FROM transliteration_lines l LEFT JOIN search_units su ON su.line_id=l.line_id WHERE l.occurrence_id=? AND l.has_text=1 ORDER BY l.line_order,su.unit_order LIMIT 1',[occurrence.occurrence_id],1),item=found[0];return item?{corpusId,documentOccurrenceId:number(occurrence.occurrence_id),documentId:text(occurrence.p_id),contextUnitId:item.line_id as string|number,tokenId:(item.search_unit_id??item.line_id) as string|number,tokenPosition:number(item.unit_order)||1}:undefined};previous=await adjacent('previous');next=await adjacent('next')
  }else if(corpusId==='dss'||corpusId==='dss_extrabiblical'){
    source=corpusId==='dss'?'DSS TF':'ExtraBiblical TF';rows=await documentRows(dbPath,corpusId,`SELECT l.id AS unit_id,pu.label AS group_label,l.line_label AS unit_label,w.id AS token_id,w.word_position AS position,w.surface_full AS surface,w.surface_normalized AS normalized,group_concat(DISTINCT COALESCE(NULLIF(m.lemma,''),(SELECT ab.lemma FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.lemma,'') IS NOT NULL ORDER BY ab.id LIMIT 1))) AS lemma,(SELECT group_concat(DISTINCT COALESCE(NULLIF(le.thb_definition,''),NULLIF(le.strongs_definition,''),NULLIF(le.bdb_definition,''))) FROM morphology_analyses lm JOIN lexicon_links ll ON ll.morphology_analysis_id=lm.id JOIN lexicon_entries le ON le.id=ll.lexicon_entry_id WHERE lm.word_id=w.id) AS meaning,group_concat(DISTINCT COALESCE(COALESCE(NULLIF(m.morphology_raw,''),(SELECT ab.morphology_raw FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.morphology_raw,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),TRIM(COALESCE(COALESCE(NULLIF(m.verbal_stem,''),(SELECT ab.verbal_stem FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.verbal_stem,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'')||' '||COALESCE(COALESCE(NULLIF(m.verbal_form,''),(SELECT ab.verbal_form FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.verbal_form,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'')))) AS morphology,json_group_array(json_object('morphology_raw',COALESCE(NULLIF(m.morphology_raw,''),(SELECT ab.morphology_raw FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.morphology_raw,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'pos',COALESCE(NULLIF(m.pos,''),(SELECT ab.pos FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.pos,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'verbal_stem',COALESCE(NULLIF(m.verbal_stem,''),(SELECT ab.verbal_stem FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.verbal_stem,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'verbal_form',COALESCE(NULLIF(m.verbal_form,''),(SELECT ab.verbal_form FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.verbal_form,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'person',COALESCE(NULLIF(m.person,''),(SELECT ab.person FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.person,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'gender',COALESCE(NULLIF(m.gender,''),(SELECT ab.gender FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.gender,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'grammatical_number',COALESCE(NULLIF(m.grammatical_number,''),(SELECT ab.grammatical_number FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.grammatical_number,'') IS NOT NULL ORDER BY ab.id LIMIT 1)),'state',COALESCE(NULLIF(m.state,''),(SELECT ab.state FROM morphology_analyses ab WHERE ab.word_id=w.id AND ab.morphology_layer='Abegg' AND NULLIF(ab.state,'') IS NOT NULL ORDER BY ab.id LIMIT 1)))) AS dss_analysis_json,d.canonical_designation AS document FROM document_occurrences o JOIN documents d ON d.id=o.document_id JOIN lines l ON l.document_occurrence_id=o.id LEFT JOIN physical_units pu ON pu.id=l.physical_unit_id LEFT JOIN words w ON w.line_id=l.id LEFT JOIN morphology_analyses m ON m.id=(SELECT dm.id FROM morphology_analyses dm WHERE dm.word_id=w.id ORDER BY CASE dm.morphology_layer WHEN 'ETCBC-derived' THEN 0 WHEN 'Abegg' THEN 1 ELSE 2 END,dm.id LIMIT 1) WHERE o.id=? GROUP BY w.id ORDER BY pu.position,l.line_position,w.word_position`,[location.documentOccurrenceId]);title=text(rows[0]?.document??location.documentId)
    // DSS TF: Library folder order (book / topic, numbers compared as numbers); the ETCBC volume is one flat list in designation order.
    const order=corpusId==='dss'?dssFolderSequence(dbPath):memoForFile(dbPath,`dss-document-order:${corpusId}`,()=>{
      const db=openPooledReadonly(dbPath),rows=db.prepare('SELECT o.id id,d.canonical_designation name FROM document_occurrences o JOIN documents d ON d.id=o.document_id JOIN lines l ON l.document_occurrence_id=o.id GROUP BY o.id').all() as Array<{id:number;name:string}>
      return rows.sort((a,b)=>dssDesignationCompare(a.name,b.name)||a.id-b.id)
    })
    const adjacent=async(direction:'previous'|'next')=>{if(request.passageOnly)return undefined;
      const index=order.findIndex(row=>row.id===Number(location.documentOccurrenceId)),target=index<0?undefined:order[index+(direction==='previous'?-1:1)]
      if(!target)return undefined
      const found=await asRows(dbPath,corpusId,'SELECT l.id unit_id,w.id token_id,w.word_position token_position FROM lines l JOIN words w ON w.line_id=l.id WHERE l.document_occurrence_id=? ORDER BY l.line_position,w.word_position LIMIT 1',[target.id],1),item=found[0]
      return item?{corpusId,documentOccurrenceId:target.id,documentId:target.name,contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}:undefined
    };previous=await adjacent('previous');next=await adjacent('next')
  }else if(corpusId==='hittite'){
    // CROSS JOIN: look up the document's own words; otherwise SQLite may scan all 1.8M analyses through the covering index.
    source='TLHdig';rows=await documentRows(dbPath,corpusId,`WITH relevant_words AS MATERIALIZED (SELECT l.id AS unit_id,NULL AS group_label,l.line_label AS unit_label,l.line_position,w.id AS token_id,w.source_word_position AS position,w.transliteration AS surface,w.normalized_form AS normalized,w.effective_language,d.canonical_document_id AS document,o.cth_number FROM document_occurrences o JOIN documents d ON d.id=o.document_id JOIN lines l ON l.document_occurrence_id=o.id LEFT JOIN words w ON w.line_id=l.id WHERE o.id=?),analysis_stats AS MATERIALIZED (SELECT ma.word_id,COUNT(*) AS candidate_count,SUM(ma.is_selected) AS selected_count,MAX(CASE WHEN ma.is_selected=1 THEN ma.id END) AS selected_id,MIN(ma.id) AS sole_id FROM relevant_words rw CROSS JOIN morphology_analyses ma ON ma.word_id=rw.token_id GROUP BY ma.word_id),candidate_rows AS MATERIALIZED (SELECT ca.word_id,ca.id,ca.candidate_rank,ca.is_selected,ca.lemma,ca.lexical_gloss_de,ca.morphology_raw,ca.paradigm_class_raw,cs.source_name FROM morphology_analyses ca JOIN relevant_words rw ON rw.token_id=ca.word_id JOIN annotation_sources cs ON cs.id=ca.annotation_source_id ORDER BY ca.word_id,ca.is_selected DESC,COALESCE(ca.candidate_rank,2147483647),ca.id),candidate_json AS MATERIALIZED (SELECT word_id,json_group_array(json_object('id',id,'rank',candidate_rank,'selected',is_selected,'lemma',lemma,'meaning',lexical_gloss_de,'morphology',morphology_raw,'partOfSpeech',paradigm_class_raw,'source',source_name)) AS analyses FROM candidate_rows GROUP BY word_id) SELECT rw.unit_id,rw.group_label,rw.unit_label,rw.token_id,rw.position,rw.surface,rw.normalized,rw.effective_language,rw.document,rw.cth_number,ma.lemma,ma.lexical_gloss_de AS meaning,ma.morphology_raw AS morphology,s.source_name AS annotation_source,CASE WHEN st.selected_count=1 THEN 'selected' WHEN st.candidate_count=1 THEN 'sole_candidate' WHEN st.candidate_count>1 THEN 'multiple_candidates' ELSE 'unannotated' END AS analysis_status,CASE WHEN ma.lexical_gloss_de IS NOT NULL AND ma.lexical_gloss_de<>'' THEN 'German' END AS gloss_language,cj.analyses AS candidate_analyses FROM relevant_words rw LEFT JOIN analysis_stats st ON st.word_id=rw.token_id LEFT JOIN morphology_analyses ma ON ma.id=CASE WHEN st.selected_count=1 THEN st.selected_id WHEN st.candidate_count=1 THEN st.sole_id END LEFT JOIN annotation_sources s ON s.id=ma.annotation_source_id LEFT JOIN candidate_json cj ON cj.word_id=rw.token_id ORDER BY rw.line_position,rw.position`,[location.documentOccurrenceId]);title=text(rows[0]?.document??location.documentId);metadata={cth:rows[0]?.cth_number}
    const adjacent=async(direction:'previous'|'next')=>{if(request.passageOnly)return undefined;const cmp=direction==='previous'?'<':'>',order=direction==='previous'?'DESC':'ASC',found=await asRows(dbPath,corpusId,`SELECT o2.id document_occurrence_id,d2.canonical_document_id,l.id unit_id,w.id token_id,w.source_word_position token_position FROM document_occurrences current JOIN documents d ON d.id=current.document_id JOIN document_occurrences o2 ON COALESCE(o2.cth_number,'')=COALESCE(current.cth_number,'') JOIN documents d2 ON d2.id=o2.document_id JOIN lines l ON l.document_occurrence_id=o2.id JOIN words w ON w.line_id=l.id WHERE current.id=? AND d2.canonical_document_id ${cmp} d.canonical_document_id ORDER BY d2.canonical_document_id ${order},o2.id ${order},l.line_position,w.source_word_position LIMIT 1`,[location.documentOccurrenceId],1),item=found[0];return item?{corpusId,documentOccurrenceId:number(item.document_occurrence_id),documentId:text(item.canonical_document_id),contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}:undefined};previous=await adjacent('previous');next=await adjacent('next')
  }else if(corpusId==='mishnah'){
    source='Mishnah source / derived tokenization';const chapterId=location.documentId;rows=await documentRows(dbPath,corpusId,`SELECT s.id unit_id,NULL group_label,COALESCE(s.label,s.id) unit_label,s.text segment_text,w.id token_id,w.word_position position,w.surface,w.normalized,t.name_en tractate,t.name_he tractate_he,c.chapter_number,c.chapter_he,(SELECT group_concat(DISTINCT m.marker_type) FROM markers m WHERE m.segment_id=s.id) structural_markers FROM chapters c JOIN tractates t ON t.id=c.tractate_id JOIN segments s ON s.chapter_id=c.id LEFT JOIN words w ON w.segment_id=s.id WHERE c.id=? ORDER BY s.row_number,s.column_number,w.word_position`,[chapterId]);title=text(rows[0]?.tractate);subtitle=`Chapter ${text(rows[0]?.chapter_number)}`;metadata={tractateHebrew:rows[0]?.tractate_he,chapterHebrew:rows[0]?.chapter_he}
    const adjacent=async(direction:'previous'|'next')=>{if(request.passageOnly)return undefined;const cmp=direction==='previous'?'<':'>',order=direction==='previous'?'DESC':'ASC',found=await asRows(dbPath,corpusId,`SELECT c2.id document_id,s.id unit_id,w.id token_id,w.word_position token_position,c2.chapter_number FROM chapters current JOIN chapters c2 ON c2.tractate_id=current.tractate_id JOIN segments s ON s.chapter_id=c2.id JOIN words w ON w.segment_id=s.id WHERE current.id=? AND c2.chapter_number ${cmp} current.chapter_number ORDER BY c2.chapter_number ${order},s.row_number,s.column_number,w.word_position LIMIT 1`,[chapterId],1),item=found[0];return item?{corpusId,documentId:item.document_id as string|number,chapter:item.chapter_number as string|number,contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}:undefined}
    // Past a tractate's first/last chapter, continue in the neighbouring tractate (Library order: seder position, then tractate position).
    const acrossTractate=async(direction:'previous'|'next')=>{const cmp=direction==='previous'?'<':'>',order=direction==='previous'?'DESC':'ASC',found=await asRows(dbPath,corpusId,`WITH ordered AS (SELECT t.id,ROW_NUMBER() OVER(ORDER BY sd.position,t.position_in_seder,t.id) rank FROM tractates t JOIN sedarim sd ON sd.id=t.seder_id) SELECT c2.id document_id,s.id unit_id,w.id token_id,w.word_position token_position,c2.chapter_number FROM chapters current JOIN ordered cur ON cur.id=current.tractate_id JOIN ordered o2 ON o2.rank ${cmp} cur.rank JOIN chapters c2 ON c2.tractate_id=o2.id JOIN segments s ON s.chapter_id=c2.id JOIN words w ON w.segment_id=s.id WHERE current.id=? ORDER BY o2.rank ${order},c2.chapter_number ${order},s.row_number,s.column_number,w.word_position LIMIT 1`,[chapterId],1),item=found[0];return item?{corpusId,documentId:item.document_id as string|number,chapter:item.chapter_number as string|number,contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}:undefined}
    previous=await adjacent('previous')??await acrossTractate('previous');next=await adjacent('next')??await acrossTractate('next')
  }else if(corpusId==='targum'||corpusId==='sp'||corpusId==='syriac'||corpusId==='aleppo'){
    const documentId=location.documentId,chapter=String(location.chapter);source=corpusId==='targum'?'ETCBC Targum':corpusId==='sp'?'DT-UCPH / CACCHT Samaritan Pentateuch':corpusId==='aleppo'?'Aleppo Codex · MAM (CC BY-SA 4.0)':'ETCBC / CACCHT Syriac';rows=await documentRows(dbPath,corpusId,`SELECT v.id unit_id,NULL group_label,v.verse unit_label,v.text verse_text,w.id token_id,w.word_position position,w.surface,w.trailer,w.search_form normalized,${corpusId==='sp'?"COALESCE(NULLIF(w.lemma_utf8,''),w.lemma)":'w.lemma'} AS lemma,w.gloss meaning,w.morphology_json morphology,w.language,d.name document,d.book,v.chapter,${corpusId==='sp'?"json_extract(w.annotation_json,'$.prediction')":"NULL"} source_prediction,${corpusId==='sp'?"json_extract(w.annotation_json,'$.ETCBC_parsing')":"NULL"} etcbc_parsing FROM documents d JOIN verses v ON v.document_id=d.id LEFT JOIN words w ON w.verse_id=v.id WHERE d.id=? AND v.chapter=? ORDER BY CAST(v.verse AS INTEGER),v.id,w.word_position`,[documentId,chapter]);if(corpusId==='targum')for(const row of rows)row.morphology=readableTargumMorphology(row.morphology);title=corpusId==='aleppo'?biblicalBookDisplayName('bhs',text(rows[0]?.book??location.book)):text(rows[0]?.document??location.book);subtitle=`Chapter ${chapter}`;metadata={}  // book/annotation-source lines are not shown to users
    const adjacent=async(direction:'previous'|'next')=>{if(request.passageOnly)return undefined;const cmp=direction==='previous'?'<':'>',order=direction==='previous'?'DESC':'ASC',found=await asRows(dbPath,corpusId,`SELECT v.id unit_id,w.id token_id,w.word_position token_position,v.book,v.chapter,v.verse FROM verses v JOIN words w ON w.verse_id=v.id WHERE v.document_id=? AND CAST(v.chapter AS INTEGER) ${cmp} CAST(? AS INTEGER) ORDER BY CAST(v.chapter AS INTEGER) ${order},CAST(v.verse AS INTEGER),v.id,w.word_position LIMIT 1`,[documentId,chapter],1),item=found[0];return item?{corpusId,documentId,book:text(item.book),chapter:item.chapter as string|number,verse:item.verse as string|number,contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}:undefined}
    // Past a book's first/last chapter, continue in the neighbouring book of the same collection in Library order
    // (Targum: within the same witness, biblical book order; SP/Syriac/Aleppo: document order).
    const acrossDocument=async(direction:'previous'|'next')=>{
      const documents=await asRows(dbPath,corpusId,`SELECT id,book,${corpusId==='targum'?"json_extract(source_metadata_json,'$.witness')":'NULL'} witness FROM documents ORDER BY id`,[],5000,true)
      const current=documents.find(row=>String(row.id)===String(documentId));if(!current)return undefined
      const ordered=documents.filter(row=>corpusId!=='targum'||text(row.witness)===text(current.witness))
      if(corpusId==='targum')ordered.sort((a,b)=>biblicalBookOrder(resolveBibleBookName(text(a.book))??text(a.book))-biblicalBookOrder(resolveBibleBookName(text(b.book))??text(b.book))||number(a.id)-number(b.id))
      for(let index=ordered.findIndex(row=>String(row.id)===String(documentId))+(direction==='next'?1:-1);index>=0&&index<ordered.length;index+=direction==='next'?1:-1){
        const target=ordered[index].id,found=await asRows(dbPath,corpusId,`SELECT v.id unit_id,w.id token_id,w.word_position token_position,v.book,v.chapter,v.verse FROM verses v JOIN words w ON w.verse_id=v.id WHERE v.document_id=? ORDER BY CAST(v.chapter AS INTEGER) ${direction==='next'?'ASC':'DESC'},CAST(v.verse AS INTEGER),v.id,w.word_position LIMIT 1`,[target],1),item=found[0]
        if(item)return {corpusId,documentId:target as string|number,book:text(item.book),chapter:item.chapter as string|number,verse:item.verse as string|number,contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}
      }
      return undefined
    }
    previous=await adjacent('previous')??await acrossDocument('previous');next=await adjacent('next')??await acrossDocument('next')
  }else if(corpusId==='egyptian'){
    source='Egyptian corpus source';rows=await documentRows(dbPath,corpusId,`SELECT so.id AS unit_id,NULL AS group_label,COALESCE(so.sentence_position,so.id) AS unit_label,so.surface_text,COALESCE(NULLIF(so.translation_de,''),so.translation_en) AS translation,CASE WHEN NULLIF(so.translation_de,'') IS NOT NULL THEN 'de' WHEN NULLIF(so.translation_en,'') IS NOT NULL THEN 'en' END AS translation_language_code,wo.id AS token_id,wo.word_position AS position,wo.transcription AS surface,wo.normalized_form AS normalized,(SELECT group_concat(DISTINCT ma.lemma_form) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence WHERE ma.word_occurrence_id=wo.id) AS lemma,(SELECT group_concat(DISTINCT le.gloss_en) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence JOIN lexicon_entries le ON le.namespace=ma.lemma_namespace AND le.source_lemma_id=ma.lemma_id WHERE ma.word_occurrence_id=wo.id AND NULLIF(le.gloss_en,'') IS NOT NULL) AS meaning,(SELECT group_concat(DISTINCT ma.morphology_raw) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence WHERE ma.word_occurrence_id=wo.id) AS morphology,(SELECT ma.aed_tei_lemma_id FROM morphology_analyses ma WHERE ma.word_occurrence_id=wo.id AND ma.aed_tei_lemma_id IS NOT NULL LIMIT 1) AS aed_tei_lemma_id,(SELECT mv.morphology_raw FROM morphology_analyses ma JOIN egyptian_morphology_values mv ON mv.id=ma.aed_tei_morphology_value_id WHERE ma.word_occurrence_id=wo.id LIMIT 1) AS aed_tei_morphology_raw,(SELECT tm.raw_tei_xml FROM egyptian_text_marks tm WHERE tm.word_occurrence_id=wo.id) AS egyptian_tei_raw_xml,d.canonical_document_id AS document,d.title FROM sentence_occurrences so JOIN sentences se ON se.id=so.sentence_id JOIN documents d ON d.id=se.document_id LEFT JOIN word_occurrences wo ON wo.sentence_occurrence_id=so.id WHERE so.document_occurrence_id=? ORDER BY so.sentence_position,wo.word_position`,[location.documentOccurrenceId]);title=text(rows[0]?.title??rows[0]?.document??location.documentId);for(const row of rows)row.morphology=readableEgyptianMorphology(row.morphology)
    const adjacent=async(direction:'previous'|'next')=>{if(request.passageOnly)return undefined;const cmp=direction==='previous'?'<':'>',order=direction==='previous'?'DESC':'ASC',found=await asRows(dbPath,corpusId,`WITH candidate AS MATERIALIZED (SELECT o2.id,d2.canonical_document_id FROM document_occurrences current JOIN documents d ON d.id=current.document_id JOIN document_occurrences o2 ON o2.corpus_id=current.corpus_id JOIN documents d2 ON d2.id=o2.document_id WHERE current.id=? AND d2.canonical_document_id ${cmp} d.canonical_document_id AND EXISTS(SELECT 1 FROM sentence_occurrences so JOIN word_occurrences wo ON wo.sentence_occurrence_id=so.id WHERE so.document_occurrence_id=o2.id) ORDER BY d2.canonical_document_id ${order},o2.id ${order} LIMIT 1) SELECT candidate.id document_occurrence_id,candidate.canonical_document_id,so.id unit_id,wo.id token_id,wo.word_position token_position FROM candidate JOIN sentence_occurrences so ON so.document_occurrence_id=candidate.id JOIN word_occurrences wo ON wo.sentence_occurrence_id=so.id ORDER BY so.sentence_position,wo.word_position LIMIT 1`,[location.documentOccurrenceId],1),item=found[0];return item?{corpusId,documentOccurrenceId:number(item.document_occurrence_id),documentId:text(item.canonical_document_id),contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}:undefined};previous=await adjacent('previous');next=await adjacent('next')
  }else{
    source='Greek TEI / CTS';const passage=await asRows(dbPath,corpusId,'SELECT edition_id,passage_order FROM passages WHERE id=?',[location.contextUnitId],1),basis=passage[0]??{},clauses=['p.edition_id=?','p.passage_order BETWEEN ? AND ?'],params:unknown[]=[basis.edition_id,Math.max(1,number(basis.passage_order)-50),number(basis.passage_order)+50]
    rows=await documentRows(dbPath,corpusId,`SELECT p.id AS unit_id,COALESCE(p.book,p.chapter) AS group_label,p.citation AS unit_label,p.text AS passage_text,t.id AS token_id,t.token_position AS position,${greekTokens(dbPath).text}.surface,${greekTokens(dbPath).text}.normalized,w.title AS work_title,a.canonical_name AS author,e.urn,e.source_corpus FROM passages p JOIN editions e ON e.id=p.edition_id JOIN works w ON w.id=e.work_id JOIN authors a ON a.id=w.author_id LEFT JOIN ${greekTokens(dbPath).table} t ON ${greekTokens(dbPath).on}${greekTokens(dbPath).forms} WHERE ${clauses.join(' AND ')} ORDER BY p.passage_order,t.token_position`,params);title=text(rows[0]?.work_title);subtitle=text(rows[0]?.author);metadata={urn:rows[0]?.urn}
    if(basis.edition_id){const adjacent=async(direction:'previous'|'next')=>{if(request.passageOnly)return undefined;const cmp=direction==='previous'?'<':'>',order=direction==='previous'?'DESC':'ASC',found=await asRows(dbPath,corpusId,`SELECT e2.id edition_id,e2.work_id,p.id unit_id,COALESCE(t.id,p.id) token_id,COALESCE(t.token_position,1) token_position FROM editions current JOIN editions e2 ON e2.work_id=current.work_id JOIN passages p ON p.edition_id=e2.id LEFT JOIN ${greekTokens(dbPath).table} t ON ${greekTokens(dbPath).on} WHERE current.id=? AND e2.urn ${cmp} current.urn ORDER BY e2.urn ${order},p.passage_order,t.token_position LIMIT 1`,[basis.edition_id],1),item=found[0];return item?{corpusId,editionId:item.edition_id as string|number,workId:item.work_id as string|number,contextUnitId:item.unit_id as string|number,tokenId:item.token_id as string|number,tokenPosition:number(item.token_position)}:undefined};previous=await adjacent('previous');next=await adjacent('next')}
  }
  let units=readerUnits(rows,(row,tokens)=>corpusId==='bhs'||corpusId==='ugaritic'?reconstructedWithTrailers(tokens):corpusId==='cdli'?text(row.transliteration_raw):corpusId==='oracc'?text(row.transliteration):corpusId==='mishnah'?text(row.segment_text):corpusId==='targum'||corpusId==='sp'||corpusId==='syriac'||corpusId==='aleppo'?reconstructedWithTrailers(tokens):corpusId==='egyptian'?text(row.surface_text):corpusId==='classical_greek'?text(row.passage_text):corpusId==='dss'||corpusId==='dss_extrabiblical'?joinedDssLine(tokens):reconstructed(tokens),corpusId==='cdli'?row=>text(row.transcription)||undefined:corpusId==='oracc'?row=>text(row.normalized_text)||undefined:corpusId==='ugaritic'?(_row,tokens)=>reconstructedScript(tokens)||undefined:undefined)
  if(corpusId==='hittite'&&units.length){
    const tokens=units.flatMap(unit=>unit.tokens),wordIds=unique(tokens.map(item=>Number(item.id)).filter(Number.isSafeInteger)),lineIds=units.map(unit=>Number(unit.id)).filter(Number.isSafeInteger),marksByWord=new Map<number,ReturnType<typeof hittiteSourceMarks>>(),marksByLine=new Map<number,ReturnType<typeof hittiteSourceMarks>>()
    for(let offset=0;offset<wordIds.length;offset+=250){const ids=wordIds.slice(offset,offset+250),items=await asRows(dbPath,corpusId,`SELECT id,word_id,line_id,annotation_type,value FROM textual_annotations WHERE word_id IN (${placeholders(ids)}) AND annotation_type='note' AND value IS NOT NULL AND trim(value)<>'' ORDER BY word_id,id`,ids,5000);const groupedMarks=groupRows(items,row=>number(row.word_id));for(const [id,group] of groupedMarks)marksByWord.set(id,hittiteSourceMarks(group))}
    for(let offset=0;offset<lineIds.length;offset+=250){const ids=lineIds.slice(offset,offset+250),items=await asRows(dbPath,corpusId,`SELECT id,word_id,line_id,annotation_type,value FROM textual_annotations WHERE line_id IN (${placeholders(ids)}) AND word_id IS NULL AND annotation_type='note' AND value IS NOT NULL AND trim(value)<>'' ORDER BY line_id,id`,ids,5000);const groupedMarks=groupRows(items,row=>number(row.line_id));for(const [id,group] of groupedMarks)marksByLine.set(id,hittiteSourceMarks(group))}
    units=units.map(unit=>({...unit,sourceTextMarks:marksByLine.get(Number(unit.id)),tokens:unit.tokens.map(item=>({...item,sourceTextMarks:marksByWord.get(Number(item.id))}))}))
  }
  if(corpusId==='dss_extrabiblical')units=attachExtraBiblicalTranslations(dbPath,relatedPaths?.extraTranslations,title,units)
  if(corpusId==='mishnah')units=attachMishnahEnglish(dbPath,units)
  if(corpusId==='oracc'){units=attachOraccTranslations(dbPath,units,relatedPaths?.oraccTranslations);if(request.passageOnly&&Number.isSafeInteger(Number(location.documentId)))units=attachOraccCoveringTranslations(dbPath,Number(location.documentId),units,relatedPaths?.oraccTranslations);units=attachOraccCuneiform(dbPath,units)}
  if(corpusId==='hittite')units=attachHittiteCuneiform(dbPath,units)
  if(corpusId==='dss'||corpusId==='dss_extrabiblical')units=attachDssReaderSigns(dbPath,units)
  if(corpusId==='dss'){
    units=attachDssTranslations(dssTranslationPath(dbPath,relatedPaths?.dssTranslation),title,units)
    const differences=dssDifferenceIds(dbPath,units.flatMap(unit=>unit.tokens.map(token=>Number(token.id))))
    units=units.map(unit=>({...unit,tokens:unit.tokens.map(token=>({...token,differs:differences.has(Number(token.id))}))}))
  }
  if(corpusId==='sp'||corpusId==='aleppo'){
    const book=resolveBiblicalBookCode('bhs',String(rows[0]?.book??location.book??'')),chapter=Number(location.chapter)
    if(book&&chapter){
      const words=corpusId==='aleppo'?loadAleppoChapter(dbPath,book,chapter):loadSpChapter(dbPath,book,chapter,relatedPaths?.bhs)
      const byId=new Map(Object.values(words).flatMap(entry=>Array.isArray(entry)?entry:entry.words).map(word=>[String(word.id),word]))
      units=units.map(unit=>({...unit,tokens:unit.tokens.map(token=>{const word=byId.get(String(token.id));return {...token,...(corpusId==='aleppo'&&word?{surface:word.text}:{}),apparatus:word?.apparatus,differs:word?.differs,...(word&&'masorahNotes' in word&&word.masorahNotes?{masorahNotes:word.masorahNotes}:{})}})}))
    }
    if(corpusId==='aleppo'){units=units.map(unit=>({...unit,primaryText:reconstructedWithTrailers(unit.tokens)}));metadata.aleppoSigla=loadAleppoSigla(dbPath)}
  }
  if(corpusId==='lxx')units=units.map(unit=>({...unit,tokens:unit.tokens.map(token=>({...token,morphology:readableLxxMorphology(token.morphology)}))}))
  if(corpusId==='targum')units=attachTargumMarks(dbPath,units)
  if(corpusId==='ugaritic')units=attachUgariticTranslations(ugariticTranslationPaths(dbPath,relatedPaths?.ugariticTranslations),title,attachUgariticAnalysis(dbPath,attachUgariticMarks(dbPath,units)))
  if(corpusId==='bhs')units=attachBhsSuffixes(dbPath,units)
  if(corpusId==='nt')units=attachNtDiscourse(dbPath,units)
  if(corpusId==='egyptian')units=attachEgyptianHieroglyphs(dbPath,units)
  if(corpusId==='bhs'){
    metadata={...metadata,bdbAvailable:Boolean(relatedPaths?.bdb)}
    if(relatedPaths?.bdb){const mappings=readerBdbMappings(relatedPaths.bdb,dbPath,units.flatMap(unit=>unit.tokens.map(item=>item.id)));units=units.map(unit=>({...unit,tokens:unit.tokens.map(item=>{const match=mappings.get(String(item.id));return {...item,bdbEntries:match?.entries,bdbMappingState:match?.state??'unmatched'}})}))}
  }
  // CATSS correspondence is an additive layer.  It is loaded once for the
  // bounded Reader page and attached to the existing token identities.
  if (corpusId === 'bhs' && relatedPaths?.lxx) {
    await requireLxxCatssDatabase(relatedPaths.lxx)
    const bhsIds = units.flatMap(unit => unit.tokens.map(item => item.id))
    const allLinks = await getBhsWordsLxxCorrespondence(relatedPaths.lxx, bhsIds)
    const allMemberLinks = await getBhsWordsCatssMembers(relatedPaths.lxx, bhsIds)
    const chapterBlocks = await getCatssBhsChapterBlocks(relatedPaths.lxx, text(rows[0]?.book ?? location.book), number(location.chapter))
    // LXX pluses: groups of the same CATSS verse blocks that no MT word reaches (otherwise whole Greek phrases such as
    // Gen 1:11 κατὰ γένος καὶ καθ᾽ ὁμοιότητα, and their notes, would vanish from the LXX line).
    const allPlusRows=await getCatssGroupsInVerseBlocks(relatedPaths.lxx, [...new Set([...allMemberLinks.map(row => number(row.verse_block_id)), ...chapterBlocks.map(row => number(row.id))].filter(Number.isFinite))])
    const joshBNoteVerses=JOSHB_UNMAPPED_ADDENDUMS
    // Keep JoshB additions out of the Hebrew-aligned Greek text, but expose
    // their actual Greek wording as an expandable edition reading on the verse.
    const joshBPartsByRef=new Map<string,Map<number,Array<Record<string,unknown>>>>()
    for(const row of allPlusRows){
      const ref=`${number(row.canonical_chapter)}:${number(row.verse)}`
      if(text(row.edition)!=='JoshB'||!Boolean(row.is_addition)||!joshBNoteVerses.has(ref))continue
      const groups=joshBPartsByRef.get(ref)??new Map<number,Array<Record<string,unknown>>>(),groupId=number(row.alignment_group_id),members=groups.get(groupId)??[]
      if(!members.some(member=>number(member.member_id)===number(row.member_id)))members.push(row)
      groups.set(groupId,members);joshBPartsByRef.set(ref,groups)
    }
    const hiddenJoshBGroups=new Set([...joshBPartsByRef.values()].flatMap(groups=>[...groups.keys()])),joshBNotesByGroup=getCatssNotes(relatedPaths.lxx,[...hiddenJoshBGroups])
    const joshBAdditionsByLabel=new Map<string,NonNullable<DocumentReaderData['units'][number]['editionAdditions']>>()
    for(const [ref,groups] of joshBPartsByRef){
      const [chapterText,verseText]=ref.split(':'),chapter=Number(chapterText),verse=Number(verseText),tokens=[...groups.entries()].flatMap(([groupId,members])=>members.map((row,index)=>({id:number(row.greek_unit_id),surface:text(row.unicode_surface||row.raw_beta),alignmentGroupId:groupId,memberId:number(row.member_id),memberOrder:number(row.member_order),sourceOrder:number(row.source_order),edition:'JoshB',canonicalWordId:row.canonical_word_id==null?undefined:number(row.canonical_word_id),lemma:text(row.canonical_lemma)||undefined,meaning:text(row.canonical_meaning)||undefined,morphology:readableLxxMorphology(text(row.canonical_morphology)),partOfSpeech:text(row.canonical_part_of_speech)||undefined,mappingStatus:text(row.mapping_status)||undefined,relationType:text(row.relation_type)||undefined,isAddition:true,lxxPlus:true,rawValue:text(row.raw_beta)||undefined,...(index===0?{notes:joshBNotesByGroup.get(groupId)}:{})} satisfies CatssLxxToken))).sort((a,b)=>a.sourceOrder-b.sourceOrder||a.memberOrder-b.memberOrder),reading=tokens.map(item=>item.surface).filter(Boolean).join(' ')
      if(!reading&&!tokens.some(item=>item.notes?.length))continue
      const targetIndex=units.findIndex(unit=>Number(unit.label)===verse),anchorIndex=targetIndex>=0?targetIndex:units.reduce((best,unit,index)=>Number(unit.label)<verse&&(best<0||Number(unit.label)>Number(units[best].label))?index:best,-1)
      if(anchorIndex<0)continue
      const anchorLabel=String(units[anchorIndex].label),addition={edition:'JoshB' as const,reference:`${chapter}:${verse}`,text:reading,tokens,...(targetIndex<0?{afterReference:`${chapter}:${anchorLabel}`}:{})}
      joshBAdditionsByLabel.set(anchorLabel,[...(joshBAdditionsByLabel.get(anchorLabel)??[]),addition])
    }
    // Keep edition-specific addition groups out of the BHS-aligned Greek
    // stream, whether or not they have a token link.
    const links=allLinks.filter(row=>!hiddenJoshBGroups.has(number(row.alignment_group_id)))
    const memberLinks=allMemberLinks.filter(row=>!hiddenJoshBGroups.has(number(row.alignment_group_id)))
    const reachedGroups = new Set(memberLinks.map(row => number(row.alignment_group_id)))
    const plusRows = allPlusRows.filter(row => !hiddenJoshBGroups.has(number(row.alignment_group_id))&&!reachedGroups.has(number(row.alignment_group_id)))
    const groupIds=[...reachedGroups,...plusRows.map(row=>number(row.alignment_group_id))]
    const editorial=getCatssEditorialProjection(relatedPaths.lxx,groupIds)
    const notesByGroup = getCatssNotes(relatedPaths.lxx,groupIds,editorial)
    // Bare square-bracket units are CATSS note delimiters, not Greek text. The
    // actual critical note (for example [46]) is already retained in notesByGroup.
    const isCatssBracketDelimiter=(row:Record<string,unknown>)=>row.unicode_surface==null&&(row.raw_beta==='['||row.raw_beta===']')
    // Each plus (or group whose MT word failed to map to BHS) joins the BHS verse whose mapped group comes just before it in the same CATSS block (else just after).
    const plusUnit = new Map<number, string>()
    const blocksById = new Map(chapterBlocks.map(row => [number(row.id), row]))
    const membersByBlock = groupRows(memberLinks, row => number(row.verse_block_id))
    for (const row of plusRows) {
      const block = number(row.verse_block_id), line = number(row.source_line_id), sameBlock = membersByBlock.get(block) ?? []
      const before = sameBlock.filter(item => number(item.source_line_id) <= line).sort((a, b) => number(b.source_line_id) - number(a.source_line_id))[0]
      const anchor = before ?? [...sameBlock].sort((a, b) => number(a.source_line_id) - number(b.source_line_id))[0]
      if (anchor) plusUnit.set(number(row.alignment_group_id), text(anchor.bhs_word_id))
      else {
        // A unique MT verse header is a passage anchor, not a fabricated word
        // correspondence. Never guess which verse an unlinked range belongs to.
        const reference = blocksById.get(block)
        if (reference && (reference.verse_end == null || number(reference.verse_end) === number(reference.verse))) {
          const unit = units.find(item => number(item.label) === number(reference.verse))
          if (unit?.tokens.length) plusUnit.set(number(row.alignment_group_id), text(unit.tokens[0].id))
        }
      }
    }
    const byBhs = new Map<string, ContextToken['lxxCorrespondence']>(),relationsByBhs = new Map<string, ContextToken['alignmentRelations']>()
    for (const row of links) {
      const key = text(row.bhs_word_id), list = byBhs.get(key) ?? []
      list.push({ wordId: number(row.word_id), surface: text(row.surface), lemma: text(row.lemma) || undefined, meaning: text(row.meaning) || undefined, morphology:readableLxxMorphology(text(row.morphology)),partOfSpeech:text(row.part_of_speech)||undefined, relationType: text(row.relation_type) || undefined, mappingStatus: text(row.mapping_status) || undefined, alignmentGroupId: number(row.alignment_group_id), isOmission: Boolean(row.is_omission), isAddition: Boolean(row.is_addition), isTransposition: Boolean(row.is_transposition), isContinuation: Boolean(row.is_continuation), hasRetroversion: Boolean(row.has_retroversion) })
      byBhs.set(key, list)
    }
    for (const row of memberLinks) {
      const key=text(row.bhs_word_id),list=relationsByBhs.get(key)??[],groupId=number(row.alignment_group_id)
      if(!list.some(item=>item.alignmentGroupId===groupId))list.push({alignmentGroupId:groupId,relationType:text(row.relation_type)||undefined,isOmission:Boolean(row.is_omission),isAddition:Boolean(row.is_addition),isTransposition:Boolean(row.is_transposition),isContinuation:Boolean(row.is_continuation),hasRetroversion:Boolean(row.has_retroversion)})
      relationsByBhs.set(key,list)
    }
    units = units.map(unit => ({ ...unit, tokens: unit.tokens.map(item => ({ ...item, alignmentRelations: relationsByBhs.get(text(item.id)), lxxCorrespondence: byBhs.get(text(item.id)) })) }))
    // Bucket member and plus rows by verse once (source order kept) instead of
    // rescanning every row for every verse.
    const unitIndexByWord = new Map(units.flatMap((unit, index) => unit.tokens.map(item => [String(item.id), index] as const)))
    const membersByUnit = groupRows(memberLinks, row => unitIndexByWord.get(String(row.bhs_word_id)))
    const plusByUnit = groupRows(plusRows, row => unitIndexByWord.get(plusUnit.get(number(row.alignment_group_id)) ?? ''))
    const sourceLines = new Map([...memberLinks,...plusRows].map(row=>[number(row.alignment_group_id),number(row.source_line_id)]))
    units = units.map((unit, unitIndex) => {
      const unitMembers = membersByUnit.get(unitIndex) ?? [], unitPlus = plusByUnit.get(unitIndex) ?? []
      // Real members always keep their Greek identity. Note-bearing omission
      // groups get separate, explicitly synthetic placeholders below, never
      // a NULL/NaN identity masquerading as a real Greek word.
      const aligned = unitMembers.filter(row => row.greek_unit_id !== null && row.greek_unit_id !== undefined&&!isCatssBracketDelimiter(row))
      const catssLxxTokens: CatssLxxToken[] = [...new Map(aligned.map(row => [String(row.greek_unit_id), {
        id: number(row.greek_unit_id), surface: text(row.unicode_surface || row.raw_beta), alignmentGroupId: number(row.alignment_group_id), memberId: number(row.member_id), memberOrder: number(row.member_order), sourceOrder: number(row.source_order), edition: text(row.edition) || undefined, canonicalWordId: row.canonical_word_id === null || row.canonical_word_id === undefined ? undefined : number(row.canonical_word_id), lemma:text(row.canonical_lemma)||undefined,meaning:text(row.canonical_meaning)||undefined,morphology:readableLxxMorphology(text(row.canonical_morphology)),partOfSpeech:text(row.canonical_part_of_speech)||undefined,mappingStatus: text(row.mapping_status) || undefined, relationType: text(row.relation_type) || undefined, isOmission: Boolean(row.is_omission), isAddition: Boolean(row.is_addition), isTransposition: Boolean(row.is_transposition), isContinuation: Boolean(row.is_continuation), hasRetroversion: Boolean(row.has_retroversion), rawValue: text(row.raw_beta) || undefined
      } satisfies CatssLxxToken])).values()].sort((a, b) => a.sourceOrder - b.sourceOrder || a.memberOrder - b.memberOrder)
      const shownGroups = new Set<number>()
      for (const item of catssLxxTokens) {
        if (!shownGroups.has(item.alignmentGroupId)) item.notes = notesByGroup.get(item.alignmentGroupId)
        shownGroups.add(item.alignmentGroupId)
      }
      for (const row of unitMembers.filter(row => row.greek_unit_id == null||isCatssBracketDelimiter(row))) {
        const groupId = number(row.alignment_group_id), notes = notesByGroup.get(groupId)
        if (!notes?.length || shownGroups.has(groupId)) continue
        shownGroups.add(groupId)
        catssLxxTokens.push({id:-groupId,memberId:-groupId,alignmentGroupId:groupId,memberOrder:0,sourceOrder:number(row.source_line_id),surface:'—',placeholder:true,isOmission:true,notes})
      }
      for (const row of unitPlus) {
        if(isCatssBracketDelimiter(row))continue
        const groupId = number(row.alignment_group_id), first = !shownGroups.has(groupId)
        shownGroups.add(groupId)
        catssLxxTokens.push({id:number(row.greek_unit_id),surface:text(row.unicode_surface||row.raw_beta),alignmentGroupId:groupId,memberId:number(row.member_id),memberOrder:number(row.member_order),sourceOrder:number(row.source_order),canonicalWordId:row.canonical_word_id==null?undefined:number(row.canonical_word_id),lemma:text(row.canonical_lemma)||undefined,meaning:text(row.canonical_meaning)||undefined,morphology:readableLxxMorphology(text(row.canonical_morphology)),partOfSpeech:text(row.canonical_part_of_speech)||undefined,mappingStatus:text(row.mapping_status)||undefined,relationType:text(row.relation_type)||undefined,isAddition:Boolean(row.is_addition),lxxPlus:Boolean(row.is_addition),...(first?{notes:notesByGroup.get(groupId)}:{})})
      }
      for(const row of unitPlus.filter(isCatssBracketDelimiter)){
        const groupId=number(row.alignment_group_id),notes=notesByGroup.get(groupId)
        if(!notes?.length||shownGroups.has(groupId))continue
        shownGroups.add(groupId);catssLxxTokens.push({id:-groupId,memberId:-groupId,alignmentGroupId:groupId,memberOrder:0,sourceOrder:number(row.source_line_id),surface:'—',placeholder:true,isOmission:true,notes})
      }
      catssLxxTokens.sort((a,b)=>(sourceLines.get(a.alignmentGroupId)??0)-(sourceLines.get(b.alignmentGroupId)??0)||a.memberOrder-b.memberOrder)
      const displayed=moveCatssEditorialMembers(catssLxxTokens,editorial.hiddenMemberIds,editorial.displayOverrides)
      return { ...unit, catssLxxTokens:displayed, catssLxxText: displayed.map(item => item.surface).join(' ') || undefined, catssLxxAvailable: true, editionAdditions:joshBAdditionsByLabel.get(String(unit.label)) }
    })
    // Labels can repeat not only across aligned Greek words but across adjacent
    // BHS verses (e.g. 1 Kings 5:7–8). Process the entire loaded chapter so a
    // CATSS LXX location is shown once at its first verse position.
    units=keepFirstCatssLxxVerseLabels(units)
  } else if (corpusId === 'lxx') {
    await requireLxxCatssDatabase(dbPath)
    const lxxIds = units.flatMap(unit => unit.tokens.map(item => item.id))
    const links = await getLxxWordsMtCorrespondence(dbPath, lxxIds, relatedPaths?.bhs)
    const notes=getCatssNotes(dbPath,[...new Set(links.map(row=>number(row.alignment_group_id)))])
    const joshBNotes=await getJoshBEditionNotesForLxxWords(dbPath,units.flatMap(unit=>unit.tokens.map(item=>({id:item.id,book:String(location.book??''),chapter:location.chapter??'',verse:unit.label}))))
    const joshBReadings=await getJoshBEditionReadingsForLxxWords(dbPath,units.map(()=>({book:String(location.book??''),chapter:location.chapter??''})))
    const additionsByUnit=new Map<string,NonNullable<DocumentReaderData['units'][number]['editionAdditions']>>()
    for(const [reference,reading] of joshBReadings){
      const [chapterText,verseText]=reference.split(':'),chapterNumber=Number(chapterText),verseNumber=Number(verseText)
      const exact=units.find(unit=>Number(unit.label)===verseNumber),anchor=exact??units.filter(unit=>Number(unit.label)<verseNumber).sort((a,b)=>Number(b.label)-Number(a.label))[0]
      if(!anchor)continue
      const addition={edition:'JoshB' as const,reference,text:reading,tokens:[],...(!exact?{afterReference:`${chapterNumber}:${anchor.label}`}:{})},key=String(anchor.id)
      additionsByUnit.set(key,[...(additionsByUnit.get(key)??[]),addition])
    }
    const shownGroups=new Set<number>()
    // CATSS links per Greek word, built once (a per-token filter over the chapter's links was O(tokens × links))
    const linksByWord=new Map<string,typeof links>()
    for(const row of links){const key=text(row.word_id),list=linksByWord.get(key)??[];list.push(row);linksByWord.set(key,list)}
    const byGreek = new Map<string, ContextToken['mtCorrespondence']>()
    for (const row of links) {
      const key = text(row.word_id), list = byGreek.get(key) ?? []
      list.push({ bhsWordId: row.bhs_word_id === null || row.bhs_word_id === undefined ? undefined : number(row.bhs_word_id), surface: text(row.surface) || undefined, lemma: text(row.lexeme) || undefined, relationType: text(row.relation_type) || undefined, mappingStatus: text(row.mapping_status) || undefined, edition: text(row.edition) || undefined })
      byGreek.set(key, list)
    }
    units = units.map(unit => ({ ...unit, editionAdditions:additionsByUnit.get(String(unit.id)), tokens: unit.tokens.map(item => {
      const related=linksByWord.get(text(item.id))??[],first=[...new Map(related.filter(row=>!shownGroups.has(number(row.alignment_group_id))).map(row=>[number(row.alignment_group_id),row])).values()]
      for(const row of first)shownGroups.add(number(row.alignment_group_id))
      return {...item,mtCorrespondence:byGreek.get(text(item.id)),catssNotes:[...first.flatMap(row=>notes.get(number(row.alignment_group_id))??[]),...(joshBNotes.get(text(item.id))??[])],lxxPlus:related.some(row=>Boolean(row.is_addition))}
    }) }))
    const projected=keepFirstCatssLxxVerseLabels(units.map(unit=>({...unit,catssLxxTokens:unit.tokens.map(token=>({...token,notes:token.catssNotes}))})))
    units=projected.map(unit=>({...unit,catssLxxTokens:undefined,tokens:unit.tokens.map((token,index)=>({...token,catssNotes:unit.catssLxxTokens?.[index]?.notes}))}))
    // Psalm151 is an independent LXX composition, not a BHS book extension.
    // Reuse the audited segmentation/translations in its own Library Reader,
    // while retaining the canonical LXX token IDs for word lookup and notes.
    if(String(location.book)==='Ps'&&Number(location.chapter)===151){
      const sourceTokens=new Map(units.flatMap(unit=>unit.tokens.map(token=>[String(token.id),token] as const)))
      const canonicalVerseOne=units.find(unit=>Number(unit.label)===1)
      const psalmUnits=loadBhsPsalm151({...relatedPaths,translations:translationsDbPath}).filter(unit=>unit.supplementary?.workKey==='ps151_lxx')
      units=psalmUnits.map(unit=>{
        const tokens=(unit.supplementary?.sourceWordIds??[]).flatMap(id=>{const token=sourceTokens.get(String(id));return token?[token]:[]})
        const isTitle=Boolean(unit.supplementary?.isTitle),canonical=Number(unit.label.split(':').at(-1))===1?canonicalVerseOne:units.find(item=>Number(item.label)===Number(unit.label.split(':').at(-1)))
        return {...unit,id:isTitle?String(unit.id):String(canonical?.id??unit.id),primaryText:tokens.map(token=>token.surface).join(' '),tokens,canonicalTextMissing:false,catssLxxTokens:undefined,catssLxxText:undefined,catssLxxAvailable:false}
      })
    }
  }
  if(corpusId==='cdli'&&cdliLayers.length){const aligned=cdliLayers.filter(row=>text(row.alignment_status)!=='unresolved'&&row.line_id),collect=(lineId:string|number,kinds:string[])=>aligned.filter(row=>text(row.line_id)===text(lineId)&&kinds.includes(text(row.language_or_type))).map(row=>text(row.raw_text)).join('\n')||undefined;units=units.map(unit=>({...unit,secondaryText:collect(unit.id,['ts']),sourceTranslations:aligned.filter(row=>text(row.line_id)===text(unit.id)&&text(row.language_or_type)!=='ts').map(row=>({id:number(row.translation_id),languageCode:text(row.language_or_type),languageLabel:cdliLanguageLabel(text(row.language_or_type)),text:text(row.raw_text)}))}))}
  if(corpusId==='bhs'&&location.book==='Psalmi'){
    if(Number(location.chapter)===151)units=loadBhsPsalm151Parallel({...relatedPaths,translations:translationsDbPath})
    if(Number(location.chapter)===150&&hasSupplementaryBhsPassage(relatedPaths??{},'Psalmi',151))next=psalm151Location('1',relatedPaths?.lxx?'ps151_lxx':'ps151a_dss')
  }
  const parallel=loadParallelTranslations(translationsDbPath,corpusId,location.book??'',location.chapter??'')
  if(parallel.byVerse.size)units=units.map(unit=>({...unit,parallelTranslations:parallel.byVerse.get(unit.label)}))
  let externalTranslations:DocumentReaderData['externalTranslations'],crossReferences:DocumentReaderData['crossReferences']
  if(corpusId==='oracc'&&/^P\d{6}$/.test(title)&&relatedPaths?.cdli){
    const mergedCdli=await asRows(relatedPaths.cdli,'cdli',"SELECT 1 present FROM sqlite_master WHERE type='table' AND name='cdli_overlap_occurrences'",[],1)
    const occurrences=await asRows(relatedPaths.cdli,'cdli',mergedCdli.length?`SELECT o.occurrence_id,o.p_occurrence_ordinal,o.header_designation designation,(SELECT l.line_id FROM cdli_overlap_lines l WHERE l.occurrence_id=o.occurrence_id ORDER BY l.line_order LIMIT 1) line_id,(SELECT l.line_id FROM cdli_overlap_lines l WHERE l.occurrence_id=o.occurrence_id ORDER BY l.line_order LIMIT 1) token_id FROM cdli_overlap_occurrences o WHERE o.p_id=? ORDER BY o.p_occurrence_ordinal,o.occurrence_id`:`SELECT o.occurrence_id,o.p_occurrence_ordinal,COALESCE(o.header_designation,c.designation) designation,(SELECT l.line_id FROM transliteration_lines l WHERE l.occurrence_id=o.occurrence_id ORDER BY l.line_order LIMIT 1) line_id,(SELECT l.line_id FROM transliteration_lines l WHERE l.occurrence_id=o.occurrence_id ORDER BY l.line_order LIMIT 1) token_id FROM atf_occurrences o LEFT JOIN catalogue c ON c.catalogue_id=o.catalogue_id WHERE o.p_id=? ORDER BY o.p_occurrence_ordinal,o.occurrence_id`,[title],100)
    if(occurrences.length){
      const ids=occurrences.map(item=>item.occurrence_id),translationRows=await asRows(relatedPaths.cdli,'cdli',mergedCdli.length?`SELECT t.translation_id,t.occurrence_id,t.line_id,t.language_or_type,l.line_order,l.line_label_raw,l.transliteration_raw,t.raw_text,t.alignment_status FROM cdli_overlap_translations t JOIN cdli_overlap_lines l ON l.line_id=t.line_id WHERE t.language_or_type<>'ts' AND t.alignment_status<>'unresolved' AND t.occurrence_id IN (${placeholders(ids)}) ORDER BY t.occurrence_id,l.line_order,t.source_order`:`SELECT t.translation_id,t.occurrence_id,t.line_id,t.language_or_type,l.line_order,l.line_label_raw,l.transliteration_raw,t.raw_text,t.alignment_status FROM translations t JOIN transliteration_lines l ON l.line_id=t.line_id WHERE t.language_or_type<>'ts' AND t.alignment_status<>'unresolved' AND t.occurrence_id IN (${placeholders(ids)}) ORDER BY t.occurrence_id,l.line_order,t.source_order`,ids,10_000)
      const alignedOccurrences=occurrences.flatMap(item=>{const occurrenceId=number(item.occurrence_id),sourceRows=translationRows.filter(row=>number(row.occurrence_id)===occurrenceId),lineMap=new Map<number,{lineId:number;lineOrder:number;transliteration:string;label?:string}>();for(const row of sourceRows)lineMap.set(number(row.line_id),{lineId:number(row.line_id),lineOrder:number(row.line_order),transliteration:text(row.transliteration_raw),label:text(row.line_label_raw)||undefined});const aligned=alignCdliTranslationLines(units,[...lineMap.values()]),translations=sourceRows.flatMap(row=>{const targetUnitId=aligned.mapping.get(number(row.line_id));return targetUnitId===undefined?[]:[{id:number(row.translation_id),lineId:number(row.line_id),targetUnitId,lineLabel:text(row.line_label_raw)||undefined,text:text(row.raw_text),languageCode:text(row.language_or_type),languageLabel:cdliLanguageLabel(text(row.language_or_type)),alignmentStatus:text(row.alignment_status)}]});return translations.length?[{occurrenceId,ordinal:number(item.p_occurrence_ordinal),designation:text(item.designation)||undefined,alignment:aligned.mode,mappedLineCount:new Set(translations.map(row=>row.lineId)).size,sourceLineCount:lineMap.size,location:item.line_id?{corpusId:'cdli' as const,documentId:title,documentOccurrenceId:occurrenceId,contextUnitId:item.line_id as number,tokenId:(item.token_id??item.line_id) as number,tokenPosition:1}:undefined,translations}]:[]})
      if(alignedOccurrences.length)externalTranslations={sourceCorpus:'cdli',documentId:title,occurrences:alignedOccurrences}
      // ORACC and CDLI are one corpus now: no "Open in CDLI" / "Open in ORACC" buttons (duplicate CDLI bodies are not kept).
    }
  }
  if(corpusId==='dss_extrabiblical'&&relatedPaths?.iip&&!isDssSectarianDuplicate(title)){
    const adjacent=collectionNeighbours(relatedPaths.iip,location,dbPath);previous=adjacent.previous;next=adjacent.next
  }
  const parallelTranslations=new Map(parallelPassageTranslations(relatedPaths?.parallels,corpusId))
  // 1.0.13: corpus sidecars (ORACC/CDLI, Egyptian) hold the passage translations moved out of Parallels.sqlite.
  const sidecarFile=corpusId==='egyptian'?relatedPaths?.egyptianTranslations:corpusId==='oracc'||corpusId==='cdli'?relatedPaths?.oraccTranslations:undefined
  for(const [unitId,rows] of sidecarPassageTranslations(corpusId,sidecarFile??undefined)){
    const list=[...(parallelTranslations.get(unitId)??[])]
    for(const row of rows)if(!list.some(item=>item.languageCode===row.language_code))list.push({id:passageTranslationId(unitId,row.language_code==='en'?1:0),languageCode:row.language_code,languageLabel:'',text:row.text,parallelPassage:true})
    parallelTranslations.set(unitId,list)
  }
  if(parallelTranslations.size)units=units.map(unit=>{
    const additions=parallelTranslations.get(String(unit.id))
    if(!additions?.length)return unit
    metadata.parallelPassageTranslationDisplay='ui-language'
    // The Egyptian source rendering remains visible above the tagged EN/KO.
    const translation=unit.translation
    return {...unit,translation,sourceTranslations:[...(unit.sourceTranslations??[]),...additions.filter(item=>!(item.languageCode==='en'&&item.text===translation)&&!(unit.sourceTranslations??[]).some(existing=>existing.languageCode===item.languageCode&&existing.text===item.text))]}
  })
  if(corpusId==='egyptian')units=attachEgyptianTranslations(relatedPaths?.egyptianTranslations,units)
  if(corpusId==='classical_greek')units=attachClassicalGreekTranslations(relatedPaths?.classicalGreekTranslations,metadata.urn,units)
  // A Ugarit tablet, or an ORACC text opened from the Ugarit catalog, steps through the Ugarit catalog (KTU 2.1 → 2.2 (ORACC) → 2.3).
  const ugariticPath=corpusId==='ugaritic'?dbPath:relatedPaths?.ugaritic,oraccPath=corpusId==='oracc'?dbPath:relatedPaths?.oracc
  if(!request.passageOnly&&ugariticPath&&oraccPath&&(corpusId==='ugaritic'||(corpusId==='oracc'&&location.catalogCorpus==='ugaritic'))){
    const neighbours=ugariticCatalogNeighbours(corpusId,location,{ugaritic:ugariticPath,oracc:oraccPath})
    if(neighbours){previous=neighbours.previous;next=neighbours.next}
  }
  const counterpart=corpusId==='ugaritic'||corpusId==='oracc'?ugariticOraccCounterpart(corpusId,location,title,{oracc:corpusId==='oracc'?dbPath:relatedPaths?.oracc,ugaritic:corpusId==='ugaritic'?dbPath:relatedPaths?.ugaritic}):undefined
  let searchCorpus:CorpusId|undefined
  if(corpusId==='oracc'&&ugariticPath&&oraccPath){try{if(oraccTextsInUgaritCatalog(ugariticPath,oraccPath).some(item=>item.textId===Number(location.documentId)))searchCorpus='ugaritic'}catch{/* Ugarit DB unavailable: search stays in ORACC */}}
  const heading=corpusId==='oracc'?oraccDocumentTitle(title,subtitle):{title,subtitle}
  return projectPsalm145Additions({corpusId,...heading,source,metadata,units,...(counterpart?{counterpart}:{}),...(searchCorpus?{searchCorpus}:{}),aleppoSigla:corpusId==='aleppo'?loadAleppoSigla(dbPath):undefined,location,previous,next,truncated,readerPage,translationWarning:parallel.warning,translationQueryCount:parallel.queryCount,translationQueryMs:parallel.durationMs,externalTranslations,crossReferences},{...relatedPaths,translations:translationsDbPath})
}
