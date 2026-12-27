import {hebrewUgariticKey,ugariticSearchValue,ugariticGlob} from './ugariticSearchKey'
import {targumMorphologyMatches} from '../../shared/targumMorphology'
import {DSS_SECTARIAN_SQL} from '../../shared/collectionPresentation'
import { corpusById } from '../../shared/corpusRegistry'
import {searchCollection} from './documentCollections'
import {oraccMeaning} from '../../shared/oraccMeaning'
import type { CorpusId, CorpusOptions, CorpusSearchResult, DatabaseSchema, DssMorphologySource, HittiteMorphologySource, SearchCondition, SearchSuggestion, SearchType } from '../../shared/types'
import { runReadonlyQuery } from './readonlyExecutor'
import { assessSearch } from './queryOptimizer'
import { hittiteAnalysisScope } from './hittiteAnalysis'
import { searchLxxHebrewCorrespondences } from './lxxCatss'
import { searchBdb } from './bdb'
import { stat } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { hebrewLemmaSearchKey,hebrewVocalizedFormKey } from '../../shared/hebrew'
export { hebrewLemmaSearchKey } from '../../shared/hebrew'

const qi = (name: string) => `"${name.replaceAll('"', '""')}"`
const allRelations = (schema: DatabaseSchema) => [...schema.views,...schema.tables]
const hasRelation = (schema: DatabaseSchema,name:string) => allRelations(schema).some(item=>item.name===name)

export function greekSearchKey(value: string) {
  return [...value.toLocaleLowerCase('el').normalize('NFD')]
    .filter(char => !/\p{M}/u.test(char)).map(char => char === 'ς' ? 'σ' : char)
    .filter(char => /\p{L}/u.test(char)).join('')
}

export function hebrewSearchKey(value:string) {
  return value.normalize('NFD').replace(/\p{M}/gu,'').normalize('NFC')
}

/** BHSA lexeme identity retains shin/sin dots while ignoring vowel and accent marks. */

export const hebrewToUgariticSearchKey=hebrewUgariticKey

const HEBREW_ONLY=/^[\u05d0-\u05ea]+$/u
export function hebrewToSyriacSearch(value:string,field:SearchType='general') {
  const source=hebrewSearchKey(value).replace(/[\u05da\u05dd\u05df\u05e3\u05e5]/gu,char=>({'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'}[char]??char))
  if(!source||!HEBREW_ONLY.test(source))return undefined
  const nativeMap:Record<string,string>={א:'ܐ',ב:'ܒ',ג:'ܓ',ד:'ܕ',ה:'ܗ',ו:'ܘ',ז:'ܙ',ח:'ܚ',ט:'ܛ',י:'ܝ',כ:'ܟ',ל:'ܠ',מ:'ܡ',נ:'ܢ',ס:'ܣ',ע:'ܥ',פ:'ܦ',צ:'ܨ',ק:'ܩ',ר:'ܪ',ש:'ܫ',ת:'ܬ'}
  const lemmaMap:Record<string,string>={א:'>',ב:'B',ג:'G',ד:'D',ה:'H',ו:'W',ז:'Z',ח:'X',ט:'V',י:'J',כ:'K',ל:'L',מ:'M',נ:'N',ס:'S',ע:'<',פ:'P',צ:'Y',ק:'Q',ר:'R',ש:'C',ת:'T'}
  const map=field==='lemma'?lemmaMap:nativeMap
  return {source,native:[...source].map(char=>nativeMap[char]).join(''),query:[...source].map(char=>map[char]).join('')}
}

export const hittiteExactKey = (value:string) => value.normalize('NFC')
export function hittiteRelaxedKey(value:string) {
  return value.normalize('NFC').toLocaleLowerCase().replace(/[āâ]/g,'a').replace(/[ēê]/g,'e').replace(/[īî]/g,'i').replace(/[ūû]/g,'u')
}
export const vowelRelaxedKey = hittiteRelaxedKey

const greekCorpora = new Set<CorpusId>(['lxx','nt','classical_greek'])
const hebrewScriptCorpora = new Set<CorpusId>(['bhs','dss','mishnah','targum','sp'])

function orderedRelations(schema: DatabaseSchema, corpusId: CorpusId) {
  const def=corpusById(corpusId)!, relations=allRelations(schema)
  return [...def.preferredRelations.flatMap(name=>relations.filter(r=>r.name===name)),...relations.filter(r=>!def.preferredRelations.includes(r.name))]
}

// Classical Greek general search uses search_form only: every surface match is also a search_form match (accent/case-free), and the
// surface index was dropped from the slimmed DB, so OR surface=? scanned all 33.6M tokens (~8 s).
function generalAdapter(schema: DatabaseSchema, corpusId: CorpusId) {
  const preferred: Record<CorpusId,{relations:string[];fields:string[]}>= {
    cairo_geniza:{relations:['texts'],fields:['content']},extra_biblical:{relations:['text_blocks'],fields:['text_content']},
    lsj:{relations:['lexical_entries'],fields:['headword']},
    bdb:{relations:['bdb_entries'],fields:['normalized_headword','consonantal_search_key','plain_search_text']},
    bhs:{relations:['words'],fields:['surface_search','lexeme']}, dss:{relations:['dss_word_context','preferred_morphology','words'],fields:['lemma','surface_normalized']}, dss_extrabiblical:{relations:['dss_word_context','preferred_morphology','words'],fields:['lemma','surface_normalized']},
    ugaritic:{relations:['word_context','words'],fields:['lemma','surface','surface_normalized']}, oracc:{relations:['word_analyses','words'],fields:['cf','norm','norm0','form']},
    hittite:{relations:['hittite_word_context','words'],fields:['lemma','normalized_form','transliteration']}, lxx:{relations:['words'],fields:['lemma_normalized','normalized','lemma','surface']},
    nt:{relations:['words'],fields:['lemma_search','normalized_search','lemma','surface']}, classical_greek:{relations:['token_context','tokens'],fields:['search_form']},
    egyptian:{relations:['egyptian_word_context','canonical_egyptian_words'],fields:['lemma_form','transcription','written_form','normalized_form']},
    aleppo:{relations:['word_context','words'],fields:['search_form','surface']},
    sp:{relations:['word_context','words'],fields:['lemma','search_form','surface']},targum:{relations:['word_context','words'],fields:['lemma','search_form','surface']},syriac:{relations:['word_context','words'],fields:['lemma','search_form','surface']},mishnah:{relations:['word_context','words'],fields:['normalized','surface']},cdli:{relations:['search_units'],fields:['search_form','surface_raw']}

  }
  const spec=preferred[corpusId]
  for(const relationName of spec.relations){
    const relation=allRelations(schema).find(item=>item.name===relationName); if(!relation)continue
    const actual=new Map(relation.columns.map(c=>[c.name.toLowerCase(),c.name]))
    const fields=spec.fields.map(field=>actual.get(field.toLowerCase())).filter((field):field is string=>Boolean(field))
    if(fields.length)return {relation,fields}
  }
  return null
}

export function resolveSemanticRelation(schema: DatabaseSchema, corpusId: CorpusId, conditions: SearchCondition[]) {
  const def=corpusById(corpusId)!
  for(const relation of orderedRelations(schema,corpusId)){
    const names=new Map(relation.columns.map(c=>[c.name.toLowerCase(),c.name])), fieldMap:Partial<Record<SearchType,string>>={}
    for(const type of ['general','surface','normalizedSurface','lemma','root','meaning','morphology','fullText','reference'] as SearchType[]) fieldMap[type]=def.semanticFields[type].map(x=>names.get(x.toLowerCase())).find(Boolean)
    if(conditions.every(c=>fieldMap[c.field]))return {relation,fieldMap}
  }
  return null
}

function nextPrefix(prefix:string){return `${prefix}\u{10ffff}`}
export function operatorSql(field:string,condition:SearchCondition,params:unknown[],normalize=false,rangePrefix=false){
  return baseOperatorSql(field,condition,params,normalize,rangePrefix)
}
function baseOperatorSql(field:string,condition:SearchCondition,params:unknown[],normalize=false,rangePrefix=false){
  let value=normalize?greekSearchKey(condition.value):condition.value.normalize('NFC')
  if(condition.operator==='startsWith'&&rangePrefix){params.push(value,nextPrefix(value));return `(${field} >= ? AND ${field} < ?)`}
  if(condition.operator==='equals'){params.push(value);return `${field} = ?`}
  value=value.replace(/[\\%_]/g,'\\$&')
  if(condition.operator==='contains')value=`%${value}%`; if(condition.operator==='startsWith')value=`${value}%`; if(condition.operator==='endsWith')value=`%${value}`
  params.push(value); return `${field} LIKE ? ESCAPE '\\'`
}

interface BuiltSearch { relation:string;fieldMap:Partial<Record<SearchType,string>>;dataSql:string;countSql:string;params:unknown[];dataParams:unknown[];description:string }

export type SearchBuildOptions=Partial<CorpusOptions>&{dssDocumentClass?:'sectarian'|'extra';hittiteMorphologySource?:HittiteMorphologySource;hittiteLanguage?:string|'all';meaningCandidates?:string[];bhsDatabasePath?:string;bookScope?:string;exactHebrewForm?:boolean}

function buildCdliSearch(conditions:SearchCondition[],page:number,pageSize:number):BuiltSearch{
  if(conditions.length!==1)throw Object.assign(new Error('CDLI search accepts one source-text or reference condition at a time.'),{code:'unsupported_field'})
  const condition=conditions[0],offset=Math.max(0,page-1)*pageSize
  if(['lemma','root','meaning','morphology'].includes(condition.field))throw Object.assign(new Error('CDLI does not provide lexical lemma, gloss, POS, or morphology annotation.'),{code:'unsupported_field'})
  if(condition.field==='reference'){
    const value=condition.value.normalize('NFC'),prefix=`${value.replace(/[\\%_]/g,'\\$&')}%`,where=condition.operator==='equals'?'(o.p_id=? OR c.designation=? OR c.museum_no=?)':'(o.p_id LIKE ? ESCAPE \'\\\' OR c.designation LIKE ? ESCAPE \'\\\' OR c.museum_no LIKE ? ESCAPE \'\\\')',params=[condition.operator==='equals'?value:prefix,condition.operator==='equals'?value:prefix,condition.operator==='equals'?value:prefix]
    const base=`FROM atf_occurrences o LEFT JOIN catalogue c ON c.catalogue_id=o.catalogue_id WHERE ${where}`
    return {relation:'atf_occurrences',fieldMap:{reference:'p_id, designation, museum_no'},dataSql:`SELECT o.occurrence_id AS id,o.occurrence_id AS document_occurrence_id,o.p_id,o.raw_header,o.header_designation,c.designation,c.museum_no,c.period,c.provenience,c.genre,c.language,COALESCE((SELECT line_id FROM transliteration_lines l WHERE l.occurrence_id=o.occurrence_id AND l.has_text=1 ORDER BY l.line_order LIMIT 1),0) AS context_unit_id,COALESCE((SELECT search_unit_id FROM search_units su WHERE su.occurrence_id=o.occurrence_id ORDER BY su.search_unit_id LIMIT 1),0) AS word_id ${base} ORDER BY o.p_id,o.p_occurrence_ordinal LIMIT ? OFFSET ?`,countSql:`SELECT COUNT(*) total ${base}`,params,dataParams:[...params,pageSize,offset],description:'CDLI occurrence/reference search; occurrence identity is preserved'}
  }
  const value=condition.value.normalize('NFC').toLocaleLowerCase()
  if(condition.operator==='contains'||condition.operator==='endsWith'){
    const fts=value.replaceAll('"','""'),params=[`"${fts}"`],base=`FROM line_fts f JOIN transliteration_lines l ON l.line_id=f.rowid JOIN atf_occurrences o ON o.occurrence_id=l.occurrence_id LEFT JOIN catalogue c ON c.catalogue_id=o.catalogue_id WHERE line_fts MATCH ?`
    return {relation:'line_fts',fieldMap:{general:'line_fts.search_form',surface:'line_fts.search_form',normalizedSurface:'line_fts.search_form',fullText:'line_fts.transliteration_raw'},dataSql:`SELECT l.line_id AS id,l.line_id AS context_unit_id,(SELECT search_unit_id FROM search_units su WHERE su.line_id=l.line_id ORDER BY su.unit_order LIMIT 1) AS word_id,o.occurrence_id AS document_occurrence_id,o.p_id,l.line_label_raw,l.transliteration_raw AS surface,l.search_form AS normalized,c.designation,c.period,c.provenience,c.genre,c.language ${base} ORDER BY o.p_id,o.p_occurrence_ordinal,l.line_order LIMIT ? OFFSET ?`,countSql:`SELECT COUNT(*) total ${base}`,params,dataParams:[...params,pageSize,offset],description:'CDLI full-text search through the FTS5 line index'}
  }
  const params:unknown[]=[],predicate=operatorSql('search_form',{...condition,value},params,false,condition.operator==='startsWith')
  return {relation:'search_units',fieldMap:{general:'search_form',surface:'search_form',normalizedSurface:'search_form'},dataSql:`WITH page AS MATERIALIZED (SELECT search_unit_id,line_id,occurrence_id,unit_order,surface_raw,search_form,unit_type,parser_status FROM search_units INDEXED BY idx_search_units_search_form WHERE ${predicate} ORDER BY search_unit_id LIMIT ? OFFSET ?) SELECT su.search_unit_id AS id,su.search_unit_id AS word_id,su.surface_raw AS surface,su.search_form AS normalized,su.unit_type,su.parser_status,l.line_id AS context_unit_id,l.line_label_raw,o.occurrence_id AS document_occurrence_id,o.p_id,c.designation,c.period,c.provenience,c.genre,c.language FROM page su JOIN transliteration_lines l ON l.line_id=su.line_id JOIN atf_occurrences o ON o.occurrence_id=su.occurrence_id LEFT JOIN catalogue c ON c.catalogue_id=o.catalogue_id ORDER BY su.search_unit_id`,countSql:`SELECT COUNT(*) total FROM search_units INDEXED BY idx_search_units_search_form WHERE ${predicate}`,params,dataParams:[...params,pageSize,offset],description:'CDLI derived search-unit lookup; results are source search units, not lexical analyses'}
}

function meaningPredicate(fields:string[],condition:SearchCondition,params:unknown[]){
  const value=condition.value.normalize('NFC').toLocaleLowerCase(),operator=condition.operator
  const pattern=operator==='equals'?value:operator==='startsWith'?`${value}%`:operator==='endsWith'?`%${value}`:`%${value}%`
  for(let index=0;index<fields.length;index++)params.push(pattern)
  return `(${fields.map(field=>`LOWER(COALESCE(${field},'')) ${operator==='equals'?'=':'LIKE'} ?`).join(' OR ')})`
}

