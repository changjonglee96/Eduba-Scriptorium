import {ugariticSearchValue,ugariticGlob,oraccUgariticField} from './ugariticSearchKey'
import {randomUUID} from 'node:crypto'
import type {CorpusSearchResult,SearchCondition} from '../../shared/types'
import {runReadonlyQuery} from './readonlyExecutor'
import {buildUgariticSearch,operatorSql} from './simpleSearch'
import {inspectSchema} from './schemaInspector'
import {openPooledReadonly} from './readonlyPool'
import {enrichSearchContexts} from './contextReader'
import {compareUgariticCatalog,oraccTextsInUgaritCatalog} from './ugariticOracc'

// Ugarit search also covers the Ugaritic texts that only ORACC has (KTU 4.x, 6.x, three letters, seals): their words stay in the ORACC
// DB, are matched there, ordered with the Ugarit DB hits by KTU number, shaped like Ugarit rows and opening in the ORACC Reader within
// the Ugarit catalog. Search keys reconcile vowel-qualified aleph without deleting bare aleph or ayin.
const FIELDS:Record<string,string[]>={general:['w.form','w.norm','w.cf'],surface:['w.form'],normalizedSurface:['w.norm'],lemma:['w.cf'],reference:['t.designation']}

function predicate(condition:SearchCondition,field:string,params:unknown[]){
  if(field==='t.designation')return operatorSql("replace(t.designation,'KTU3 ','KTU ')",condition,params)
  const key=ugariticSearchValue(condition.value)
  if(!key.value.trim())return '0'
  const expression=oraccUgariticField(field)
  if(key.unknownAleph){params.push(ugariticGlob(key.value,condition.operator,true));return `${expression} GLOB ?`}
  return operatorSql(expression,{...condition,value:key.value},params)
}

type Hit={source:'ugaritic'|'oracc';id:number;ktu?:string;label:string;line:number;word:number}

/** A Ugarit search over both corpora: every hit of the Ugarit DB and of the ORACC-only Ugaritic texts is ordered in the Ugarit catalog
 *  order (KTU number, then line and word; ORACC texts without a KTU number last), and the requested page is filled from both. When
 *  ORACC adds nothing the Ugarit result is returned unchanged. Unsupported fields add nothing. */
