import {compactMorphology} from './morphologyPresentation'
import {bhsMorphology,ntMorphology,oraccMorphology} from './structuredMorphology'
import {readerLemmaSearchValue} from './readerSearchValue'
import {readableTargumMorphology} from './targumMorphology'
import {readableHittiteMorphology} from './hittiteMorphology'
import {readableEgyptianMorphology} from './egyptianMorphology'
import {readableMorphology,readableStemFormative} from './readableMorphology'
import {readableLxxMorphology} from './lxxMorphology'
import {readableDssAnalysis} from './dssMorphology'
import {biblicalBookDisplayName} from './biblicalBooks'
import type { CorpusId, QueryResult } from './types'
import {oraccMeaning} from './oraccMeaning'
import {wordDetailForm} from './wordDetailForm'
import {documentBookTitle} from './documentReference'

export type ResearchColumnRole = 'word'|'script'|'meaning'|'lemma'|'morphology'|'reference'|'context'|'corpus'|'provenance'
export interface ResearchColumn { key:string; label:string; role:ResearchColumnRole }
export interface ResearchDetailItem { key:string; label:string; value:unknown }
export interface ResearchRow {
  values:Record<string,unknown>
  raw:Record<string,unknown>
  details:{ lexical:ResearchDetailItem[]; annotation:ResearchDetailItem[]; technical:ResearchDetailItem[] }
}
export interface ResearchResultPresentation { columns:ResearchColumn[]; rows:ResearchRow[] }

const missing='—'
const isPresent=(value:unknown)=>value!==null&&value!==undefined&&String(value).trim()!==''
const first=(row:Record<string,unknown>,...keys:string[])=>{for(const key of keys)if(isPresent(row[key]))return row[key];return undefined}
const values=(...items:unknown[])=>[...new Set(items.filter(isPresent).flatMap(item=>String(item).split(',')).map(item=>item.trim()).filter(Boolean))]
const joined=(separator:string,...items:unknown[])=>values(...items).join(separator)||undefined
const ref=(...items:unknown[])=>items.filter(isPresent).map(String).join(' ')
const chapterVerse=(row:Record<string,unknown>)=>isPresent(row.chapter)&&isPresent(row.verse)?`${row.chapter}:${row.verse}`:first(row,'citation','reference')
const label=(key:string)=>({
  word_id:'Word ID',id:'Row ID',analysis_id:'Analysis ID',word_occurrence_id:'Word occurrence ID',document_occurrence_id:'Document occurrence ID',occurrence_id:'Occurrence ID',annotation_source_id:'Annotation source ID',source_word_id:'Source word ID',source_word_node:'Source word node',tf_word_node:'Text-Fabric word node',
  surface:'Surface',form:'Form',written_form:'Written form',transcription:'Transcription',normalized:'Normalized form',normalized_form:'Normalized form',surface_normalized:'Normalized surface',lemma:'Lemma',source_lemma:'Source lemma',display_lemma:'Display lemma',lexeme:'Lexeme',lemma_form:'Lemma',lemma_id:'Lemma ID',part_of_speech:'POS',pos:'POS',pos_or_class:'POS / class',morphology:'Raw morphology',morphology_raw:'Raw morphology',parsing_code:'Parsing code',verbal_stem:'Verbal stem',verbal_form:'Verbal form',verbal_tense:'Verbal form',primary_annotation_source:'Primary analysis',annotation_source:'Annotation source',lexicon_source:'Lexicon source',morphology_source:'Morphology source',analyses_detail:'All analysis candidates',raw_json:'Raw JSON',raw_data_json:'Raw Data JSON'
} as Record<string,string>)[key]??key.replaceAll('_',' ').replace(/\b\w/g,letter=>letter.toUpperCase())

const technicalKey=(key:string)=>/(^id$|_id$|^word_id$|^analysis_id$|occurrence|source_word|tf_word|raw_json|raw_data_json|_detail$|^token_order$|^word_position$|^sentence_position$|^line_token_order$|^source_line$)/.test(key)
const annotationKey=(key:string)=>/(lemma|lexeme|root|part_of_speech|^pos$|morph|stem|tense|voice|mood|person|gender|number|case|state|degree|gloss|meaning|sense|annotation|source|language|qere|ketiv|selected|confidence|parsing_code|dulat|analysis)/.test(key)