// Sefaria analyses live beside (not inside) the original ETCBC words. Filter the
// two lexical sources first, then group their occurrences without scanning the
// source-token table or dropping its namespaced word identities.
function buildTargumMeaningSearch(condition:SearchCondition,page:number,pageSize:number,bookScope?:string):BuiltSearch{
  const params:unknown[]=[],legacyPredicate=meaningPredicate(['w.gloss'],condition,params)
  if(bookScope)params.push(bookScope)
  const gloss="COALESCE(NULLIF(a.meaning_en,''),json_extract(a.candidates_json,'$[0].meaning'))"
  const sourcePredicate=meaningPredicate([gloss],condition,params)
  if(bookScope)params.push(bookScope)
  const lemma="COALESCE(NULLIF(a.lemma,''),json_extract(a.candidates_json,'$[0].lemma'))"
  const matches=`SELECT CAST(w.id AS TEXT) word_id,w.lemma,NULLIF(w.lemma_utf8,'') display_lemma,w.gloss,w.surface,v.book,v.chapter,v.verse FROM words w LEFT JOIN verses v ON v.id=w.verse_id WHERE ${legacyPredicate}${bookScope?' AND v.book=?':''}
    UNION ALL SELECT 'sefaria-token:'||t.id,${lemma},${lemma},${gloss},t.surface,u.canonical_name,u.chapter,u.unit_number FROM sefaria_word_details a CROSS JOIN sefaria_search_tokens t ON t.id=a.token_id JOIN sefaria_reading_units u ON u.id=t.unit_id WHERE ${sourcePredicate}${bookScope?' AND u.canonical_name=?':''}`
  const cte=`WITH matches AS MATERIALIZED (${matches}),lexical AS (SELECT lemma,gloss,MAX(display_lemma) display_lemma,COUNT(*) occurrences,MIN(word_id) sample_word_id FROM matches GROUP BY lemma,gloss)`
  const dataSql=`${cte},paged AS (SELECT *,COUNT(*) OVER() lexical_total FROM lexical ORDER BY occurrences DESC,lemma,gloss LIMIT ? OFFSET ?) SELECT COALESCE(p.display_lemma,p.lemma) headword,p.gloss meaning,p.lemma,NULL root,p.occurrences,'ETCBC / Sefaria Targum gloss' lexical_source,json_array(json_object('reference',m.book||' '||m.chapter||':'||m.verse,'word',m.surface,'word_id',m.word_id)) occurrences_detail,p.sample_word_id word_id,p.lexical_total,p.lemma source_lemma,p.display_lemma,'lexical_entry' result_unit FROM paged p JOIN matches m ON m.word_id=p.sample_word_id ORDER BY p.occurrences DESC,p.lemma,p.gloss`
  return {relation:'ETCBC / Sefaria Targum gloss',fieldMap:{meaning:'words.gloss / sefaria_word_details'},dataSql,countSql:`${cte} SELECT COUNT(*) total FROM lexical`,params,dataParams:[...params,pageSize,Math.max(0,page-1)*pageSize],description:'Meaning reverse search · ETCBC and Sefaria lexical analyses · occurrences count corpus word tokens'}
}

function buildMeaningSearch(corpusId:CorpusId,condition:SearchCondition,page:number,pageSize:number,options?:SearchBuildOptions):BuiltSearch{
  const params:unknown[]=[],offset=Math.max(0,page-1)*pageSize
  if(corpusId==='bhs'){
    const predicate=meaningPredicate(['gloss'],condition,params),lexical=`SELECT lexeme,gloss,COUNT(*) AS occurrences FROM words WHERE ${predicate} GROUP BY lexeme,gloss`,countSql=`SELECT COUNT(*) AS total FROM (${lexical})`,dataSql=`WITH lexical AS (${lexical}), paged AS (SELECT *,COUNT(*) OVER() AS lexical_total FROM lexical ORDER BY occurrences DESC,lexeme LIMIT ? OFFSET ?) SELECT lexeme AS headword,gloss AS meaning,lexeme AS lemma,NULL AS root,occurrences,'BHSA words.gloss' AS lexical_source,(SELECT json_group_array(json_object('reference',reference,'word',surface)) FROM (SELECT w.book||' '||w.chapter||':'||w.verse AS reference,w.surface FROM words w WHERE w.lexeme=p.lexeme AND w.gloss=p.gloss ORDER BY w.id LIMIT 20)) AS occurrences_detail,lexical_total,'lexical_entry' AS result_unit FROM paged p ORDER BY occurrences DESC,lemma`
    return {relation:'BHSA lexical gloss entries',fieldMap:{meaning:'words.gloss'},dataSql,countSql,params,dataParams:[...params,pageSize,offset],description:'Meaning reverse search · lexical entries grouped by BHSA lexeme and corpus-provided gloss'}
  }
  if(corpusId==='lxx'){
    // Gloss predicates cannot use the lemma index; a table scan avoids one row lookup per index entry.
    const predicate=meaningPredicate(['gloss','bol_gloss'],condition,params),lexical=`SELECT lemma,COALESCE(gloss,bol_gloss) AS meaning,COUNT(*) AS occurrences,group_concat(DISTINCT source) AS sources FROM words NOT INDEXED WHERE ${predicate} GROUP BY lemma,COALESCE(gloss,bol_gloss)`,countSql=`SELECT COUNT(*) AS total FROM (${lexical})`,dataSql=`WITH lexical AS (${lexical}), paged AS (SELECT *,COUNT(*) OVER() AS lexical_total FROM lexical ORDER BY occurrences DESC,lemma LIMIT ? OFFSET ?) SELECT lemma AS headword,meaning,lemma,NULL AS root,occurrences,COALESCE(sources,'LXX gloss annotation') AS lexical_source,(SELECT json_group_array(json_object('reference',reference,'word',surface)) FROM (SELECT w.book||' '||w.chapter||':'||w.verse AS reference,w.surface FROM words w WHERE w.lemma=p.lemma AND COALESCE(w.gloss,w.bol_gloss)=p.meaning ORDER BY w.id LIMIT 20)) AS occurrences_detail,lexical_total,'lexical_entry' AS result_unit FROM paged p ORDER BY occurrences DESC,lemma`
    return {relation:'LXX lexical gloss entries',fieldMap:{meaning:'words.gloss / bol_gloss'},dataSql,countSql,params,dataParams:[...params,pageSize,offset],description:'Meaning reverse search · lexical entries grouped by LXX lemma and source gloss'}
  }
  if(corpusId==='nt'){
    const predicate=meaningPredicate(['english','gloss'],condition,params),lexical=`SELECT lemma,COALESCE(NULLIF(english,''),gloss) AS meaning,COUNT(*) AS occurrences FROM words WHERE ${predicate} GROUP BY lemma,COALESCE(NULLIF(english,''),gloss)`,countSql=`SELECT COUNT(*) AS total FROM (${lexical})`,dataSql=`WITH lexical AS (${lexical}), paged AS (SELECT *,COUNT(*) OVER() AS lexical_total FROM lexical ORDER BY occurrences DESC,lemma LIMIT ? OFFSET ?) SELECT lemma AS headword,meaning,lemma,NULL AS root,occurrences,'MACULA English / contextual gloss' AS lexical_source,(SELECT json_group_array(json_object('reference',reference,'word',surface)) FROM (SELECT w.book||' '||w.chapter||':'||w.verse AS reference,w.surface FROM words w WHERE w.lemma=p.lemma AND COALESCE(NULLIF(w.english,''),w.gloss)=p.meaning ORDER BY w.id LIMIT 20)) AS occurrences_detail,lexical_total,'lexical_entry' AS result_unit FROM paged p ORDER BY occurrences DESC,lemma`
    return {relation:'MACULA Greek lexical gloss entries',fieldMap:{meaning:'words.english / gloss'},dataSql,countSql,params,dataParams:[...params,pageSize,offset],description:'Meaning reverse search · lexical entries grouped by MACULA lemma and source-provided English/gloss annotation'}
  }
  if(corpusId==='targum'||corpusId==='sp'||corpusId==='syriac'){
    const predicate=operatorSql('gloss',condition,params,false,condition.operator==='startsWith'),hasUnicodeHeadword=corpusId==='targum'||corpusId==='sp',displayColumn=hasUnicodeHeadword?`,MAX(NULLIF(lemma_utf8,'')) AS display_lemma`:'',lexical=`SELECT lemma,gloss,COUNT(*) AS occurrences,MIN(id) AS sample_word_id${displayColumn} FROM words WHERE ${predicate} GROUP BY lemma,gloss`,countSql=`SELECT COUNT(*) AS total FROM (${lexical})`,label=corpusId==='targum'?'ETCBC Targum':corpusId==='sp'?'Samaritan Pentateuch':'ETCBC Syriac'
    const headword=hasUnicodeHeadword?`COALESCE(p.display_lemma,p.lemma)`:`p.lemma`,displayMetadata=hasUnicodeHeadword?`,p.lemma AS source_lemma,p.display_lemma`:``,dataSql=`WITH lexical AS (${lexical}),paged AS (SELECT *,COUNT(*) OVER() lexical_total FROM lexical ORDER BY occurrences DESC,lemma LIMIT ? OFFSET ?) SELECT ${headword} AS headword,p.gloss AS meaning,p.lemma,NULL AS root,p.occurrences,? AS lexical_source,json_array(json_object('reference',v.book||' '||v.chapter||':'||v.verse,'word',w.surface)) AS occurrences_detail,p.sample_word_id AS word_id,p.lexical_total${displayMetadata},'lexical_entry' AS result_unit FROM paged p JOIN words w ON w.id=p.sample_word_id LEFT JOIN verses v ON v.id=w.verse_id ORDER BY p.occurrences DESC,p.lemma`
    return {relation:`${label} source gloss`,fieldMap:{meaning:'words.gloss'},dataSql,countSql,params,dataParams:[...params,pageSize,offset,`${label} source gloss`],description:`Meaning reverse search · ${label} source-provided lexical gloss · occurrences count corpus word tokens`}
  }
  if(corpusId==='ugaritic'){
    const predicate=meaningPredicate(['lx.gloss'],condition,params),hits=`SELECT lx.* FROM lexicon lx WHERE ${predicate}`,countSql=`WITH lexical_hits AS (${hits}) SELECT COUNT(*) AS total FROM lexical_hits`,dataSql=`WITH lexical_hits AS (${hits}), paged AS (SELECT * FROM lexical_hits ORDER BY COALESCE(project_lemma,dulat_lemma,root),id LIMIT ? OFFSET ?), occurrence_rows AS (SELECT p.id AS lexicon_id,w.id AS word_id,t.ktu,tc.column_label,l.line_number,w.word_position,w.surface FROM paged p JOIN words w ON p.project_lemma IS NOT NULL AND w.surface=p.project_lemma JOIN lines l ON l.id=w.line_id JOIN tablets t ON t.id=l.tablet_id LEFT JOIN tablet_columns tc ON tc.id=l.tablet_column_id UNION SELECT p.id,ma.word_id,t.ktu,tc.column_label,l.line_number,w.word_position,w.surface FROM paged p JOIN morpheme_lexicon_links ml ON ml.lexicon_id=p.id JOIN morphemes m ON m.id=ml.morpheme_id JOIN morphology_analyses ma ON ma.id=m.analysis_id JOIN words w ON w.id=ma.word_id JOIN lines l ON l.id=w.line_id JOIN tablets t ON t.id=l.tablet_id LEFT JOIN tablet_columns tc ON tc.id=l.tablet_column_id), ranked AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY lexicon_id ORDER BY word_id) AS sample_rank FROM occurrence_rows), counts AS (SELECT lexicon_id,COUNT(DISTINCT word_id) AS occurrences FROM ranked GROUP BY lexicon_id), samples AS (SELECT lexicon_id,json_group_array(json_object('reference',CASE WHEN ktu LIKE 'KTU %' THEN ktu ELSE 'KTU '||ktu END||' '||COALESCE(column_label||':','')||line_number,'word',surface,'word_position',word_position)) AS occurrences_detail FROM ranked WHERE sample_rank<=20 GROUP BY lexicon_id) SELECT COALESCE(p.project_lemma,p.dulat_lemma,p.root) AS headword,p.gloss AS meaning,COALESCE(p.project_lemma,p.dulat_lemma,p.root) AS lemma,p.root,COALESCE(c.occurrences,0) AS occurrences,p.source AS lexical_source,s.occurrences_detail,p.id AS lexicon_id,p.homonym,p.dulat_page,p.part_of_speech,'lexical_entry' AS result_unit FROM paged p LEFT JOIN counts c ON c.lexicon_id=p.id LEFT JOIN samples s ON s.lexicon_id=p.id ORDER BY occurrences DESC,headword`
    return {relation:'Ugaritic lexicon',fieldMap:{meaning:'lexicon.gloss'},dataSql,countSql,params,dataParams:[...params,pageSize,offset],description:'Meaning reverse search · lexicon_and_grammar project lexicon first; occurrences linked only after lexical matches'}
  }
  if(corpusId==='hittite'){
    const source=options?.hittiteMorphologySource??options?.hittite?.morphologySource??'selected',language=options?.hittiteLanguage??options?.hittite?.language??'Hit',glossCondition={...condition,value:condition.value.normalize('NFC').toLocaleLowerCase('de-DE')},predicate=operatorSql('a.lexical_gloss_de_search',glossCondition,params,false,condition.operator==='startsWith'),filters=[predicate,hittiteAnalysisScope(source,'a')]
    if(language!=='all'){filters.push('w.effective_language=?');params.push(language)}
    const where=filters.join(' AND '),lexical=`SELECT a.lemma,a.lexical_gloss_de AS meaning,COUNT(DISTINCT a.word_id) AS occurrences,MIN(a.word_id) AS sample_word_id,group_concat(DISTINCT s.source_name) AS sources FROM morphology_analyses a JOIN words w ON w.id=a.word_id JOIN annotation_sources s ON s.id=a.annotation_source_id WHERE ${where} GROUP BY a.lemma,a.lexical_gloss_de`,countSql=`SELECT COUNT(*) AS total FROM (${lexical})`,dataSql=`WITH lexical AS (${lexical}),paged AS (SELECT * FROM lexical ORDER BY occurrences DESC,lemma LIMIT ? OFFSET ?) SELECT p.lemma AS headword,p.meaning,p.lemma,NULL AS root,p.occurrences,p.sources||' · German gloss' AS lexical_source,json_array(json_object('reference',COALESCE('CTH '||o.cth_number||' · ','')||d.canonical_document_id||' '||COALESCE(l.line_label,''),'word',w.transliteration)) AS occurrences_detail,p.sample_word_id AS word_id,'lexical_entry' AS result_unit FROM paged p JOIN words w ON w.id=p.sample_word_id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN documents d ON d.id=o.document_id LEFT JOIN lines l ON l.id=w.line_id ORDER BY p.occurrences DESC,p.lemma`
    return {relation:source==='selected'?'Hittite primary TLH analyses':'Hittite candidate analyses',fieldMap:{meaning:'morphology_analyses.lexical_gloss_de_search (display: lexical_gloss_de)'},dataSql,countSql,params,dataParams:[...params,pageSize,offset],description:`Meaning reverse search · case-insensitive indexed German TLH glosses · ${source==='selected'?'selected analysis, then sole-candidate fallback':'all candidates'} · occurrences count distinct corpus words`}
  }
  if(corpusId==='dss'){
    // lexicon_links has an analysis index, but no lexicon-entry index. Build
    // the scoped entry ID set once; a correlated EXISTS rescans that table
    // for every matching definition and makes broad gloss searches very slow.
    const predicate=meaningPredicate(['le.thb_definition','le.strongs_definition','le.bdb_definition'],condition,params),scope=options?.dss?.corpusScope??'dss',scopeNames=scope==='dss'?['DSS TF']:scope==='extrabiblical'?['ExtraBiblical TF']:['DSS TF','ExtraBiblical TF'],documentId=options?.bookScope?Number(options.bookScope):null,classFilter=options?.dssDocumentClass?` AND d.canonical_designation ${options.dssDocumentClass==='sectarian'?'IN':'NOT IN'} ${DSS_SECTARIAN_SQL}`:'',documentFilter=(documentId!==null?' AND o.id=?':'')+classFilter,documentHits=` AND le.id IN (SELECT DISTINCT ll.lexicon_entry_id FROM lexicon_links ll JOIN morphology_analyses ma ON ma.id=ll.morphology_analysis_id JOIN words w ON w.id=ma.word_id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN corpora c ON c.id=o.corpus_id JOIN documents d ON d.id=o.document_id WHERE c.corpus_name IN (${placeholders(scopeNames)}) ${documentId!==null?' AND o.id=?':''}${classFilter})`,hits=`SELECT le.* FROM lexicon_entries le WHERE ${predicate}${documentHits}`,countSql=`WITH lexical_hits AS (${hits}) SELECT COUNT(*) AS total FROM lexical_hits`,scopeJson=JSON.stringify(scopeNames),dataSql=`WITH lexical_hits AS (${hits}), paged AS (SELECT * FROM lexical_hits ORDER BY normalized_lemma,id LIMIT ? OFFSET ?), occurrence_rows AS (SELECT DISTINCT p.id AS lexicon_id,w.id AS word_id,d.canonical_designation AS document,pu.label AS physical_unit,l.line_label,w.word_position,w.surface FROM paged p JOIN lexicon_links ll ON ll.lexicon_entry_id=p.id JOIN morphology_analyses ma ON ma.id=ll.morphology_analysis_id JOIN words w ON w.id=ma.word_id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN corpora c ON c.id=o.corpus_id JOIN documents d ON d.id=o.document_id LEFT JOIN lines l ON l.id=w.line_id LEFT JOIN physical_units pu ON pu.id=l.physical_unit_id WHERE c.corpus_name IN (SELECT value FROM json_each(?))${documentFilter}), ranked AS (SELECT *,ROW_NUMBER() OVER(PARTITION BY lexicon_id ORDER BY word_id) AS sample_rank FROM occurrence_rows), counts AS (SELECT lexicon_id,COUNT(DISTINCT word_id) AS occurrences FROM ranked GROUP BY lexicon_id), samples AS (SELECT lexicon_id,json_group_array(json_object('reference',document||' '||COALESCE(physical_unit||':','')||COALESCE(line_label,'')||'.'||word_position,'word',surface)) AS occurrences_detail FROM ranked WHERE sample_rank<=20 GROUP BY lexicon_id) SELECT p.qdr_lemma AS headword,COALESCE(NULLIF(p.thb_definition,''),NULLIF(p.strongs_definition,''),NULLIF(p.bdb_definition,'')) AS meaning,p.normalized_lemma AS lemma,NULL AS root,COALESCE(c.occurrences,0) AS occurrences,'QDR lexicon (THB / Strong''s / BDB)' AS lexical_source,s.occurrences_detail,p.id AS lexicon_id,p.strongs,p.thb_definition,p.strongs_definition,p.bdb_definition,'lexical_entry' AS result_unit FROM paged p LEFT JOIN counts c ON c.lexicon_id=p.id LEFT JOIN samples s ON s.lexicon_id=p.id ORDER BY occurrences DESC,lemma`
    const scopedParams=[...params,...scopeNames,...(documentId===null?[]:[documentId])]
    return {relation:'DSS QDR lexicon entries',fieldMap:{meaning:'lexicon_entries definitions'},dataSql,countSql,params:scopedParams,dataParams:[...scopedParams,pageSize,offset,scopeJson,...(documentId===null?[]:[documentId])],description:`Meaning reverse search · QDR lexical entries; occurrence counts restricted to ${scopeNames.join(', ')}${documentId===null?'':` · document ${documentId}`}`}
  }
  if(corpusId==='egyptian'){
    const predicate=meaningPredicate(['le.gloss_en'],condition,params),hits=`SELECT le.* FROM lexicon_entries le WHERE ${predicate}`,countSql=`WITH lexical_hits AS (${hits}) SELECT COUNT(*) AS total FROM lexical_hits`,dataSql=`WITH lexical_hits AS (${hits}), paged AS (SELECT * FROM lexical_hits ORDER BY lemma_form,id LIMIT ? OFFSET ?) SELECT p.lemma_form AS headword,p.gloss_en AS meaning,p.lemma_form AS lemma,NULL AS root,(SELECT COUNT(DISTINCT ma.word_occurrence_id) FROM morphology_analyses ma INDEXED BY idx_morph_lemmaid WHERE ma.lemma_id=p.source_lemma_id AND ma.lemma_namespace=p.namespace) AS occurrences,(SELECT MIN(ma.word_occurrence_id) FROM morphology_analyses ma INDEXED BY idx_morph_lemmaid WHERE ma.lemma_id=p.source_lemma_id AND ma.lemma_namespace=p.namespace) AS word_occurrence_id,p.namespace AS lexical_source,(SELECT json_group_array(json_object('reference',reference,'word',word,'word_position',word_position)) FROM (SELECT d.canonical_document_id||' · '||so.tla_sentence_id AS reference,wo.transcription AS word,wo.word_position FROM morphology_analyses ma INDEXED BY idx_morph_lemmaid JOIN word_occurrences wo ON wo.id=ma.word_occurrence_id JOIN sentence_occurrences so ON so.id=wo.sentence_occurrence_id JOIN sentences se ON se.id=so.sentence_id JOIN documents d ON d.id=se.document_id WHERE ma.lemma_id=p.source_lemma_id AND ma.lemma_namespace=p.namespace ORDER BY wo.id LIMIT 20)) AS occurrences_detail,p.id AS lexicon_id,p.source_lemma_id,p.normalized_lemma_id,p.pos_raw,p.grammatical_class,p.gloss_de,'lexical_entry' AS result_unit FROM paged p ORDER BY occurrences DESC,lemma`
    return {relation:'Egyptian lexicon entries',fieldMap:{meaning:'lexicon_entries.gloss_en'},dataSql,countSql,params,dataParams:[...params,pageSize,offset],description:'Meaning reverse search · English lexicon entries only; German gloss and sentence translation are not treated as English meanings'}
  }
  if(corpusId==='oracc'){
    const candidates=options?.meaningCandidates??[],candidateJson=JSON.stringify(candidates),projectIds=options?.oracc?.subprojectIds.length?options.oracc.subprojectIds:options?.oracc?.projectIds??[],filters=['a.gw IN (SELECT value FROM json_each(?))'],filterParams:unknown[]=[candidateJson]
    if(projectIds.length){filters.push(`p.id IN (${placeholders(projectIds)})`);filterParams.push(...projectIds)}
    if(options?.oracc?.languageCodes.length){filters.push(`COALESCE(a.language_code,w.language_code) IN (${placeholders(options.oracc.languageCodes)})`);filterParams.push(...options.oracc.languageCodes)}
    if(options?.oracc?.periods.length){filters.push(`t.period IN (${placeholders(options.oracc.periods)})`);filterParams.push(...options.oracc.periods)}
    if(options?.oracc?.excludeTextIds?.length){filters.push('t.id NOT IN (SELECT value FROM json_each(?))');filterParams.push(JSON.stringify(options.oracc.excludeTextIds))}
    const scoped=projectIds.length||Boolean(options?.oracc?.languageCodes.length)||Boolean(options?.oracc?.periods.length)||Boolean(options?.oracc?.excludeTextIds?.length),from=scoped?'word_analyses a INDEXED BY idx_analyses_gw JOIN words w ON w.id=a.word_id JOIN texts t ON t.id=w.text_id JOIN projects p ON p.id=t.project_id':'word_analyses a INDEXED BY idx_analyses_gw',where=filters.join(' AND '),lexical=`SELECT a.cf,a.gw,group_concat(DISTINCT a.sense) AS senses,COUNT(*) AS occurrences,MIN(a.word_id) AS sample_word_id FROM ${from} WHERE ${where} GROUP BY a.cf,a.gw`,countSql=`SELECT COUNT(*) AS total FROM (${lexical})`,dataSql=`WITH lexical AS (${lexical}), paged AS (SELECT *,COUNT(*) OVER() AS lexical_total FROM lexical ORDER BY occurrences DESC,cf LIMIT ? OFFSET ?) SELECT p.cf AS headword,p.gw AS meaning,p.cf AS lemma,NULL AS root,p.occurrences,'ORACC gw / sense' AS lexical_source,json_array(json_object('reference',t.oracc_id||' '||COALESCE(l.label,''),'word',w.form)) AS occurrences_detail,p.senses,p.lexical_total,'lexical_entry' AS result_unit FROM paged p LEFT JOIN words w ON w.id=p.sample_word_id LEFT JOIN texts t ON t.id=w.text_id LEFT JOIN lines l ON l.id=w.line_id ORDER BY p.occurrences DESC,p.cf`
    return {relation:'ORACC indexed guideword entries',fieldMap:{meaning:'word_analyses.gw; sense retained'},dataSql,countSql,params:filterParams,dataParams:[...filterParams,pageSize,offset],description:'Meaning reverse search · cached distinct ORACC guidewords matched first through idx_analyses_gw; sense values retained with each lexical entry'}
  }
  throw Object.assign(new Error('Gloss search unavailable for this corpus.'),{code:'unsupported_field'})
}

