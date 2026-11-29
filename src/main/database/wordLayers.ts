import Database from 'better-sqlite3'
import {openPooledReadonly} from './readonlyPool'
import type { BhsSuffix,DocumentReaderUnit,NtDiscourse,WordPointer } from '../../shared/types'

// Extra word data already in the corpus databases but not shown before: BHSA pronominal suffixes, and MACULA Greek discourse links
// (pronoun referents, implied subjects, semantic roles). Read-only, attached after the Reader page loads; any error leaves units unchanged.
function withDb(dbPath:string,units:DocumentReaderUnit[],run:(db:Database.Database)=>DocumentReaderUnit[]){
  try{return run(openPooledReadonly(dbPath))}catch(error){console.error('word layer unavailable',error);return units}
}
const tokenIds=(units:DocumentReaderUnit[])=>JSON.stringify([...new Set(units.flatMap(unit=>unit.tokens.map(token=>Number(token.id))).filter(Number.isSafeInteger))])
const known=(value:unknown)=>{const text=String(value??'').trim();return text&&text!=='NA'&&text!=='unknown'?text:undefined}

export function attachBhsSuffixes(dbPath:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  return withDb(dbPath,units,db=>{
    const rows=db.prepare(`SELECT id,pronominal_suffix_person p,pronominal_suffix_gender g,pronominal_suffix_number n FROM words WHERE id IN (SELECT value FROM json_each(?)) AND pronominal_suffix_person NOT IN ('','NA')`).all(tokenIds(units)) as Array<{id:number;p:string;g:string;n:string}>
    const byId=new Map(rows.map(row=>[row.id,{person:known(row.p),gender:known(row.g),number:known(row.n)} as BhsSuffix]))
    return units.map(unit=>({...unit,tokens:unit.tokens.map(token=>{const suffix=byId.get(Number(token.id));return suffix?{...token,bhsSuffix:suffix}:token})}))
  })
}

export function attachNtDiscourse(dbPath:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  return withDb(dbPath,units,db=>{
    const rows=db.prepare(`SELECT id,referent,subject_reference,semantic_frame,lexical_type FROM words WHERE id IN (SELECT value FROM json_each(?)) AND (referent<>'' OR subject_reference<>'' OR semantic_frame<>'' OR lexical_type NOT IN ('','common','proper'))`).all(tokenIds(units)) as Array<{id:number;referent:string|null;subject_reference:string|null;semantic_frame:string|null;lexical_type:string|null}>
    if(!rows.length)return units
    const split=(value:string|null)=>String(value??'').split(/[\s;]+/).filter(item=>/^n\d{11}$/.test(item)&&item!=='n00000000000')
    const frames=rows.map(row=>({row,roles:String(row.semantic_frame??'').split(/\s+/).filter(Boolean).map(part=>{const [role,ids]=part.split(':');return {role,ids:split(ids??'')}}).filter(item=>item.ids.length)}))
    const wanted=[...new Set(rows.flatMap(row=>[...split(row.referent),...split(row.subject_reference)]).concat(frames.flatMap(frame=>frame.roles.flatMap(role=>role.ids))))]
    const pointers=new Map<string,WordPointer>()
    if(wanted.length)for(const word of db.prepare(`SELECT id,source_word_id,surface_no_punctuation,surface,book,chapter,verse,verse_id,word_position FROM words WHERE source_word_id IN (SELECT value FROM json_each(?))`).all(JSON.stringify(wanted)) as Array<Record<string,unknown>>)
      pointers.set(String(word.source_word_id),{surface:String(word.surface_no_punctuation||word.surface),book:String(word.book),chapter:Number(word.chapter),verse:Number(word.verse),location:{corpusId:'nt',book:String(word.book),chapter:Number(word.chapter),verse:Number(word.verse),contextUnitId:word.verse_id as number,tokenId:word.id as number,tokenPosition:Number(word.word_position)}})
    const resolve=(ids:string[])=>ids.map(item=>pointers.get(item)).filter((item):item is WordPointer=>Boolean(item))
    const byId=new Map<number,NtDiscourse>()
    for(const {row,roles} of frames){
      const discourse:NtDiscourse={},referents=resolve(split(row.referent)),subject=resolve(split(row.subject_reference)),resolvedRoles=roles.map(item=>({role:item.role,words:resolve(item.ids)})).filter(item=>item.words.length)
      if(referents.length)discourse.referents=referents
      if(subject.length)discourse.subject=subject
      if(resolvedRoles.length)discourse.roles=resolvedRoles
      const type=String(row.lexical_type??'');if(type&&type!=='common'&&type!=='proper')discourse.pronounType=type
      if(Object.keys(discourse).length)byId.set(row.id,discourse)
    }
    return units.map(unit=>({...unit,tokens:unit.tokens.map(token=>{const discourse=byId.get(Number(token.id));return discourse?{...token,ntDiscourse:discourse}:token})}))
  })
}