function morphology(corpusId:CorpusId,row:Record<string,unknown>){
  if(corpusId==='targum')return readableTargumMorphology(first(row,'morphology','morphology_json'))||readableTargumMorphology(JSON.stringify({sp:first(row,'part_of_speech')}))
  if(corpusId==='lxx')return readableLxxMorphology(String(first(row,'morphology_raw','parsing_code')??''))||first(row,'part_of_speech')
  if(corpusId==='bhs')return bhsMorphology(row)||first(row,'part_of_speech')
  if(corpusId==='dss'||corpusId==='dss_extrabiblical')return readableDssAnalysis({...row,morphology_raw:first(row,'morphology_raw','morphology')})
  if(corpusId==='nt')return ntMorphology(row)
  if(corpusId==='hittite'){const raw=first(row,'morphology','morphology_raw','selected_morphology');if(raw!==undefined)return readableHittiteMorphology(raw)??raw}
  if(corpusId==='egyptian'){const raw=first(row,'morphology','morphology_raw');if(raw!==undefined)return readableEgyptianMorphology(raw)??raw}
  if(corpusId==='oracc')return oraccMorphology(row)||first(row,'pos')
  const raw=first(row,'morphology','morphology_raw','selected_morphology','raw_analysis','analysis_raw','parsing_code','pos_or_class','part_of_speech','pos')
  return raw===undefined?undefined:readableMorphology(raw)??raw
}


function reference(corpusId:CorpusId,row:Record<string,unknown>){
  if(corpusId==='cairo_geniza'||corpusId==='extra_biblical')return first(row,'reference','context_reference','document')
  if(corpusId==='bdb')return first(row,'canonical_source_entry_id')
  if(corpusId==='bhs'||corpusId==='lxx'||corpusId==='nt')return ref(biblicalBookDisplayName(corpusId,String(first(row,'book')??'')),chapterVerse(row))
  if(corpusId==='ugaritic'){const ktu=first(row,'ktu');return ref(ktu&&`KTU ${String(ktu).replace(/^KTU\s+/i,'')}`,joined(':',first(row,'column'),first(row,'line')))}
  if(corpusId==='dss'){const location=joined(':',first(row,'physical_unit'),first(row,'line')),position=first(row,'word_position');return ref(first(row,'document'),location&&isPresent(position)?`${location}.${position}`:location)}
  if(corpusId==='oracc')return ref(first(row,'oracc_id','designation'),first(row,'line','line_label'))
  if(corpusId==='cdli')return ref(first(row,'p_id','designation'),first(row,'line_label_raw'))
  if(corpusId==='hittite')return joined(' · ',first(row,'cth'),ref(first(row,'document','document_id'),first(row,'line')))
  if(corpusId==='mishnah')return first(row,'reference')
  if(['syriac','targum','sp'].includes(corpusId))return ref(documentBookTitle(first(row,'document'),first(row,'book')),chapterVerse(row))
  if(corpusId==='egyptian')return ref(first(row,'title','document','canonical_document_id'),first(row,'line_label')??(isPresent(row.sentence_position)?`§${row.sentence_position}`:undefined))
  if(corpusId==='classical_greek')return joined(' · ',first(row,'author'),first(row,'work_title','work'),first(row,'citation', 'reference'))
  return joined(' · ',first(row,'document','canonical_document_id'),first(row,'tla_sentence_id','sentence_id'),first(row,'line_label'))
}