export async function appendOraccUgaritic(found:CorpusSearchResult,ugariticPath:string,oraccPath:string,conditions:SearchCondition[],mode:'general'|'strict',page:number,pageSize:number,oraccTranslations?:string):Promise<CorpusSearchResult>{
  if(found.error||!found.result||found.resultUnit==='lexical_entries')return found
  const active=mode==='general'?[{...conditions[0],field:'general' as const}]:conditions
  if(!active.length||active.some(condition=>!FIELDS[condition.field]))return found
  const texts=oraccTextsInUgaritCatalog(ugariticPath,oraccPath)
  if(!texts.length)return found
  const params:unknown[]=[JSON.stringify(texts.map(item=>item.textId))]
  const where=active.map(condition=>`(${FIELDS[condition.field].map(field=>predicate(condition,field,params)).join(' OR ')})`).join(' AND ')
  const from=`words w INDEXED BY idx_words_text_id JOIN texts t ON t.id=w.text_id LEFT JOIN lines l ON l.id=w.line_id WHERE w.text_id IN (SELECT value FROM json_each(?)) AND ${where}`
  // All hit keys are read directly (the query workers cap a result at 5,000 rows); only the shown page is enriched.
  const oraccHits=openPooledReadonly(oraccPath).prepare(`SELECT w.id,t.designation,l.line_order,w.line_token_order FROM ${from}`).all(...params) as Array<Record<string,unknown>>
  if(!oraccHits.length)return found
  const built=buildUgariticSearch(inspectSchema('ugaritic',ugariticPath),conditions,1,1,mode)
  if(!built)return found
  const ugaritHits=openPooledReadonly(ugariticPath).prepare(built.countSql.replace('SELECT COUNT(*) AS total FROM matches','SELECT m.word_id,t.ktu,l.position,w.word_position FROM matches m JOIN words w ON w.id=m.word_id JOIN lines l ON l.id=w.line_id JOIN tablets t ON t.id=l.tablet_id')).all(...built.params) as Array<Record<string,unknown>>
  const ktuOf=(designation:string)=>designation.match(/KTU\s*3?\s*(\d+\.\d+[a-z]?)/i)?.[1]
  const hits:Hit[]=[
    ...ugaritHits.map(row=>({source:'ugaritic' as const,id:Number(row.word_id),ktu:String(row.ktu),label:String(row.ktu),line:Number(row.position),word:Number(row.word_position)})),
    ...oraccHits.map(row=>{const ktu=ktuOf(String(row.designation??''));return {source:'oracc' as const,id:Number(row.id),...(ktu?{ktu:`KTU ${ktu}`}:{}),label:ktu?`KTU ${ktu}`:String(row.designation??''),line:Number(row.line_order),word:Number(row.line_token_order)}})
  ].sort((a,b)=>compareUgariticCatalog(a,b)||a.line-b.line||a.word-b.word||a.id-b.id)
  const start=(Math.max(1,page)-1)*pageSize,slice=hits.slice(start,start+pageSize)
  const ugaritIds=slice.filter(hit=>hit.source==='ugaritic').map(hit=>hit.id),oraccIds=slice.filter(hit=>hit.source==='oracc').map(hit=>hit.id)
  const byKey=new Map<string,Record<string,unknown>>()
  if(ugaritIds.length){
    const sql=built.dataSql.replace('paged AS (SELECT word_id FROM matches ORDER BY word_id LIMIT ? OFFSET ?)','paged AS (SELECT value AS word_id FROM json_each(?))')
    const page=await runReadonlyQuery(ugariticPath,{corpusId:'ugaritic',sql,params:[...built.params,JSON.stringify(ugaritIds)],maxRows:pageSize})
    for(const row of (await enrichSearchContexts(ugariticPath,'ugaritic',page)).rows)byKey.set(`ugaritic:${row.word_id}`,row)
  }
  if(oraccIds.length){
    const fetched=await runReadonlyQuery(oraccPath,{corpusId:'oracc',sql:`SELECT w.id AS word_id,t.designation,l.label AS line,w.form,w.norm,w.cf,w.gw,w.sense,w.pos,w.morph FROM words w JOIN texts t ON t.id=w.text_id LEFT JOIN lines l ON l.id=w.line_id WHERE w.id IN (SELECT value FROM json_each(?))`,params:[JSON.stringify(oraccIds)],maxRows:pageSize})
    for(const row of (await enrichSearchContexts(oraccPath,'oracc',fetched,oraccTranslations)).rows){
      const context=row.context as {location?:Record<string,unknown>}|undefined
      byKey.set(`oracc:${row.word_id}`,{word_id:`oracc:${row.word_id}`,ktu:String(row.designation??'').replace(/^KTU3\s*/,'KTU '),column:null,line:row.line,surface:row.form,lemma:row.cf,root:null,pos:row.pos,morphology:row.morph,gloss:row.gw??row.sense,morphology_source:'ORACC',lexicon_source:'ORACC',
        ...Object.fromEntries(Object.entries(row).filter(([key])=>key.startsWith('context'))),
        ...(context?.location?{context:{...context,location:{...context.location,catalogCorpus:'ugaritic'}}}:{})})
    }
  }
  const rows=slice.flatMap(hit=>{const row=byKey.get(`${hit.source}:${hit.id}`);return row?[row]:[]})
  const columns=[...new Set([...found.result.columns,...rows.flatMap(row=>Object.keys(row))])]
  return {...found,total:hits.length,result:{...found.result,queryId:found.result.queryId??randomUUID(),columns,rows,rowCount:rows.length},searchDescription:`${found.searchDescription??''} Ordered by KTU number across the Ugarit DB and ${oraccHits.length} word(s) of ORACC Ugaritic texts listed in the Ugarit catalog.`.trim()}
}