// SP/Targum lemmas are ETCBC-style; lemma_utf8 holds the Hebrew letters with the ETCBC part-of-speech mark (מלכ/ noun, הלכ[ verb). SP writes
// no final letters (מלכ/), Targum does (פתגם). A Hebrew lemma query is matched there ignoring pointing, final forms and the mark.
const MEDIAL:Record<string,string>={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'},FINAL:Record<string,string>={'כ':'ך','מ':'ם','נ':'ן','פ':'ף','צ':'ץ'}
function hebrewLemmaVariants(value:string,includeShinDot=false,spCompatibility=false){
  const medial=[...value.normalize('NFD').replace(/[\u0591-\u05C7]/gu,'').trim().replace(/[\[/]+$/u,'')].map(char=>MEDIAL[char]??char).join('')
  const final=medial.slice(0,-1)+(FINAL[medial.slice(-1)]??medial.slice(-1))
  // ETCBC-derived Targum headwords consistently retain the shin dot, while
  // dictionary headwords do not. Expand query keys, preserving the lemma index.
  return [...new Set([medial,final].flatMap(form=>spCompatibility?[form,form.replaceAll('ש','שׁ'),form.replaceAll('ש','שׂ'),form.replaceAll('ש','שׁ'),form.replaceAll('ש','שׂ')]:includeShinDot?[form,form.replaceAll('ש','שׁ')]:[form]))].filter(Boolean)
}
function hebrewLemmaSql(condition:SearchCondition,params:unknown[],field='lemma_utf8',includeShinDot=false,spCompatibility=false){
  const forms=hebrewLemmaVariants(condition.value,includeShinDot,spCompatibility)
  if(condition.operator==='equals'){params.push(JSON.stringify(forms.flatMap(form=>[form,form+'/',form+'['])));return `${field} IN (SELECT value FROM json_each(?))`}
  return `(${forms.map(form=>{
    // A prefix with no ASCII letters or LIKE wildcards matches exactly the index range, so the lemma index can serve it.
    if(condition.operator==='startsWith'&&!/[A-Za-z%_]/.test(form)){params.push(form,nextPrefix(form));return `(${field} >= ? AND ${field} < ?)`}
    params.push(condition.operator==='contains'?`%${form}%`:condition.operator==='startsWith'?`${form}%`:`%${form}`);if(condition.operator==='endsWith'){params.push(`%${form}/`,`%${form}[`);return `${field} LIKE ? OR ${field} LIKE ? OR ${field} LIKE ?`}return `${field} LIKE ?`}).join(' OR ')})`
}
function buildNewCorpusSearch(corpusId:'mishnah'|'targum'|'sp'|'syriac',conditions:SearchCondition[],page:number,pageSize:number,mode:'general'|'strict',bookScope?:string,relation='word_context',hasSefariaDetails=false):BuiltSearch{
  const params:unknown[]=[],offset=Math.max(0,page-1)*pageSize,isMishnah=corpusId==='mishnah'
  const aliases:Partial<Record<SearchType,string>>=isMishnah?{surface:'normalized',normalizedSurface:'normalized',reference:'reference',fullText:'surface'}:{surface:'search_form',normalizedSurface:'search_form',lemma:'lemma',root:corpusId==='targum'?'root':undefined,morphology:'morphology_json',reference:'reference',fullText:'surface'}
  // `column` maps a logical field to SQL; a field it leaves out cannot match (always-NULL columns).
  const hit=(condition:SearchCondition,into:unknown[]=params,column:(field:string)=>string|undefined=qi)=>{
    // Reader roots use Hebrew letters; original ETCBC roots use consonantal codes.
    // Match either storage spelling without rewriting the corpus or scanning a SQL transform.
    if(corpusId==='targum'&&condition.field==='root'&&condition.operator==='equals'){
      const target=column('root');if(!target)return '0'
      const code:Record<string,string>={'א':'>','ע':'<','ב':'B','ש':'C','ד':'D','ג':'G','ה':'H','י':'J','כ':'K','ל':'L','מ':'M','נ':'N','פ':'P','ק':'Q','ר':'R','ס':'S','ת':'T','ט':'V','ו':'W','ח':'X','צ':'Y','ז':'Z'}
      const forms=hebrewLemmaVariants(condition.value),variants=[...new Set([condition.value,...forms,...forms.map(form=>[...form].map(c=>code[MEDIAL[c]??c]??c).join(''))])]
      into.push(JSON.stringify(variants));return `${target} IN (SELECT value FROM json_each(?))`
    }
    if(corpusId==='targum'&&condition.field==='morphology'){
      const matches=targumMorphologyMatches(condition.value,condition.operator),json=column('morphology_json')
      if(matches.length&&json){
        const terms=matches.map(({field,code})=>{
          const physical=({sp:'part_of_speech',vs:'verbal_stem',nu:'grammatical_number',st:'state',gn:'gender'} as Record<string,string>)[field]
          const direct=physical?column(physical):undefined,extracted=`json_extract(${json},'$.${field}')`
          into.push(code)
          // ETCBC already has scalar grammar columns; keep those predicates cheap.
          return `${field==='sp'&&direct?`COALESCE(${extracted},${direct})`:direct??extracted} = ?`
        })
        return `(${terms.join(' OR ')})`
      }
    }
    const syriac=corpusId==='syriac'?hebrewToSyriacSearch(condition.value,condition.field):undefined
    if(syriac)condition={...condition,value:condition.field==='lemma'?syriac.query:syriac.native}
    const fields=condition.field==='general'?(isMishnah?['normalized']:['search_form','lemma']):[aliases[condition.field]].filter((field):field is string=>Boolean(field))
    if(!fields.length)throw Object.assign(new Error(`${corpusById(corpusId)?.label} does not support ${condition.field} search.`),{code:'unsupported_field'})
    const hebrew=(corpusId==='sp'||corpusId==='targum')&&/[\u05D0-\u05EA]/u.test(condition.value),startsWith=condition.operator==='startsWith'
    const terms=fields.flatMap(field=>{
      const sql=column(field);if(!sql)return []
      if(corpusId==='sp'&&field==='lemma'&&!hebrew&&condition.operator==='equals'&&!/[\[/]$/u.test(condition.value)){
        into.push(JSON.stringify([condition.value,condition.value+'/',condition.value+'[']))
        return [`${sql} IN (SELECT value FROM json_each(?))`]
      }
      if(hebrew)return [field==='lemma'?hebrewLemmaSql(condition,into,column('lemma_utf8')??'lemma_utf8',corpusId==='targum',corpusId==='sp'):operatorSql(sql,{...condition,value:hebrewSearchKey(condition.value)},into,false,startsWith)]
      return [operatorSql(sql,['normalized','search_form'].includes(field)?{...condition,value:corpusId==='syriac'&&syriac?syriac.native:hebrewSearchKey(condition.value)}:condition,into,false,startsWith)]
    })
    return terms.length?`(${terms.join(' OR ')})`:'0'
  }
  const active=mode==='general'?[{...conditions[0],field:'general' as const}]:conditions
  const columns=isMishnah?'id AS word_id,reference,surface,normalized,tractate_en,tractate_he,chapter_number,segment_label,segment_text':`id AS word_id,document,book,chapter,verse,word_position,surface,search_form AS normalized,lemma,lemma_utf8,gloss AS meaning,part_of_speech,morphology_json AS morphology,root,verbal_stem,verbal_form,person,gender,grammatical_number,state,language`
  const description=`${corpusById(corpusId)?.label} indexed corpus-word search · count unit: word tokens`
  if(corpusId==='targum'&&relation==='targum_search_context'){
    // The ETCBC words and the Sefaria Targum tokens are filtered separately so each half
    // can use its own indexes (the combined view is otherwise scanned row by row).
    // CROSS JOIN keeps the filtered table as the outer loop rather than walking documents.
    const wordColumn=(field:string)=>field==='reference'?`v.book||' '||v.chapter||':'||v.verse`:`w.${qi(field)}`
    const useDetails=hasSefariaDetails&&active.some(condition=>['lemma','root','morphology'].includes(condition.field))
    const lexical=(column:string,key:string)=>useDetails?`COALESCE(a.${column},json_extract(a.candidates_json,'$[0].${key}'))`:'NULL'
    const tokenLemma=lexical('lemma','lemma'),tokenGloss=lexical('meaning_en','meaning'),tokenPos=lexical('part_of_speech','partOfSpeech'),tokenMorph=lexical('morphology_json','morphology'),tokenRoot=lexical('root','root')
    const tokenColumn=(field:string)=>({search_form:'t.normalized',surface:'t.surface',reference:`u.canonical_name||' '||u.chapter||':'||u.unit_number`,...(useDetails?{lemma:tokenLemma,lemma_utf8:tokenLemma,root:tokenRoot,morphology_json:tokenMorph,part_of_speech:tokenPos}:{})} as Record<string,string>)[field]
    const wordWhere=[...active.map(condition=>hit(condition,params,wordColumn)),...(bookScope?['v.book = ?']:[])].join(' AND ')
    if(bookScope)params.push(bookScope)
    // The source token index trims editorial punctuation at word boundaries.
    // A Reader form can include a final colon or surrounding brackets: normalize
    // only the Sefaria form predicate in exactly the same way as that index.
    const tokenWhere=[...active.map(condition=>hit(['general','surface','normalizedSurface'].includes(condition.field)&&/[\u05D0-\u05EA]/u.test(condition.value)?{...condition,value:hebrewSearchKey(condition.value).replace(/^[^א-ת]+|[^א-ת]+$/gu,'')}:condition,params,tokenColumn)),...(bookScope?['u.canonical_name = ?']:[])].join(' AND ')
    if(bookScope)params.push(bookScope)
    // A grammatical feature requires an analysis. Filter it before looking up
    // token and verse metadata, while keeping indexed surface searches token-first.
    const grammarOnly = useDetails && !bookScope && active.length === 1 &&
      active[0].field === 'morphology' && targumMorphologyMatches(active[0].value, active[0].operator).length > 0
    const tokenSource = grammarOnly
      ? 'sefaria_word_details a CROSS JOIN sefaria_search_tokens t ON t.id=a.token_id CROSS JOIN sefaria_reading_units u ON u.id=t.unit_id'
      : `sefaria_search_tokens t CROSS JOIN sefaria_reading_units u ON u.id=t.unit_id ${useDetails?'LEFT JOIN sefaria_word_details a ON a.token_id=t.id':''}`
    const from=`(SELECT w.id,d.name AS document,v.book,v.chapter,v.verse,w.word_position,w.surface,w.search_form,w.lemma,w.lemma_utf8,w.gloss,w.part_of_speech,w.morphology_json,w.root,w.verbal_stem,w.verbal_form,w.person,w.gender,w.grammatical_number,w.state,w.language FROM words w CROSS JOIN documents d ON d.id=w.document_id LEFT JOIN verses v ON v.id=w.verse_id WHERE ${wordWhere} UNION ALL SELECT 'sefaria-token:'||t.id,u.title||' · '||u.version_title,u.canonical_name,u.chapter,u.unit_number,t.position,t.surface,t.normalized,${tokenLemma},${tokenLemma},${tokenGloss},${tokenPos},${tokenMorph},${tokenRoot},NULL,NULL,NULL,NULL,NULL,NULL,'arc' FROM ${tokenSource} WHERE ${tokenWhere})`
    return {relation,fieldMap:aliases,dataSql:`SELECT ${columns} FROM ${from} ORDER BY word_id LIMIT ? OFFSET ?`,countSql:`SELECT COUNT(*) total FROM ${from}`,params,dataParams:[...params,pageSize,offset],description}
  }
  const where=[...active.map(condition=>hit(condition)),...(bookScope&&!isMishnah?['book = ?']:[])].join(' AND ')
  if(bookScope&&!isMishnah)params.push(bookScope)
  // Preserve lexical-first prefix lookup after rebuilding legacy words without source-node values.
  // SQLite otherwise sometimes prefers walking documents and their reference index.
  const legacyIndexed=['sp','syriac'].includes(corpusId)&&relation==='word_context'&&active.length===1&&['surface','normalizedSurface'].includes(active[0].field)&&['equals','startsWith'].includes(active[0].operator)
  const from=legacyIndexed?'(SELECT w.*,d.name AS document,v.book,v.chapter,v.verse FROM words w INDEXED BY idx_words_search JOIN documents d ON d.id=w.document_id LEFT JOIN verses v ON v.id=w.verse_id)':relation
  return {relation,fieldMap:aliases,dataSql:`SELECT ${columns} FROM ${from} WHERE ${where} ORDER BY word_id LIMIT ? OFFSET ?`,countSql:`SELECT COUNT(*) total FROM ${from} WHERE ${where}`,params,dataParams:[...params,pageSize,offset],description}
}

const oraccGuidewordCache=new Map<string,Promise<string[]>>()
const classicalFormCache=new Map<string,Promise<string[]>>()
export function clearSearchCaches(){oraccGuidewordCache.clear();classicalFormCache.clear()}
/** The 864k distinct Classical Greek search forms (accentless, σ for ς), read once per database file in index order (keyset pages). */
async function classicalGreekForms(dbPath:string){
  const info=await stat(dbPath),key=JSON.stringify([dbPath,info.ino,info.size,info.mtimeMs])
  let pending=classicalFormCache.get(key);if(pending)return pending
  pending=(async()=>{const all:string[]=[];let last='';const compact=(await runReadonlyQuery(dbPath,{corpusId:'classical_greek',sql:"SELECT 1 FROM sqlite_master WHERE name='search_forms' LIMIT 1",params:[],maxRows:1})).rows.length>0,sql=compact?'SELECT search_form FROM search_forms WHERE search_form > ? ORDER BY search_form LIMIT 5000':'SELECT DISTINCT search_form FROM tokens INDEXED BY idx_tokens_search_form WHERE search_form > ? ORDER BY search_form LIMIT 5000';for(;;){const page=await runReadonlyQuery(dbPath,{corpusId:'classical_greek',sql,params:[last],maxRows:5000,timeoutMs:60_000});for(const row of page.rows)all.push(String(row.search_form));if(page.rows.length<5000)break;last=all[all.length-1]}return all})()
  classicalFormCache.clear();classicalFormCache.set(key,pending)
  try{return await pending}catch(error){if(classicalFormCache.get(key)===pending)classicalFormCache.delete(key);throw error}
}
async function oraccGuidewords(dbPath:string){
  const info=await stat(dbPath),key=JSON.stringify([dbPath,info.ino,info.size,info.mtimeMs])
  let pending=oraccGuidewordCache.get(key);if(pending)return pending
  // Seek past the last guideword instead of scanning earlier pages again.
  pending=(async()=>{
    const all:string[]=[]
    for(;;){
      const last:string|undefined=all.at(-1)
      const page=await runReadonlyQuery(dbPath,{corpusId:'oracc',
        sql:`SELECT DISTINCT gw FROM word_analyses INDEXED BY idx_analyses_gw WHERE ${last===undefined?'gw IS NOT NULL':'gw > ?'} ORDER BY gw LIMIT 5000`,
        params:last===undefined?[]:[last],maxRows:5000,timeoutMs:30_000})
      all.push(...page.rows.map(row=>String(row.gw)))
      if(page.rows.length<5000)return all
    }
  })()
  oraccGuidewordCache.clear();oraccGuidewordCache.set(key,pending)
  try{return await pending}catch(error){if(oraccGuidewordCache.get(key)===pending)oraccGuidewordCache.delete(key);throw error}
}

function matchesMeaning(value:string,condition:SearchCondition){const source=value.toLocaleLowerCase(),needle=condition.value.normalize('NFC').toLocaleLowerCase();if(condition.operator==='equals')return source===needle;if(condition.operator==='startsWith')return source.startsWith(needle);if(condition.operator==='endsWith')return source.endsWith(needle);return source.includes(needle)}

function placeholders(values:unknown[]){return values.map(()=>'?').join(',')}
function buildOraccSearch(schema:DatabaseSchema,conditions:SearchCondition[],page:number,pageSize:number,mode:'general'|'strict',options?:CorpusOptions['oracc']):BuiltSearch|null{
  if(!hasRelation(schema,'words')||!hasRelation(schema,'word_analyses'))return null
  if(conditions.some(condition=>condition.field==='fullText'))throw new Error('ORACC Full Text search requires an FTS index; generic full-corpus LIKE scanning is disabled.')
  const params:unknown[]=[], offset=Math.max(0,page-1)*pageSize
  const normalizedConditions=mode==='general'?[{...conditions[0],field:'general' as const}]:conditions
  const relaxedCondition=normalizedConditions.length===1&&normalizedConditions[0].operator==='equals'&&['general','lemma'].includes(normalizedConditions[0].field)&&hasRelation(schema,'lemma_search_keys')?normalizedConditions[0]:undefined
  if(relaxedCondition){
    const exactValue=relaxedCondition.value.normalize('NFC'),relaxedValue=vowelRelaxedKey(exactValue),projectIds=options?.subprojectIds.length?options.subprojectIds:options?.projectIds??[]
    const scope:string[]=[];const scopeValues:unknown[]=[]
    if(projectIds.length){scope.push(`p.id IN (${placeholders(projectIds)})`);scopeValues.push(...projectIds)}
    if(options?.languageCodes.length){scope.push(`COALESCE(a.language_code,w.language_code) IN (${placeholders(options.languageCodes)})`);scopeValues.push(...options.languageCodes)}
    if(options?.periods.length){scope.push(`t.period IN (${placeholders(options.periods)})`);scopeValues.push(...options.periods)}
    if(options?.excludeTextIds?.length){scope.push('t.id NOT IN (SELECT value FROM json_each(?))');scopeValues.push(JSON.stringify(options.excludeTextIds))}
    const exactPredicate=relaxedCondition.field==='lemma'?'a.cf = ?':'(a.cf = ? OR a.norm = ? OR a.form = ?)'
    const exactValues=relaxedCondition.field==='lemma'?[exactValue]:[exactValue,exactValue,exactValue]
    const base='word_analyses a JOIN words w ON w.id=a.word_id JOIN texts t ON t.id=w.text_id JOIN projects p ON p.id=t.project_id'
    const exactWhere=[exactPredicate,...scope].join(' AND '),relaxedWhere=['lk.relaxed_key = ?',...scope].join(' AND ')
    const cte=`WITH exact_hits AS MATERIALIZED (SELECT a.id AS analysis_id FROM ${base} WHERE ${exactWhere}), relaxed_hits AS MATERIALIZED (SELECT a.id AS analysis_id FROM lemma_search_keys lk INDEXED BY idx_lemma_search_relaxed JOIN word_analyses a INDEXED BY idx_analyses_cf ON a.cf=lk.lemma JOIN words w ON w.id=a.word_id JOIN texts t ON t.id=w.text_id JOIN projects p ON p.id=t.project_id WHERE ${relaxedWhere} AND NOT EXISTS(SELECT 1 FROM exact_hits)), matches AS (SELECT analysis_id,'Exact' AS match_type FROM exact_hits UNION ALL SELECT analysis_id,'Vowel-normalized' FROM relaxed_hits)`
    const commonParams=[...exactValues,...scopeValues,relaxedValue,...scopeValues]
    // Page the matching analysis ids first; only the 50 shown rows get their context joins and lemma-candidate counts.
    const columns=`w.id AS word_id,a.id AS analysis_id,p.project,p.subproject,t.oracc_id,t.designation,t.period,t.provenience,l.label AS line,w.form,a.norm,a.norm0,a.cf,a.gw,a.sense,a.pos,a.epos,a.morph,m.morphology_raw,m.stem,m.verb_form,m.tense,m.person,m.gender,m.grammatical_number,m.grammatical_case,m.state,m.mood,m.voice,a.language,a.language_code,x.match_type,(SELECT COUNT(*) FROM lemma_search_keys lk2 WHERE lk2.relaxed_key=(SELECT relaxed_key FROM lemma_search_keys WHERE lemma=a.cf)) AS normalized_lemma_candidates,CASE WHEN x.match_type='Vowel-normalized' AND (SELECT COUNT(*) FROM lemma_search_keys lk3 WHERE lk3.relaxed_key=(SELECT relaxed_key FROM lemma_search_keys WHERE lemma=a.cf))>1 THEN 'Multiple lexical entries match normalized spelling' END AS normalization_note`
    return {relation:'word_analyses + indexed relaxed lemma keys',fieldMap:{general:'exact cf/norm/form → relaxed lemma',lemma:'exact cf → relaxed lemma'},dataSql:`${cte}, paged AS (SELECT analysis_id,match_type FROM matches ORDER BY analysis_id LIMIT ? OFFSET ?) SELECT ${columns} FROM paged x JOIN word_analyses a ON a.id=x.analysis_id JOIN words w ON w.id=a.word_id JOIN texts t ON t.id=w.text_id JOIN projects p ON p.id=t.project_id LEFT JOIN lines l ON l.id=w.line_id LEFT JOIN morphology m ON m.analysis_id=a.id ORDER BY a.id`,countSql:`${cte} SELECT COUNT(*) AS total FROM matches`,params:commonParams,dataParams:[...commonParams,pageSize,offset],description:'ORACC exact-first lexical search; indexed vowel-normalized fallback preserves consonants and source values'}
  }
  const usesAnalysis=mode==='general'||Boolean(options?.languageCodes.length)||normalizedConditions.some(c=>['lemma','normalizedSurface','morphology','fullText'].includes(c.field))
  const aliases:Partial<Record<SearchType,string>>={surface:'w.form',normalizedSurface:'a.norm',lemma:'a.cf',morphology:'a.morph',reference:'t.oracc_id',fullText:'a.sense'}
  const predicateFor=(condition:SearchCondition)=>{
    if(condition.field==='general'){
      const parts=['a.cf','a.norm','a.form'].map(field=>operatorSql(field,condition,params,false,condition.operator==='startsWith'))
      return `(${parts.join(' OR ')})`
    }
    const field=aliases[condition.field];if(!field)throw new Error(`ORACC does not support ${condition.field} search`)
    return operatorSql(field,condition,params,false,condition.operator==='startsWith'&&['a.cf','a.norm','w.form'].includes(field))
  }
  const predicates=normalizedConditions.map(predicateFor)
  const projectIds=options?.subprojectIds.length?options.subprojectIds:options?.projectIds??[]
  if(projectIds.length){predicates.push(`p.id IN (${placeholders(projectIds)})`);params.push(...projectIds)}
  if(options?.languageCodes.length){predicates.push(`COALESCE(a.language_code,w.language_code) IN (${placeholders(options.languageCodes)})`);params.push(...options.languageCodes)}
  if(options?.periods.length){predicates.push(`t.period IN (${placeholders(options.periods)})`);params.push(...options.periods)}
  if(options?.excludeTextIds?.length){predicates.push('t.id NOT IN (SELECT value FROM json_each(?))');params.push(JSON.stringify(options.excludeTextIds))}
  const where=predicates.length?` WHERE ${predicates.join(' AND ')}`:''
  if(!usesAnalysis){
    const from='words w JOIN texts t ON t.id=w.text_id JOIN projects p ON p.id=t.project_id LEFT JOIN lines l ON l.id=w.line_id'
    const columns='w.id AS word_id,p.project,t.oracc_id,t.designation,t.period,t.provenience,l.label AS line,w.form,w.norm,w.cf,w.gw,w.sense,w.pos,w.morph,w.language,w.language_code'
    return {relation:'words',fieldMap:aliases,dataSql:`SELECT ${columns} FROM ${from}${where} ORDER BY w.id LIMIT ? OFFSET ?`,countSql:`SELECT COUNT(*) AS total FROM words w JOIN texts t ON t.id=w.text_id${where}`,params,dataParams:[...params,pageSize,offset],description:'ORACC surface search on words.form; context is joined only after the indexed filter'}
  }
  const from='word_analyses a JOIN words w ON w.id=a.word_id JOIN texts t ON t.id=w.text_id JOIN projects p ON p.id=t.project_id LEFT JOIN lines l ON l.id=w.line_id LEFT JOIN morphology m ON m.analysis_id=a.id'
  const columns='w.id AS word_id,a.id AS analysis_id,p.project,p.subproject,t.oracc_id,t.designation,t.period,t.provenience,l.label AS line,w.form,a.norm,a.norm0,a.cf,a.gw,a.sense,a.pos,a.epos,a.morph,m.morphology_raw,m.stem,m.verb_form,m.tense,m.person,m.gender,m.grammatical_number,m.grammatical_case,m.state,m.mood,m.voice,a.language,a.language_code'
  const countFrom='word_analyses a JOIN words w ON w.id=a.word_id JOIN texts t ON t.id=w.text_id JOIN projects p ON p.id=t.project_id'
  return {relation:'word_analyses',fieldMap:{...aliases,general:'cf, norm, form'},dataSql:`SELECT ${columns} FROM ${from}${where} ORDER BY a.id LIMIT ? OFFSET ?`,countSql:`SELECT COUNT(*) AS total FROM ${countFrom}${where}`,params,dataParams:[...params,pageSize,offset],description:`ORACC indexed lexical search; Project/Subproject/Language/Period filters apply only to ORACC and context is joined after lexical restriction`}
}

export function buildUgariticSearch(schema:DatabaseSchema,conditions:SearchCondition[],page:number,pageSize:number,mode:'general'|'strict'):BuiltSearch|null{
  if(!hasRelation(schema,'words')||!hasRelation(schema,'morphemes')||!hasRelation(schema,'lexicon'))return null
  const params:unknown[]=[],offset=Math.max(0,page-1)*pageSize
  const operatorSql=(field:string,condition:SearchCondition,params:unknown[],normalize=false,rangePrefix=false)=>{
    if(condition.field==='reference'||condition.field==='morphology')return baseOperatorSql(field,condition,params,normalize,rangePrefix)
    const key=ugariticSearchValue(condition.value,field==='m.root')
    if(!key.value.trim())return '0'
    if(!key.unknownAleph)return baseOperatorSql(field,{...condition,value:key.value},params,normalize,rangePrefix)
    params.push(ugariticGlob(key.value,condition.operator))
    return `${field} GLOB ?`
  }
  const hit=(condition:SearchCondition)=>{
    if(condition.field==='surface'||condition.field==='normalizedSurface')return `SELECT w.id AS word_id FROM words w WHERE ${operatorSql(condition.field==='surface'?'w.surface':'w.surface_normalized',condition,params,false,condition.operator==='startsWith')}`
    if(condition.field==='lemma'){
      const raw=`SELECT DISTINCT ma.word_id FROM morphemes m JOIN morphology_analyses ma ON ma.id=m.analysis_id WHERE ${operatorSql('m.lemma',condition,params,false,condition.operator==='startsWith')}`
      // Reader lemmas prefer the linked lexicon spelling, which can omit the
      // homonym suffix present on morphemes (mlk versus mlk (I)).
      const lexical=operatorSql('lx.project_lemma',condition,params,false,condition.operator==='startsWith')
      const dulat=operatorSql('lx.dulat_lemma',condition,params,false,condition.operator==='startsWith')
      return `SELECT word_id FROM (${raw} UNION SELECT ma.word_id FROM lexicon lx JOIN morpheme_lexicon_links ml ON ml.lexicon_id=lx.id JOIN morphemes m ON m.id=ml.morpheme_id JOIN morphology_analyses ma ON ma.id=m.analysis_id WHERE (${lexical} OR ${dulat}))`
    }
    if(condition.field==='root')return `SELECT DISTINCT ma.word_id FROM morphemes m JOIN morphology_analyses ma ON ma.id=m.analysis_id WHERE ${operatorSql('m.root',condition,params,false,condition.operator==='startsWith')}`
    if(condition.field==='morphology')return `SELECT DISTINCT ma.word_id FROM morphology_analyses ma WHERE ${operatorSql('ma.analysis_raw',condition,params)}`
    if(condition.field==='reference')return `SELECT w.id AS word_id FROM words w JOIN lines l ON l.id=w.line_id JOIN tablets t ON t.id=l.tablet_id WHERE ${operatorSql('t.ktu',condition,params,false,condition.operator==='startsWith')}`
    throw new Error(`Ugaritic does not support ${condition.field} search`)
  }
  let hits:string
  if(mode==='general'){
    const condition=conditions[0],parts:string[]=[]
    for(const field of ['w.surface','w.surface_normalized'] as const){const local:unknown[]=[];parts.push(`SELECT w.id AS word_id FROM words w WHERE ${operatorSql(field,condition,local,false,condition.operator==='startsWith')}`);params.push(...local)}
    for(const field of ['m.lemma','m.root'] as const){const local:unknown[]=[];parts.push(`SELECT ma.word_id FROM morphemes m JOIN morphology_analyses ma ON ma.id=m.analysis_id WHERE ${operatorSql(field,condition,local,false,condition.operator==='startsWith')}`);params.push(...local)}
    hits=parts.join(' UNION ')
  }else hits=conditions.map(hit).join(' INTERSECT ')
  const cte=`WITH matches AS (${hits}), paged AS (SELECT word_id FROM matches ORDER BY word_id LIMIT ? OFFSET ?)`
  const countSql=`WITH matches AS (${hits}) SELECT COUNT(*) AS total FROM matches`
  // lxs (lexicon by bare surface) only fills in for unanalysed words or a lexical core without a lexicon link whose homonym number and
  // verb/noun class agree: otherwise it pulled in homographs (yṯb "to sit" got the noun "resident").
  const dataSql=`${cte} SELECT w.id AS word_id,t.ktu,tc.column_label AS column,l.line_number AS line,w.word_position,w.surface,w.ugaritic_unicode,group_concat(DISTINCT COALESCE(lx.project_lemma,m.lemma,lx.dulat_lemma,m.root,CASE WHEN ma.id IS NULL OR (m.morpheme_type='lexical_core' AND lx.id IS NULL AND (lxs.homonym IS NULL OR instr(m.analysis_segment,'('||lxs.homonym||')')>0) AND (instr(m.analysis_segment,'[')>0)=(COALESCE(lxs.part_of_speech,'') LIKE 'vb%')) THEN COALESCE(lxs.project_lemma,lxs.dulat_lemma) END,CASE WHEN m.id IS NULL OR m.morpheme_type='lexical_core' THEN w.surface END)) AS lemma,group_concat(DISTINCT COALESCE(lx.dulat_lemma,CASE WHEN ma.id IS NULL OR (m.morpheme_type='lexical_core' AND lx.id IS NULL AND (lxs.homonym IS NULL OR instr(m.analysis_segment,'('||lxs.homonym||')')>0) AND (instr(m.analysis_segment,'[')>0)=(COALESCE(lxs.part_of_speech,'') LIKE 'vb%')) THEN lxs.dulat_lemma END)) AS dulat_lemma,group_concat(DISTINCT COALESCE(lx.root,m.root,CASE WHEN ma.id IS NULL OR (m.morpheme_type='lexical_core' AND lx.id IS NULL AND (lxs.homonym IS NULL OR instr(m.analysis_segment,'('||lxs.homonym||')')>0) AND (instr(m.analysis_segment,'[')>0)=(COALESCE(lxs.part_of_speech,'') LIKE 'vb%')) THEN lxs.root END)) AS root,group_concat(DISTINCT COALESCE(lx.part_of_speech,m.part_of_speech,CASE WHEN ma.id IS NULL OR (m.morpheme_type='lexical_core' AND lx.id IS NULL AND (lxs.homonym IS NULL OR instr(m.analysis_segment,'('||lxs.homonym||')')>0) AND (instr(m.analysis_segment,'[')>0)=(COALESCE(lxs.part_of_speech,'') LIKE 'vb%')) THEN lxs.part_of_speech END)) AS pos,group_concat(DISTINCT ma.analysis_raw) AS morphology,group_concat(DISTINCT ma.id) AS morphology_ids,group_concat(DISTINCT COALESCE(lx.gloss,m.gloss,CASE WHEN m.id IS NULL OR m.morpheme_type='lexical_core' THEN ma.gloss_raw END,CASE WHEN ma.id IS NULL OR (m.morpheme_type='lexical_core' AND lx.id IS NULL AND (lxs.homonym IS NULL OR instr(m.analysis_segment,'('||lxs.homonym||')')>0) AND (instr(m.analysis_segment,'[')>0)=(COALESCE(lxs.part_of_speech,'') LIKE 'vb%')) THEN lxs.gloss END)) AS gloss,group_concat(DISTINCT ma.analysis_source) AS morphology_source,group_concat(DISTINCT COALESCE(lx.source,CASE WHEN ma.id IS NULL OR (m.morpheme_type='lexical_core' AND lx.id IS NULL AND (lxs.homonym IS NULL OR instr(m.analysis_segment,'('||lxs.homonym||')')>0) AND (instr(m.analysis_segment,'[')>0)=(COALESCE(lxs.part_of_speech,'') LIKE 'vb%')) THEN lxs.source END)) AS lexicon_source FROM paged p JOIN words w ON w.id=p.word_id JOIN lines l ON l.id=w.line_id JOIN tablets t ON t.id=l.tablet_id LEFT JOIN tablet_columns tc ON tc.id=l.tablet_column_id LEFT JOIN preferred_morphology ma ON ma.word_id=w.id LEFT JOIN morphemes m ON m.analysis_id=ma.id LEFT JOIN morpheme_lexicon_links ml ON ml.morpheme_id=m.id LEFT JOIN lexicon lx ON lx.id=ml.lexicon_id LEFT JOIN lexicon lxs ON lxs.project_lemma=w.surface GROUP BY w.id ORDER BY w.id`
  return {relation:'words + lexicon page enrichment',fieldMap:{general:'surface, normalized surface, lemma, root',surface:'words.surface',normalizedSurface:'words.surface_normalized',lemma:'morphemes.lemma',root:'morphemes.root',morphology:'morphology_analyses.analysis_raw',reference:'tablets.ktu'},dataSql,countSql,params,dataParams:[...params,pageSize,offset],description:'Ugaritic candidate-first search; lexicon/DULAT glosses are joined only for current-page word IDs'}
}

function buildDssSearch(schema:DatabaseSchema,conditions:SearchCondition[],page:number,pageSize:number,mode:'general'|'strict',source:DssMorphologySource,scope:CorpusOptions['dss']['corpusScope'],documentScope?:string,documentClass?:'sectarian'|'extra'):BuiltSearch|null{
  if(!hasRelation(schema,'words')||!hasRelation(schema,'morphology_analyses'))return null
  const analysisParams:unknown[]=[],contextParams:unknown[]=[],offset=Math.max(0,page-1)*pageSize
  const scopeNames=scope==='dss'?['DSS TF']:scope==='extrabiblical'?['ExtraBiblical TF']:['DSS TF','ExtraBiblical TF']
  const sourcePredicate=source==='preferred'?"(m.morphology_layer='ETCBC-derived' OR (m.morphology_layer='Abegg' AND NOT EXISTS (SELECT 1 FROM morphology_analyses ma2 WHERE ma2.word_id=m.word_id AND ma2.morphology_layer='ETCBC-derived')) OR (m.morphology_layer='ExtraBiblical'))":source==='abegg'?"m.morphology_layer='Abegg'":source==='etcbc'?"m.morphology_layer='ETCBC-derived'":'1=1'
  const aliases:Partial<Record<SearchType,string>>={surface:'w.surface_normalized',normalizedSurface:'w.surface_normalized',lemma:'m.lemma_normalized',morphology:'m.morphology_raw',reference:'d.canonical_designation',fullText:'m.notes'}
  const active=mode==='general'?[{...conditions[0],field:'general' as const}]:conditions
  const analysisPredicates=[sourcePredicate],contextPredicates=[`c.corpus_name IN (${placeholders(scopeNames)})`]
  contextParams.push(...scopeNames)
  if(documentClass)contextPredicates.push(`d.canonical_designation ${documentClass==='extra'?'NOT ':''}IN ${DSS_SECTARIAN_SQL}`)
  if(documentScope){contextPredicates.push('o.id=?');contextParams.push(Number(documentScope))}
  for(const condition of active){
    if(condition.field==='lemma'&&condition.operator==='equals'){
      const keys=[...new Set(condition.value.split(',').map(value=>hebrewSearchKey(value).trim().replace(/_\d+$/u,'')).filter(Boolean))]
      analysisPredicates.push(`m.lemma_normalized IN (${placeholders(keys)})`)
      analysisParams.push(...keys)
      continue
    }
    if(condition.field==='general'){
      // Surface OR lemma spans two tables, which kept SQLite from using either index (it scanned the whole corpus).
      // Resolve the matching words and analyses through their indexes first, then keep the analyses in those lists.
      const key={...condition,value:hebrewSearchKey(condition.value)},startsWith=condition.operator==='startsWith'
      const bySurface=operatorSql('hw.surface_normalized',key,analysisParams,false,startsWith),byLemma=operatorSql('hm.lemma_normalized',key,analysisParams,false,startsWith)
      analysisPredicates.push(`m.id IN (SELECT sm.id FROM words hw JOIN morphology_analyses sm ON sm.word_id=hw.id WHERE ${bySurface} UNION ALL SELECT hm.id FROM morphology_analyses hm WHERE ${byLemma})`)
    }else{const field=aliases[condition.field];if(!field)throw new Error(`DSS does not support ${condition.field} search`);const target=field.startsWith('m.')?analysisPredicates:contextPredicates,targetParams=field.startsWith('m.')?analysisParams:contextParams;const normalized=['surface','normalizedSurface','lemma'].includes(condition.field)?{...condition,value:hebrewSearchKey(condition.value)}:condition;target.push(operatorSql(field,normalized,targetParams,false,condition.operator==='startsWith'))}
  }
  // Analysis-layer choice must not duplicate the same textual occurrence.
  const needsContext=Boolean(documentScope||documentClass)||active.some(condition=>condition.field==='general'||['surface','normalizedSurface','reference'].includes(condition.field))
  const candidateFrom=`morphology_analyses m${needsContext?' JOIN words w ON w.id=m.word_id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN corpora c ON c.id=o.corpus_id JOIN documents d ON d.id=o.document_id':''}`
  const candidateWhere=[...analysisPredicates,...(needsContext?contextPredicates:[])].join(' AND ')
  const candidates=`SELECT m.id AS analysis_id,m.word_id FROM ${candidateFrom} WHERE ${candidateWhere}`
  const corpusJoin='JOIN words w ON w.id=x.word_id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN corpora c ON c.id=o.corpus_id'
  const countSql=`WITH candidates AS MATERIALIZED (${candidates}) SELECT COUNT(DISTINCT x.word_id) AS total FROM candidates x ${needsContext?'':corpusJoin} WHERE ${needsContext?'1=1':contextPredicates.join(' AND ')}`
  const secondary=`(SELECT json_group_array(json_object('source',ma3.morphology_layer,'lemma',ma3.lemma,'pos',ma3.pos,'morphology',ma3.morphology_raw,'stem',ma3.verbal_stem,'form',ma3.verbal_form)) FROM morphology_analyses ma3 WHERE ma3.word_id=w.id) AS analyses_detail`
  const lexicalMeaning=`(SELECT group_concat(DISTINCT COALESCE(NULLIF(le.thb_definition,''),NULLIF(le.strongs_definition,''),NULLIF(le.bdb_definition,''))) FROM morphology_analyses lm JOIN lexicon_links ll ON ll.morphology_analysis_id=lm.id JOIN lexicon_entries le ON le.id=ll.lexicon_entry_id WHERE lm.word_id=w.id) AS meaning`
  const lexicalSource=`CASE WHEN EXISTS(SELECT 1 FROM morphology_analyses lm JOIN lexicon_links ll ON ll.morphology_analysis_id=lm.id WHERE lm.word_id=w.id) THEN 'QDR lexicon (THB / Strong''s / BDB)' END AS lexicon_source`
  const columns=`w.id AS word_id,d.canonical_designation AS document,pu.label AS physical_unit,l.line_label AS line,w.word_position,w.surface,w.language,m.lemma,${lexicalMeaning},${lexicalSource},m.pos,m.morphology_raw AS morphology,m.verbal_stem,m.verbal_form,m.person,m.gender,m.grammatical_number,m.state,m.morphology_layer AS primary_annotation_source,${secondary}`
  const paged=`SELECT x.word_id,COALESCE(MIN(CASE WHEN x.analysis_id IN (SELECT em.id FROM morphology_analyses em WHERE em.word_id=x.word_id AND em.morphology_layer='ETCBC-derived') THEN x.analysis_id END),MIN(x.analysis_id)) AS analysis_id FROM candidates x ${needsContext?'':' '+corpusJoin} WHERE ${needsContext?'1=1':contextPredicates.join(' AND ')} GROUP BY x.word_id ORDER BY x.word_id LIMIT ? OFFSET ?`
  // Choose an analysis that actually matched the query, not an arbitrary sibling.
  // All other source analyses remain in analyses_detail.
  const dataSql=`WITH candidates AS MATERIALIZED (${candidates}), paged AS (${paged}) SELECT ${columns} FROM paged p JOIN morphology_analyses m ON m.id=p.analysis_id JOIN words w ON w.id=m.word_id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN corpora c ON c.id=o.corpus_id JOIN documents d ON d.id=o.document_id LEFT JOIN lines l ON l.id=w.line_id LEFT JOIN physical_units pu ON pu.id=l.physical_unit_id ORDER BY w.id,m.id`

  const params=[...analysisParams,...(needsContext?contextParams:[]),...(needsContext?[]:contextParams)]
  return {relation:source==='preferred'?'DSS preferred unique words':'DSS unique corpus words',fieldMap:{...aliases,general:'surface, surface_full, preferred lemma'},dataSql,countSql,params,dataParams:[...params,pageSize,offset],description:`DSS ${source} morphology · result unit: unique corpus words · corpus scope: ${scopeNames.join(', ')}`}
}

function buildHittiteSearch(schema:DatabaseSchema,conditions:SearchCondition[],page:number,pageSize:number,mode:'general'|'strict',source:HittiteMorphologySource,language:string|'all'):BuiltSearch|null{
  if(!hasRelation(schema,'words')||!hasRelation(schema,'morphology_analyses'))return null
  const params:unknown[]=[],offset=Math.max(0,page-1)*pageSize
  const fieldMap:Partial<Record<SearchType,string>>={surface:'transliteration',normalizedSurface:'normalized_form/search_form',lemma:'morphology_analyses.lemma',morphology:'morphology_analyses.morphology_raw',reference:'cth/document/line'}
  const commonFrom=`words w LEFT JOIN morphology_analyses a ON a.word_id=w.id AND ${hittiteAnalysisScope(source,'a')} JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN documents d ON d.id=o.document_id LEFT JOIN lines l ON l.id=w.line_id LEFT JOIN annotation_sources s ON s.id=a.annotation_source_id`
  const tokenOnly=mode==='strict'&&conditions.every(condition=>['surface','normalizedSurface','reference'].includes(condition.field))
  if(tokenOnly){
    const aliases:Partial<Record<SearchType,string>>={surface:'w.transliteration',normalizedSurface:'w.normalized_form',reference:'o.cth_number'},predicates=conditions.map(condition=>operatorSql(aliases[condition.field]!,condition,params,false,condition.operator==='startsWith'&&condition.field!=='reference'))
    if(language!=='all'){predicates.push('w.effective_language=?');params.push(language)}
    const base='words w JOIN document_occurrences o ON o.id=w.document_occurrence_id',where=predicates.join(' AND '),pageCte=`WITH candidates AS MATERIALIZED (SELECT w.id FROM ${base} WHERE ${where}),paged AS (SELECT id FROM candidates ORDER BY id LIMIT ? OFFSET ?)`
    const columns='w.id AS word_id,o.cth_number AS cth,d.canonical_document_id AS document,l.line_label AS line,w.transliteration AS surface,w.normalized_form,a.lexical_gloss_de AS german_gloss,a.lemma,a.paradigm_class_raw AS pos_or_class,a.morphology_raw AS morphology,a.raw_analysis,a.is_selected AS selected,s.source_name AS annotation_source,w.effective_language'
    return {relation:'Hittite words with bounded primary-analysis enrichment',fieldMap,dataSql:`${pageCte} SELECT ${columns} FROM paged p JOIN words w ON w.id=p.id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN documents d ON d.id=o.document_id LEFT JOIN lines l ON l.id=w.line_id LEFT JOIN morphology_analyses a ON a.word_id=w.id AND ${hittiteAnalysisScope(source,'a')} LEFT JOIN annotation_sources s ON s.id=a.annotation_source_id ORDER BY w.id`,countSql:`WITH candidates AS (${`SELECT w.id FROM ${base} WHERE ${where}`}) SELECT COUNT(*) AS total FROM candidates`,params,dataParams:[...params,pageSize,offset],description:`Hittite token search · count unit: corpus words · annotation enrichment is applied only after pagination using ${source==='selected'?'selected then sole-candidate fallback':'all candidates'}`}
  }
  const relaxedCondition=mode==='strict'&&conditions.length===1&&conditions[0].field==='lemma'&&conditions[0].operator==='equals'&&hasRelation(schema,'lemma_search_keys')?conditions[0]:undefined
  if(relaxedCondition){
    const exact=relaxedCondition.value.normalize('NFC'),relaxed=vowelRelaxedKey(exact),filters=[hittiteAnalysisScope(source,'a')],filterValues:unknown[]=[]
    if(language!=='all'){filters.push('w.effective_language = ?');filterValues.push(language)}
    const base='morphology_analyses a JOIN words w ON w.id=a.word_id',where=filters.join(' AND ')
    const cte=`WITH exact_hits AS MATERIALIZED (SELECT a.id AS analysis_id FROM ${base} WHERE a.lemma=? AND ${where}), relaxed_hits AS MATERIALIZED (SELECT a.id AS analysis_id FROM lemma_search_keys lk INDEXED BY idx_lemma_search_relaxed JOIN morphology_analyses a INDEXED BY idx_morph_lemma ON a.lemma=lk.lemma JOIN words w ON w.id=a.word_id WHERE lk.relaxed_key=? AND ${where} AND NOT EXISTS(SELECT 1 FROM exact_hits)), matches AS (SELECT analysis_id,'Exact' AS match_type FROM exact_hits UNION ALL SELECT analysis_id,'Vowel-normalized' FROM relaxed_hits)`
    const commonParams=[exact,...filterValues,relaxed,...filterValues],columns='w.id AS word_id,o.cth_number AS cth,d.canonical_document_id AS document,l.line_label AS line,w.transliteration AS surface,w.normalized_form,a.lexical_gloss_de AS german_gloss,a.lemma,a.paradigm_class_raw AS pos_or_class,a.morphology_raw AS morphology,a.raw_analysis,a.is_selected AS selected,s.source_name AS annotation_source,w.effective_language,x.match_type,(SELECT COUNT(*) FROM lemma_search_keys lk2 WHERE lk2.relaxed_key=(SELECT relaxed_key FROM lemma_search_keys WHERE lemma=a.lemma)) AS normalized_lemma_candidates'
    return {relation:'Hittite morphology + indexed relaxed lemma keys',fieldMap:{lemma:'exact lemma → vowel-normalized lemma'},dataSql:`${cte}, paged AS (SELECT * FROM matches ORDER BY analysis_id LIMIT ? OFFSET ?) SELECT ${columns} FROM paged x JOIN morphology_analyses a ON a.id=x.analysis_id JOIN words w ON w.id=a.word_id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN documents d ON d.id=o.document_id LEFT JOIN lines l ON l.id=w.line_id JOIN annotation_sources s ON s.id=a.annotation_source_id ORDER BY a.id`,countSql:`${cte} SELECT COUNT(*) AS total FROM matches`,params:commonParams,dataParams:[...commonParams,pageSize,offset],description:'Hittite exact-first lemma search with indexed vowel-normalized fallback; consonants remain distinct'}
  }
  if(mode==='general'&&conditions[0].operator==='equals'&&hasRelation(schema,'lemma_search_keys')){
    const exact=conditions[0].value.normalize('NFC'),searchKey=exact.toLocaleLowerCase(),relaxed=vowelRelaxedKey(exact),languageClause=language==='all'?'':' AND w.effective_language = ?',languageValues=language==='all'?[]:[language]
    const exactParts=[
      {sql:`SELECT w.id AS word_id,1 AS priority FROM words w WHERE w.search_form=?${languageClause}`,values:[searchKey,...languageValues]},
      {sql:`SELECT w.id AS word_id,2 AS priority FROM words w WHERE w.normalized_form=?${languageClause}`,values:[exact,...languageValues]},
      {sql:`SELECT a.word_id,3 AS priority FROM morphology_analyses a JOIN words w ON w.id=a.word_id WHERE a.lemma=? AND ${hittiteAnalysisScope(source,'a')}${languageClause}`,values:[exact,...languageValues]}
    ],relaxedParts=[
      {sql:`SELECT w.id AS word_id,4 AS priority FROM words w WHERE w.relaxed_search_form=?${languageClause}`,values:[relaxed,...languageValues]},
      {sql:`SELECT a.word_id,5 AS priority FROM lemma_search_keys lk INDEXED BY idx_lemma_search_relaxed JOIN morphology_analyses a INDEXED BY idx_morph_lemma ON a.lemma=lk.lemma JOIN words w ON w.id=a.word_id WHERE lk.relaxed_key=? AND ${hittiteAnalysisScope(source,'a')}${languageClause}`,values:[relaxed,...languageValues]}
    ]
    const exactParams=exactParts.flatMap(part=>part.values),relaxedParams=relaxedParts.flatMap(part=>part.values),cte=`WITH exact_hits AS MATERIALIZED (${exactParts.map(part=>part.sql).join(' UNION ALL ')}), relaxed_hits AS MATERIALIZED (${relaxedParts.map(part=>part.sql).join(' UNION ALL ')}), selected_hits AS (SELECT word_id,MIN(priority) AS priority FROM exact_hits GROUP BY word_id UNION ALL SELECT word_id,MIN(priority) FROM relaxed_hits WHERE NOT EXISTS(SELECT 1 FROM exact_hits) GROUP BY word_id), matches AS (SELECT word_id,CASE MIN(priority) WHEN 1 THEN 'Exact' WHEN 2 THEN 'Normalized exact' WHEN 3 THEN 'Exact' ELSE 'Vowel-normalized' END AS match_type FROM selected_hits GROUP BY word_id)`
    const commonParams=[...exactParams,...relaxedParams],columns='w.id AS word_id,o.cth_number AS cth,d.canonical_document_id AS document,l.line_label AS line,w.transliteration AS surface,w.normalized_form,group_concat(DISTINCT a.lexical_gloss_de) AS german_gloss,group_concat(DISTINCT a.lemma) AS lemma,group_concat(DISTINCT a.paradigm_class_raw) AS pos_or_class,group_concat(DISTINCT a.morphology_raw) AS morphology,group_concat(DISTINCT a.raw_analysis) AS raw_analysis,max(a.is_selected) AS has_selected,group_concat(DISTINCT s.source_name) AS annotation_source,w.effective_language,x.match_type'
    return {relation:'Hittite exact + indexed vowel-normalized forms',fieldMap:{general:'exact surface/normalized/lemma → relaxed surface/lemma'},dataSql:`${cte}, paged AS (SELECT * FROM matches ORDER BY word_id LIMIT ? OFFSET ?) SELECT ${columns} FROM paged x JOIN words w ON w.id=x.word_id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN documents d ON d.id=o.document_id LEFT JOIN lines l ON l.id=w.line_id LEFT JOIN morphology_analyses a ON a.word_id=w.id AND ${hittiteAnalysisScope(source,'a')} LEFT JOIN annotation_sources s ON s.id=a.annotation_source_id GROUP BY w.id ORDER BY w.id`,countSql:`${cte} SELECT COUNT(*) AS total FROM matches`,params:commonParams,dataParams:[...commonParams,pageSize,offset],description:'Hittite exact-first general search with indexed vowel-only fallback; primary mode uses selected then sole-candidate analysis and consonants remain distinct'}
  }
  if(mode==='general'){
    const condition=conditions[0],parts:Array<{sql:string;type:string;priority:number}>=[]
    for(const [field,type,priority] of [['normalized_form','Normalized surface',2],['search_form','Surface',1],['relaxed_search_form','Relaxed search form',3]] as const){const local:unknown[]=[];const predicate=operatorSql(`w.${field}`,condition,local,false,condition.operator==='startsWith');params.push(...local);parts.push({sql:`SELECT w.id AS word_id, '${type}' AS match_type, ${priority} AS priority FROM words w WHERE ${predicate}${language==='all'?'':' AND w.effective_language = ?'}`,type,priority});if(language!=='all')params.push(language)}
    {const local:unknown[]=[];const predicate=operatorSql('a.lemma',condition,local,false,condition.operator==='startsWith');params.push(...local);parts.push({sql:`SELECT a.word_id, '${source==='selected'?'Primary lemma':'Candidate lemma'}' AS match_type, 4 AS priority FROM morphology_analyses a JOIN words w ON w.id=a.word_id WHERE ${predicate} AND ${hittiteAnalysisScope(source,'a')}${language==='all'?'':' AND w.effective_language = ?'}`,type:'Lemma',priority:4});if(language!=='all')params.push(language)}
    const cte=`WITH hits AS (${parts.map(part=>part.sql).join(' UNION ALL ')}), matches AS (SELECT word_id, CASE MIN(priority) WHEN 1 THEN 'Surface' WHEN 2 THEN 'Normalized surface' WHEN 3 THEN 'Relaxed search form' WHEN 4 THEN 'Selected lemma' ELSE 'Candidate lemma' END AS match_type FROM hits GROUP BY word_id)`
    const countSql=`${cte} SELECT COUNT(*) AS total FROM matches`
    const dataFrom=`matches x JOIN words w ON w.id=x.word_id JOIN document_occurrences o ON o.id=w.document_occurrence_id JOIN documents d ON d.id=o.document_id LEFT JOIN lines l ON l.id=w.line_id LEFT JOIN morphology_analyses a ON a.word_id=w.id AND ${hittiteAnalysisScope(source,'a')} LEFT JOIN annotation_sources s ON s.id=a.annotation_source_id`
    const columns='w.id AS word_id,o.cth_number AS cth,d.canonical_document_id AS document,l.line_label AS line,w.transliteration AS surface,w.normalized_form,group_concat(DISTINCT a.lexical_gloss_de) AS german_gloss,group_concat(DISTINCT a.lemma) AS lemma,group_concat(DISTINCT a.paradigm_class_raw) AS pos_or_class,group_concat(DISTINCT a.morphology_raw) AS morphology,group_concat(DISTINCT a.raw_analysis) AS raw_analysis,max(a.is_selected) AS has_selected,group_concat(DISTINCT s.source_name) AS annotation_source,w.effective_language,x.match_type'
    return {relation:'morphology_analyses + words',fieldMap:{...fieldMap,general:'surface, normalized/relaxed form, selected/candidate lemma'},dataSql:`${cte} SELECT ${columns} FROM ${dataFrom} GROUP BY w.id ORDER BY w.id LIMIT ? OFFSET ?`,countSql,params,dataParams:[...params,pageSize,offset],description:'Hittite general search uses indexed token forms and TLH lemma layers separately, then merges only matched word IDs and labels the match type'}
  }
  const aliases:Partial<Record<SearchType,string>>={surface:'w.transliteration',normalizedSurface:'w.normalized_form',lemma:'a.lemma',morphology:'a.morphology_raw',fullText:'a.lexical_gloss_de',reference:'o.cth_number'}
  const predicates=conditions.map(condition=>{const field=aliases[condition.field];if(!field)throw new Error(`Hittite does not support ${condition.field} search`);return operatorSql(field,condition,params,false,condition.operator==='startsWith'&&['a.lemma','w.normalized_form'].includes(field))})
  if(language!=='all'){predicates.push('w.effective_language = ?');params.push(language)}
  const where=predicates.length?` WHERE ${predicates.join(' AND ')}`:''
  const columns='w.id AS word_id,o.cth_number AS cth,d.canonical_document_id AS document,l.line_label AS line,w.transliteration AS surface,w.normalized_form,a.lexical_gloss_de AS german_gloss,a.lemma,a.paradigm_class_raw AS pos_or_class,a.morphology_raw AS morphology,a.raw_analysis,a.is_selected AS selected,s.source_name AS annotation_source,w.effective_language'
  return {relation:source==='selected'?'primary TLH morphology':'morphology_analyses',fieldMap,dataSql:`SELECT ${columns} FROM ${commonFrom}${where} ORDER BY a.id LIMIT ? OFFSET ?`,countSql:`SELECT COUNT(*) AS total FROM ${commonFrom}${where}`,params,dataParams:[...params,pageSize,offset],description:`Hittite ${source==='selected'?'selected TLH analysis with sole-candidate fallback':'all TLH candidate'} morphology search · result unit: analysis-backed word${language==='all'?' across all languages':` with effective_language=${language}`}`}
}

function buildEgyptianSearch(schema:DatabaseSchema,conditions:SearchCondition[],page:number,pageSize:number,mode:'general'|'strict'):BuiltSearch|null{
  if(!hasRelation(schema,'word_occurrences')||!hasRelation(schema,'morphology_analyses'))return null
  const offset=Math.max(0,page-1)*pageSize,params:unknown[]=[]
  const shortContains=conditions.find(condition=>condition.operator==='contains'&&[...condition.value.trim()].length<4)
  if(shortContains)throw new Error('Contains search may be slow for very short Egyptian strings. Use Equals or Starts With for 2–3 character forms.')
  const indexedPredicate=(field:string,condition:SearchCondition,target:unknown[]=params)=>operatorSql(field,condition,target,false,condition.operator==='startsWith')
  const strictHit=(condition:SearchCondition)=>{
    const value=condition.value.normalize('NFC')
    if(condition.field==='surface'){
      if(condition.operator==='equals'){params.push(value,value);return 'SELECT wo.id AS word_id FROM word_occurrences wo WHERE wo.normalized_form = ? AND wo.transcription = ?'}
      const norm=indexedPredicate('wo.normalized_form',condition),surfaceCondition={...condition,value} as SearchCondition
      return `SELECT wo.id AS word_id FROM word_occurrences wo WHERE ${norm} AND ${operatorSql('wo.transcription',surfaceCondition,params)}`
    }
    if(condition.field==='normalizedSurface')return `SELECT wo.id AS word_id FROM word_occurrences wo WHERE ${indexedPredicate('wo.normalized_form',condition)}`
    if(condition.field==='lemma')return `SELECT ma.word_occurrence_id AS word_id FROM morphology_analyses ma WHERE ${indexedPredicate('ma.lemma_form',condition)}`
    if(condition.field==='morphology')return `SELECT ma.word_occurrence_id AS word_id FROM morphology_analyses ma WHERE ${operatorSql('ma.morphology_raw',condition,params)}`
    if(condition.field==='reference')return `SELECT wo.id AS word_id FROM word_occurrences wo JOIN sentence_occurrences so ON so.id=wo.sentence_occurrence_id JOIN sentences se ON se.id=so.sentence_id JOIN documents d ON d.id=se.document_id WHERE ${operatorSql('d.canonical_document_id',condition,params)}`
    if(condition.field==='fullText')return `SELECT DISTINCT t.word_occurrence_id AS word_id FROM translations t WHERE t.word_occurrence_id IS NOT NULL AND ${operatorSql('t.text',condition,params)}`
    throw new Error(`Egyptian does not support ${condition.field} search`)
  }
  let cte:string,description:string
  if(mode==='general'){
    const condition=conditions[0],parts:string[]=[]
    const add=(sql:string,values:unknown[])=>{parts.push(sql);params.push(...values)}
    const localNorm:unknown[]=[];add(`SELECT wo.id AS word_id, 1 AS priority FROM word_occurrences wo WHERE ${indexedPredicate('wo.normalized_form',condition,localNorm)}`,localNorm)
    const localLemma:unknown[]=[];add(`SELECT ma.word_occurrence_id AS word_id, 2 AS priority FROM morphology_analyses ma WHERE ${indexedPredicate('ma.lemma_form',condition,localLemma)}`,localLemma)
    // An exact-transcription hit always has the same normalized form, so it is already a priority-1 hit.
    cte=`WITH hits AS (${parts.join(' UNION ALL ')}), matches AS (SELECT word_id, CASE MIN(priority) WHEN 1 THEN 'Normalized transcription' ELSE 'Lemma' END AS match_type FROM hits GROUP BY word_id)`
    description='Egyptian indexed general search: normalized transcription, then lemma; details are joined only for the current page'
  }else{
    const hitQueries=conditions.map(strictHit)
    cte=`WITH hits AS (${hitQueries.join(' INTERSECT ')}), matches AS (SELECT word_id, 'Strict field match' AS match_type FROM hits)`
    description='Egyptian two-stage strict search: indexed lexical IDs first, current-page document/morphology/translation/hieroglyphic details second'
  }
  const countSql=`${cte} SELECT COUNT(*) AS total FROM matches`
  const pageCte=`${cte}, paged AS (SELECT word_id,match_type FROM matches ORDER BY word_id LIMIT ? OFFSET ?)`
  const lexicalColumns=`,(SELECT group_concat(DISTINCT ma.lemma_form) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence WHERE ma.word_occurrence_id=wo.id) AS lemma,(SELECT group_concat(DISTINCT ma.lemma_id) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence WHERE ma.word_occurrence_id=wo.id) AS lemma_id,(SELECT group_concat(DISTINCT ma.pos) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence WHERE ma.word_occurrence_id=wo.id) AS pos,(SELECT group_concat(DISTINCT ma.morphology_raw) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence WHERE ma.word_occurrence_id=wo.id) AS morphology,(SELECT group_concat(DISTINCT le.gloss_en) FROM morphology_analyses ma INDEXED BY idx_morph_word_occurrence JOIN lexicon_entries le ON le.namespace=ma.lemma_namespace AND le.source_lemma_id=ma.lemma_id WHERE ma.word_occurrence_id=wo.id AND NULLIF(le.gloss_en,'') IS NOT NULL) AS gloss_en`
  const dataSql=`${pageCte} SELECT wo.id AS word_occurrence_id,p.match_type,d.canonical_document_id AS document,d.title,so.tla_sentence_id,so.sentence_position,wo.word_position,wo.written_form,wo.transcription,wo.normalized_form${lexicalColumns} FROM paged p JOIN word_occurrences wo ON wo.id=p.word_id JOIN sentence_occurrences so ON so.id=wo.sentence_occurrence_id JOIN sentences se ON se.id=so.sentence_id JOIN documents d ON d.id=se.document_id ORDER BY wo.id`
  const detailNote=' English meanings are joined through the corpus lemma namespace/ID; no gloss is generated when the source lexicon has none.'
  return {relation:'word_occurrences (two-stage)',fieldMap:{general:'normalized transcription, lemma, transcription',surface:'transcription',normalizedSurface:'normalized_form',lemma:'morphology_analyses.lemma_form',morphology:'morphology_analyses.morphology_raw',reference:'documents.canonical_document_id'},dataSql,countSql,params,dataParams:[...params,pageSize,offset],description:description+detailNote}
}

export function buildSimpleSearchSql(schema: DatabaseSchema, corpusId: CorpusId, conditions: SearchCondition[], page: number, pageSize: number, mode:'general'|'strict'='strict',options?:SearchBuildOptions) {
  if(corpusId==='cdli')return buildCdliSearch(conditions,page,pageSize)
  const meaning=conditions.find(condition=>condition.field==='meaning')
  if(meaning){
    if(conditions.length!==1)throw Object.assign(new Error('Meaning reverse search currently accepts one lexical condition at a time.'),{code:'unsupported_field'})
    if(!corpusById(corpusId)?.capabilities.glossSearch)throw Object.assign(new Error('Gloss search unavailable for this corpus.'),{code:'unsupported_field'})
    if(corpusId==='targum'&&hasRelation(schema,'sefaria_word_details')&&hasRelation(schema,'sefaria_search_tokens'))return buildTargumMeaningSearch(meaning,page,pageSize,options?.bookScope)
    const built=buildMeaningSearch(corpusId,meaning,page,pageSize,options)
    if(options?.bookScope&&['bhs','lxx','nt','targum','sp','syriac'].includes(corpusId)){
      built.dataSql=built.dataSql.replace(/FROM words( NOT INDEXED)? WHERE /,(_match,index:string|undefined)=>`FROM words${index??''} WHERE book = ? AND `)
      built.countSql=built.countSql.replace(/FROM words( NOT INDEXED)? WHERE /,(_match,index:string|undefined)=>`FROM words${index??''} WHERE book = ? AND `)
      built.params=[options.bookScope,...built.params]
      built.dataParams=[options.bookScope,...built.dataParams]
      if(['bhs','lxx','nt'].includes(corpusId)){
        built.dataSql=built.dataSql.replace('FROM words w WHERE ','FROM words w WHERE w.book = ? AND ')
        built.dataParams.push(options.bookScope)
      }
    }
    return built
  }
  if(corpusId==='oracc'){const custom=buildOraccSearch(schema,conditions,page,pageSize,mode,options?.oracc);if(custom)return custom}
  if(corpusId==='ugaritic'){const custom=buildUgariticSearch(schema,conditions,page,pageSize,mode);if(custom)return custom}
  if(corpusId==='dss'){const custom=buildDssSearch(schema,conditions,page,pageSize,mode,options?.dss?.morphologySource??'preferred',options?.dss?.corpusScope??'dss',options?.bookScope,options?.dssDocumentClass);if(custom)return custom}
  if(corpusId==='hittite'){const custom=buildHittiteSearch(schema,conditions,page,pageSize,mode,options?.hittiteMorphologySource??'selected',options?.hittiteLanguage??'Hit');if(custom)return custom}
  if(corpusId==='egyptian'){const custom=buildEgyptianSearch(schema,conditions,page,pageSize,mode);if(custom)return custom}
  if(corpusId==='mishnah'||corpusId==='targum'||corpusId==='sp'||corpusId==='syriac')return buildNewCorpusSearch(corpusId,conditions,page,pageSize,mode,options?.bookScope,corpusId==='targum'&&allRelations(schema).some(r=>r.name==='targum_search_context')?'targum_search_context':'word_context',allRelations(schema).some(r=>r.name==='sefaria_word_details'))
  const params:unknown[]=[]
  if(mode==='general'){
    const adapter=generalAdapter(schema,corpusId); if(!adapter)throw new Error('General word search is unavailable for this corpus schema')
    const condition=conditions[0], predicates=adapter.fields.map(field=>operatorSql(qi(field),hebrewScriptCorpora.has(corpusId)?{...condition,value:hebrewSearchKey(condition.value)}:condition,params,greekCorpora.has(corpusId)&&/(?:search|normalized)/i.test(field),condition.operator==='startsWith'&&/(?:search|normalized)/i.test(field)))
    const scope=options?.bookScope&&['bhs','lxx','nt'].includes(corpusId)?' AND book = ?':'',where=` WHERE (${predicates.join(' OR ')})${scope}`, relation=qi(adapter.relation.name)
    if(scope)params.push(options!.bookScope)
    return {relation:adapter.relation.name,fieldMap:{general:adapter.fields.join(', ')},dataSql:`SELECT * FROM ${relation}${where}${stableOrder(adapter.relation)} LIMIT ? OFFSET ?`,countSql:`SELECT COUNT(*) AS total FROM ${countRelation(corpusId,adapter.relation.name,adapter.fields)}${where}`,params,dataParams:[...params,pageSize,Math.max(0,page-1)*pageSize],description:`General word search across ${adapter.fields.join(', ')}`}
  }
  const def=corpusById(corpusId)!, unsupported=conditions.find(c=>(c.field==='lemma'&&!def.capabilities.lemma)||(c.field==='root'&&!def.capabilities.root)||(c.field==='meaning'&&!def.capabilities.glossSearch)||(c.field==='morphology'&&!def.capabilities.morphology))
  if(unsupported)throw Object.assign(new Error(corpusId==='classical_greek'&&unsupported.field==='lemma'?'Classical Greek does not contain lemma-level annotation. Searching normalized word forms is available instead.':`${def.label} does not support ${unsupported.field} search.`),{code:'unsupported_field',fallbackField:unsupported.field==='lemma'?'surface':undefined})
  const resolved=resolveSemanticRelation(schema,corpusId,conditions); if(!resolved)throw Object.assign(new Error('Selected search fields are not supported by this corpus schema'),{code:'unsupported_field'})
  const predicates=conditions.map(condition=>{const field=resolved.fieldMap[condition.field]!,normalized=corpusId==='bhs'&&condition.field==='lemma'?{...condition,value:hebrewLemmaSearchKey(condition.value)}:hebrewScriptCorpora.has(corpusId)&&['surface','normalizedSurface','lemma'].includes(condition.field)?{...condition,value:hebrewSearchKey(condition.value)}:condition;return operatorSql(qi(field),normalized,params,greekCorpora.has(corpusId)&&/(?:search|normalized)/i.test(field)&&(condition.field==='lemma'||condition.field==='surface'||condition.field==='normalizedSurface'),condition.operator==='startsWith'&&/(?:search|normalized)/i.test(field))})
  const scope=options?.bookScope&&['bhs','lxx','nt'].includes(corpusId)?'book = ?':'',where=[...predicates,...(scope?[scope]:[])].length?` WHERE ${[...predicates,...(scope?[scope]:[])].join(' AND ')}`:'', relation=qi(resolved.relation.name)
  if(scope)params.push(options!.bookScope)
  return {relation:resolved.relation.name,fieldMap:resolved.fieldMap,dataSql:`SELECT * FROM ${relation}${where}${stableOrder(resolved.relation)} LIMIT ? OFFSET ?`,countSql:`SELECT COUNT(*) AS total FROM ${countRelation(corpusId,resolved.relation.name,conditions.map(condition=>resolved.fieldMap[condition.field]!))}${where}`,params,dataParams:[...params,pageSize,Math.max(0,page-1)*pageSize],description:'Strict field search'}
}

// Pages must not depend on the query plan (which changes with index statistics): order by the row identity.
function stableOrder(relation:{columns:{name:string}[]}){
  const column=['id','word_id','token_id'].map(name=>relation.columns.find(item=>item.name.toLowerCase()===name)?.name).find(Boolean)
  return column?` ORDER BY ${qi(column)}`:''
}

// Classical Greek's token_context view joins every token to its passage, edition, work and author (all present: no orphans),
// so a filter on token columns alone counts the same rows from the tokens table without the four joins (2 s → ~0.1 s).
const GREEK_TOKEN_COLUMNS=new Set(['search_form','surface','normalized'])
function countRelation(corpusId:CorpusId,relation:string,fields:string[]){
  return corpusId==='classical_greek'&&relation==='token_context'&&fields.every(field=>GREEK_TOKEN_COLUMNS.has(field))?qi('tokens'):qi(relation)
}

async function hittiteSuggestions(dbPath:string,value:string):Promise<SearchSuggestion[]>{
  const exact=value.normalize('NFC'),longVowelFolded=exact.replaceAll('ā','a').replaceAll('ē','e').replaceAll('ī','i').replaceAll('ū','u').replaceAll('Ā','A').replaceAll('Ē','E').replaceAll('Ī','I').replaceAll('Ū','U'),letters=[...longVowelFolded].filter(char=>/\p{L}/u.test(char)).join(''),prefix=letters.slice(0,Math.min(3,letters.length))
  if(prefix.length<2)return []
  const result=await runReadonlyQuery(dbPath,{corpusId:'hittite',sql:'SELECT lemma, COUNT(DISTINCT word_id) AS distinct_words FROM morphology_analyses WHERE lemma LIKE ? OR lemma LIKE ? GROUP BY lemma ORDER BY distinct_words DESC LIMIT 12',params:[`%${exact.slice(0,3)}%`,`%${prefix}%`],maxRows:12})
  return result.rows.map(row=>({value:String(row.lemma),distinctWords:Number(row.distinct_words),note:'Possible TLH corpus spelling; not treated as an exact lemma match'}))
}

export async function executeSimpleSearch(dbPath:string,schema:DatabaseSchema,corpusId:CorpusId,conditions:SearchCondition[],page:number,pageSize:number,mode:'general'|'strict'='strict',options?:SearchBuildOptions):Promise<CorpusSearchResult>{
  try{
    if(corpusId==='cairo_geniza'||corpusId==='extra_biblical')return searchCollection(dbPath,corpusId,conditions,page,pageSize)
    if(corpusId==='bhs'&&options?.exactHebrewForm&&mode==='strict'&&conditions.length===1&&conditions[0].field==='surface'&&conditions[0].operator==='equals'){
      const condition=conditions[0],key=hebrewSearchKey(condition.value),wanted=hebrewVocalizedFormKey(condition.value),scope=options.bookScope,sql=`SELECT * FROM words INDEXED BY idx_words_surface_search WHERE surface_search = ?${scope?' AND book = ?':''} ORDER BY id LIMIT ? OFFSET ?`,params=scope?[key,scope]:[key],matched:Record<string,unknown>[]=[],started=Date.now()
      for(let offset=0;;offset+=500){const chunk=await runReadonlyQuery(dbPath,{corpusId,sql,params:[...params,500,offset],maxRows:500});matched.push(...chunk.rows.filter(row=>hebrewVocalizedFormKey(String(row.surface??''))===wanted));if(chunk.rows.length<500)break}
      const rows=matched.slice((Math.max(1,page)-1)*pageSize,Math.max(1,page)*pageSize)
      return {corpusId,total:matched.length,relation:'words',fieldMap:{surface:'surface_search + vowel-sensitive surface'},result:{queryId:randomUUID(),corpusId,columns:rows.length?Object.keys(rows[0]):[],rows,rowCount:rows.length,truncated:false,durationMs:Date.now()-started,sql,params},resultUnit:'tokens',searchDescription:'Indexed consonantal candidates, then exact vocalized surface comparison (cantillation and dagesh ignored)'}
    }
    if(corpusId==='bdb'&&conditions.length===1)return searchBdb(dbPath,conditions[0],page,pageSize)
    if(corpusId==='lxx' && conditions.length===1 && (conditions[0].field==='general'||conditions[0].field==='surface'||conditions[0].field==='lemma') && /[\u0590-\u05ff]/u.test(conditions[0].value)) {
      return await searchLxxHebrewCorrespondences(dbPath, conditions[0], page, pageSize, { bhsDatabasePath: options?.bhsDatabasePath, bookScope:options?.bookScope })
    }
    const scopeIsNarrow=corpusId==='oracc'&&Boolean(options?.oracc&&(options.oracc.projectIds.length||options.oracc.subprojectIds.length||options.oracc.languageCodes.length||options.oracc.periods.length))
    const assessment=assessSearch(corpusId,conditions,scopeIsNarrow);if(!assessment.allowed)throw new Error(`${assessment.risks[0].message} ${assessment.risks[0].suggestion}`)
    let searchOptions=options
    const meaning=conditions.find(condition=>condition.field==='meaning')
    if(corpusId==='oracc'&&meaning){const guidewords=await oraccGuidewords(dbPath);searchOptions={...options,meaningCandidates:guidewords.filter(value=>oraccMeaning(value)!==undefined&&matchesMeaning(value,meaning))}}
    // Classical Greek (33.6M tokens): "contains"/"ends with" cannot use an index and scanned every token through the joined view
    // (9–17 s). Match the distinct search forms in memory instead, then fetch the tokens of those forms through the index.
    const form=conditions.length===1&&corpusId==='classical_greek'&&['general','surface','normalizedSurface'].includes(conditions[0].field)&&['contains','endsWith'].includes(conditions[0].operator)?conditions[0]:undefined
    if(form){
      const needle=greekSearchKey(form.value),started=Date.now()
      const forms=needle?(await classicalGreekForms(dbPath)).filter(value=>form.operator==='contains'?value.includes(needle):value.endsWith(needle)):[]
      if(forms.length<=20000){
        const formsJson=JSON.stringify(forms),sql='SELECT * FROM token_context WHERE search_form IN (SELECT value FROM json_each(?)) LIMIT ? OFFSET ?'
        const rows=forms.length?(await runReadonlyQuery(dbPath,{corpusId,sql,params:[formsJson,pageSize,Math.max(0,page-1)*pageSize],maxRows:Math.min(pageSize,500)})).rows:[]
        const total=forms.length?Number((await runReadonlyQuery(dbPath,{corpusId,sql:'SELECT COUNT(*) AS total FROM tokens WHERE search_form IN (SELECT value FROM json_each(?))',params:[formsJson],maxRows:1})).rows[0]?.total??0):0
        return {corpusId,total,relation:'token_context',fieldMap:{[form.field]:'search_form'},result:{queryId:randomUUID(),corpusId,columns:rows.length?Object.keys(rows[0]):[],rows,rowCount:rows.length,truncated:false,durationMs:Date.now()-started,sql,params:[`${forms.length} forms`,pageSize]},resultUnit:'tokens',searchDescription:`${forms.length} distinct normalized forms ${form.operator==='contains'?'containing':'ending in'} "${needle}", then indexed token lookup`}
      }
    }
    const built=buildSimpleSearchSql(schema,corpusId,conditions,page,pageSize,mode,searchOptions)
    // The page and the total run side by side (each in its own worker) instead of one after the other.
    const counting=meaning?undefined:runReadonlyQuery(dbPath,{corpusId,sql:built.countSql,params:built.params,maxRows:1})
    counting?.catch(()=>undefined) // a failed page query below is reported; never leave this rejection unhandled
    const result=await runReadonlyQuery(dbPath,{corpusId,sql:built.dataSql,params:built.dataParams,maxRows:Math.min(pageSize,500)})
    const total=meaning&&result.rows[0]?.lexical_total!==undefined?Number(result.rows[0].lexical_total):Number((await (counting??runReadonlyQuery(dbPath,{corpusId,sql:built.countSql,params:built.params,maxRows:1}))).rows[0]?.total??0)
    const suggestions=corpusId==='hittite'&&total===0&&conditions.some(item=>item.field==='lemma')?await hittiteSuggestions(dbPath,conditions.find(item=>item.field==='lemma')!.value):undefined
    const ugariticInput=corpusId==='ugaritic'&&conditions.length===1?hebrewToUgariticSearchKey(conditions[0].value):undefined
    const syriacInput=corpusId==='syriac'&&conditions.length===1?hebrewToSyriacSearch(conditions[0].value,conditions[0].field):undefined
    const description=ugariticInput?`Hebrew input interpreted as Ugaritic transliteration: ${ugariticInput}. ${built.description}`:syriacInput?`Hebrew input interpreted as Syriac search: ${syriacInput.query}. ${built.description}`:built.description
    return {corpusId,result,total,relation:built.relation,fieldMap:built.fieldMap,searchDescription:description,suggestions,resultUnit:meaning?'lexical_entries':'tokens'}
  } catch(error){const typed=error as Error&{code?:'unsupported_field';fallbackField?:SearchType};return {corpusId,total:0,error:typed.message||'Search failed',errorCode:typed.code,fallbackField:typed.fallbackField}}
}