function lexicalValues(corpusId:CorpusId,row:Record<string,unknown>){
  const word=first(row,'headword','surface','form','transliteration','written_form','g_cons','normalized_form')
  const meaning=corpusId==='ugaritic'?first(row,'gloss'):
    corpusId==='bdb'?first(row,'short_definition'):
    corpusId==='oracc'?oraccMeaning(row.sense,row.gw,row.gloss):
    corpusId==='hittite'?first(row,'german_gloss','lexical_gloss_de','gloss'):
    corpusId==='lxx'?first(row,'meaning','gloss','bol_gloss'):
    corpusId==='bhs'?first(row,'gloss'):
    corpusId==='dss'||corpusId==='dss_extrabiblical'?first(row,'meaning','thb_definition','strongs_definition','bdb_definition'):
    corpusId==='egyptian'?first(row,'gloss_en'):
    corpusId==='nt'?first(row,'english','gloss'):
    corpusId==='targum'||corpusId==='sp'||corpusId==='syriac'?first(row,'meaning','gloss'):undefined
  const rawLemma=corpusId==='sp'?first(row,'lemma_utf8','lemma'):first(row,'lemma','lexeme','lemma_form','cf','project_lemma')
  const lemma=typeof rawLemma==='string'?readerLemmaSearchValue(corpusId,rawLemma):rawLemma
  const context=row.context as {primaryText?:string}|undefined
  return {word:word??missing,meaning:meaning??missing,lemma:lemma??missing,morphology:compactMorphology(morphology(corpusId,row))??missing,reference:reference(corpusId,row)??missing,context:context?.primaryText??missing}
}

const extrasByCorpus:Record<CorpusId,Array<[string,string,string[]]>>={
  cairo_geniza:[],extra_biblical:[],
  lsj:[],
  bdb:[['language','Language',['language']],['pos','POS',['part_of_speech']],['sourceId','BDB source ID',['canonical_source_entry_id']]],
  bhs:[['pos','POS',['part_of_speech']],['qereKetiv','Qere / Ketiv',['qere','ketiv_hybrid']]],
  dss:[['pos','POS',['pos']],['analysis','Analysis',['primary_annotation_source']],['language','Language',['language']]],
  dss_extrabiblical:[],
  ugaritic:[['dulatLemma','DULAT lemma',['dulat_lemma']],['root','Root',['root']],['pos','POS',['pos']],['lexiconSource','Lexicon source',['lexicon_source']],['analysis','Annotation source',['morphology_source']]],
  oracc:[['collision','Normalization note',['normalization_note']],['normalization','Normalization',['norm','norm0']],['pos','POS',['pos','epos']],['project','Project',['project','subproject']],['language','Language',['language','language_code']],['period','Period',['period']]],
  cdli:[['unit','Search unit type',['unit_type']],['status','Parser status',['parser_status']],['period','Period',['period']],['provenience','Provenience',['provenience']],['genre','Genre',['genre']],['language','Language',['language']]],
  hittite:[['match','Match',['match_type']],['collision','Normalized lemma candidates',['normalized_lemma_candidates']],['pos','POS / class',['pos_or_class','part_of_speech','pos']],['language','Language',['effective_language','language']],['analysis','Annotation source',['annotation_source']]],
  lxx:[['pos','POS',['part_of_speech']],['source','Source',['source']]],
  nt:[['pos','POS',['part_of_speech']],['strong','Strong number',['strong_number']],['domain','Semantic domain',['semantic_domain','louw_nida']],['role','Syntactic / semantic role',['macula_role','parent_role']],['source','Source',['source']]],
  classical_greek:[['normalized','Normalized form',['normalized']],['work','Work',['work_title']],['author','Author',['author']],['source','Source corpus',['source_corpus']]],
  egyptian:[['pos','POS',['pos','pos_raw']],['period','Period / date',['date','period']],['translation','Sentence translation',['translation']],['source','Annotation source',['annotation_source','corpus']]]
  ,mishnah:[['normalized','Normalized form',['normalized']],['structure','Structural marker',['structural_markers']]],
  targum:[['pos','POS',['part_of_speech']],['root','Root',['root']],['source','Source node',['tf_word_node']]],
  aleppo:[['source','Source node',['tf_word_node']]],
  sp:[['pos','POS',['part_of_speech']],['language','Language',['language']],['source','Source node',['tf_word_node']]],
  syriac:[['pos','POS',['part_of_speech']],['source','Source node',['tf_word_node']]]
}

const SCRIPT_COLUMN:Partial<Record<CorpusId,{label:string;keys:string[]}>>={
  oracc:{label:'Cuneiform',keys:[]},ugaritic:{label:'Cuneiform',keys:['ugaritic_unicode']},hittite:{label:'Cuneiform',keys:['script_text']},egyptian:{label:'Hieroglyph',keys:['script_text']}
}

export function presentResearchResult(corpusId:CorpusId,result:Pick<QueryResult,'columns'|'rows'>):ResearchResultPresentation{
  const lexicalEntryResult=result.rows.some(row=>row.result_unit==='lexical_entry')
  if(lexicalEntryResult){
    const columns:ResearchColumn[]=[
      {key:'word',label:'Headword / Word',role:'word'},
      {key:'meaning',label:'Meaning',role:'meaning'},
      {key:'lemma',label:'Lemma',role:'lemma'},
      {key:'root',label:'Root',role:'corpus'},
      {key:'occurrences',label:'Occurrences',role:'reference'},
      {key:'source',label:'Source',role:'provenance'}
    ]
    if(corpusId==='lxx'||corpusId==='nt')columns.splice(columns.findIndex(c=>c.key==='source'),1)
    const rows=result.rows.map(raw=>{
      const valuesRow={word:first(raw,'headword')??missing,meaning:first(raw,'meaning')??missing,lemma:first(raw,'lemma')??missing,root:first(raw,'root')??missing,occurrences:first(raw,'occurrences')??0,source:first(raw,'lexical_source')??missing}
      const lexical:ResearchDetailItem[]=columns.map(column=>({key:column.key,label:column.label,value:valuesRow[column.key as keyof typeof valuesRow]}))
      const annotation=Object.entries(raw).filter(([key])=>(corpusId!=='targum'||key!=='language')&&(corpusId!=='sp'||key!=='lemma_utf8')).filter(([key,value])=>isPresent(value)&&!technicalKey(key)&&annotationKey(key)).map(([key,value])=>corpusId==='sp'&&key==='verbal_stem'&&readableStemFormative(value)?{key,label:'Stem formative',value:readableStemFormative(value)!.replace(/^stem formative /,'')}:{key,label:label(key),value:corpusId==='sp'&&key==='lemma'?readerLemmaSearchValue('sp',String(raw.lemma_utf8??value)):corpusId==='sp'&&key==='morphology'?(readableMorphology(value)??value):value})
      const technical=Object.entries(raw).filter(([key])=>corpusId!=='targum'||key!=='language').filter(([key,value])=>isPresent(value)&&(!annotationKey(key)||technicalKey(key)||(corpusId==='sp'&&key==='lemma_utf8'))).map(([key,value])=>corpusId==='sp'&&key==='verbal_stem'&&readableStemFormative(value)?{key,label:'Stem formative',value:readableStemFormative(value)!.replace(/^stem formative /,'')}:{key,label:label(key),value:corpusId==='sp'&&key==='lemma'?readerLemmaSearchValue('sp',String(raw.lemma_utf8??value)):corpusId==='sp'&&key==='morphology'?(readableMorphology(value)??value):value})
      return {values:valuesRow,raw,details:{lexical,annotation,technical}}
    })
    return {columns,rows}
  }
  const base:ResearchColumn[]=[{key:'word',label:'Word',role:'word'},{key:'meaning',label:'Meaning',role:'meaning'},{key:'lemma',label:'Lemma',role:'lemma'},{key:'morphology',label:'Morphology',role:'morphology'},{key:'reference',label:'Reference',role:'reference'},{key:'context',label:'Context',role:'context'}]
  const builtRows=result.rows.map(raw=>{
    const logicalCorpus=raw.__logicalCorpusId==='cdli'?'cdli':raw.__logicalCorpusId==='dss_extrabiblical'?'dss_extrabiblical':corpusId
    const lexical=lexicalValues(logicalCorpus,raw),valuesRow:Record<string,unknown>={...lexical}
    for(const [key,_label,keys] of extrasByCorpus[corpusId]){
      const value=key==='qereKetiv'?joined(' / ',...keys.map(k=>raw[k])):joined(' · ',...keys.map(k=>raw[k]))
      if(isPresent(value))valuesRow[key]=value
    }
    const pos=first(raw,'part_of_speech','pos','pos_or_class'),validPos=pos&&!['NA','unknown','?'].includes(String(pos))
    const lexicalDetails:ResearchDetailItem[]=[['word','Word',wordDetailForm(logicalCorpus,lexical.word)],['lemma','Lemma',lexical.lemma],...(validPos?[['pos','POS',pos]]:[]),['morphology','Morphology',lexical.morphology],['reference','Reference',lexical.reference],['meaning','Meaning',lexical.meaning]].map(([key,itemLabel,value])=>({key:String(key),label:String(itemLabel),value}))
    const annotation:ResearchDetailItem[]=Object.entries(raw).filter(([key])=>(corpusId!=='targum'||key!=='language')&&(corpusId!=='sp'||key!=='lemma_utf8')).filter(([key,value])=>key!=='context'&&!key.startsWith('context_')&&isPresent(value)&&!technicalKey(key)&&annotationKey(key)).map(([key,value])=>corpusId==='sp'&&key==='verbal_stem'&&readableStemFormative(value)?{key,label:'Stem formative',value:readableStemFormative(value)!.replace(/^stem formative /,'')}:{key,label:label(key),value:corpusId==='sp'&&key==='lemma'?readerLemmaSearchValue('sp',String(raw.lemma_utf8??value)):corpusId==='sp'&&key==='morphology'?(readableMorphology(value)??value):value})
    const technical:ResearchDetailItem[]=Object.entries(raw).filter(([key])=>(corpusId!=='targum'||key!=='language')&&(corpusId!=='sp'||key!=='lemma_utf8')).filter(([key,value])=>key!=='context'&&!key.startsWith('context_')&&isPresent(value)&&(!annotationKey(key)||technicalKey(key)||(corpusId==='sp'&&key==='lemma_utf8'))).map(([key,value])=>corpusId==='sp'&&key==='verbal_stem'&&readableStemFormative(value)?{key,label:'Stem formative',value:readableStemFormative(value)!.replace(/^stem formative /,'')}:{key,label:label(key),value:corpusId==='sp'&&key==='lemma'?readerLemmaSearchValue('sp',String(raw.lemma_utf8??value)):corpusId==='sp'&&key==='morphology'?(readableMorphology(value)??value):value})
    return {values:valuesRow,raw,details:{lexical:lexicalDetails,annotation,technical}}
  })
  const hidden:Partial<Record<CorpusId,string[]>>={lxx:['source'],nt:['source','strong','domain'],dss:['analysis','language'],sp:['source','language'],targum:['source'],syriac:['source'],ugaritic:['lexiconSource','dulatLemma','analysis'],classical_greek:['source'],cdli:['unit','status'],hittite:['match','pos','analysis']}
  const extras=extrasByCorpus[corpusId].filter(([key])=>!hidden[corpusId]?.includes(key)&&builtRows.some(row=>isPresent(row.values[key]))).map(([key,itemLabel])=>({key,label:itemLabel,role:(/source|analysis|lexicon/.test(key)?'provenance':'corpus') as ResearchColumnRole}))
  // Native script (Cuneiform / Hieroglyph) as the second column, between Word and Meaning, when any row has it.
  const script=SCRIPT_COLUMN[corpusId]
  if(script)for(const row of builtRows){const value=Array.isArray(row.raw.cuneiform)?(row.raw.cuneiform as Array<{text:string}>).map(sign=>sign.text||'⬚').join(''):first(row.raw,...script.keys);if(isPresent(value))row.values.script=value}
  const scriptColumns:ResearchColumn[]=script&&builtRows.some(row=>isPresent(row.values.script))?[{key:'script',label:script.label,role:'script'}]:[]
  return {columns:[base[0],...scriptColumns,...base.slice(1),...extras],rows:builtRows}
}

export const missingMeaningTooltip='No lexical gloss available in this corpus.'
