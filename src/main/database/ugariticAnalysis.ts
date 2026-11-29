import {openPooledReadonly} from './readonlyPool'
import type { DocumentReaderUnit,UgariticAnalysis,UgariticMorpheme } from '../../shared/types'

// Ugaritic (CUC) Reader: the best morphological analysis of each word (lowest candidate rank; manual review wins) with its morpheme
// division and grammar, plus the DULAT part of speech/gender and the onomastic etymology of the lexical core. Any DB error leaves units unchanged.
const blank=(value:unknown)=>{const text=String(value??'').trim();return text||undefined}
// CUC notation (lexicon_and_grammar/Tagging conventions): "(x" = a lexeme sign absent from the word, "&x" = a sign in the word but not
// in the lexeme, "(I)" homonym, !…! prefix, ]…] stem augment, [ verb, / noun, = plural, ~ / + clitic, ":d" ":pass" stem/voice tags.
// The SQLite surface_segment is unreliable (5,078 analyses put the whole word on the lexical core, "(š&ṯ" kept its markup), so each
// morpheme's letters are read from its analysis segment: the surface keeps "&x" and drops "(x"; the lexeme form keeps "(x" and drops "&x".
const HOMONYM=/\((?:I|II|III|IV|V|VI|VII|VIII|IX|X)\)/g,MARKUP=/[!\]\[/=~+]|:[a-z]+/g
const cucLetters=(segment:string)=>segment.replace(HOMONYM,'').replace(MARKUP,'').replace(/ˤ/g,'ʿ')
export const cucSurface=(segment:string)=>cucLetters(segment).replace(/\(./gu,'').replace(/&/g,'')
export const cucLexemeForm=(segment:string)=>cucLetters(segment).replace(/&./gu,'').replace(/[&(]/g,'')
/** The lexical core's segment may run on into the ending ("ṯb[n" with the ending "n" listed separately): it ends at its last [ or /. */
export const cucCoreSegment=(segment:string)=>segment.replace(/^(.*[[/])[^[/]*$/u,'$1')
/** Comparison keys for the lexeme a CUC analysis names: the core letters (stem augments kept, so both notations of the same verb
 *  agree: "!t!](n]t]pl[" and "!t!(ntpl[" → "ntpl"), all lexeme letters of the word, and the homonym number when one is written. */
export const cucLexeme=(raw:string)=>{
  const core=raw.replace(/^!+[^!]*!+/u,'').replace(/^!!/u,'').split(/[+~ ]/u)[0].replace(/^([^/[]*[/[]).*$/u,'$1')
  const homonym=core.match(HOMONYM)?.[0]
  return {core:cucLexemeForm(core).replace(/[()]/g,''),word:cucLexemeForm(raw.split(' ')[0]).replace(/[()]/g,''),homonym}
}
/** Same lexeme: no conflicting homonym number, and the same core, or the same letters for the whole word with one core ending the
 *  other (one notation marks the verbal prefix: "!y!pq[" / "ypq["; "!t!mt[" verb / "tm/t" noun do not match). */
export const sameCucLexeme=(a:string,b:string)=>{
  const x=cucLexeme(a),y=cucLexeme(b)
  if(x.homonym&&y.homonym&&x.homonym!==y.homonym)return false
  return Boolean(x.core&&x.core===y.core)||Boolean(x.word&&x.word===y.word&&x.core&&y.core&&(x.core.endsWith(y.core)||y.core.endsWith(x.core)))
}
/** A reviewed "analysis" that is only the word, with no CUC markup, leaves the word unanalysed. */
const UNANALYSED=/^[^!/[\]+~(&]+$/u
export function attachUgariticAnalysis(dbPath:string,units:DocumentReaderUnit[]):DocumentReaderUnit[]{
  try{
    const db=openPooledReadonly(dbPath)
    const ids=JSON.stringify([...new Set(units.flatMap(unit=>unit.tokens.map(token=>Number(token.id))).filter(Number.isSafeInteger))])
    const analyses=db.prepare(`SELECT id,word_id,review_status,analysis_raw,dulat_raw,pos_raw,gloss_raw FROM preferred_morphology WHERE word_id IN (SELECT value FROM json_each(?)) ORDER BY word_id,candidate_rank,id`).all(ids) as Array<{id:number;word_id:number;review_status:string|null;analysis_raw:string|null;dulat_raw:string|null;pos_raw:string|null;gloss_raw:string|null}>
    const best=new Map<number,{id:number;reviewed:boolean;raw:string;dulatRaw?:string;posRaw?:string;glossRaw?:string;dulatFrom?:number}>(),count=new Map<number,number>()
    for(const row of analyses){count.set(row.word_id,(count.get(row.word_id)??0)+1);if(!best.has(row.word_id))best.set(row.word_id,{id:row.id,reviewed:row.review_status==='manual_reviewed',raw:String(row.analysis_raw??''),posRaw:blank(row.pos_raw),glossRaw:blank(row.gloss_raw),dulatRaw:blank(row.dulat_raw)===undefined||/^[?\s]+$/.test(row.dulat_raw??'')?undefined:blank(row.dulat_raw)})}
    // Nine reviewed CUC files (KTU 1.14, 2.10-2.16, 2.38) carry the morphology only. Their DULAT entry, speech and gloss are taken from
    // the automatic analysis of the same word when it gives the same parse or the same lexeme (or when the reviewed file only repeats
    // the word without analysing it); otherwise none is shown.
    const bare=[...best.entries()].filter(([,item])=>item.reviewed&&!item.dulatRaw).map(([wordId])=>wordId)
    if(bare.length){
      const autos=db.prepare(`SELECT ma.id,ma.word_id,ma.analysis_raw,ma.dulat_raw,ma.pos_raw,ma.gloss_raw FROM morphology_analyses ma JOIN annotation_sources src ON src.id=ma.annotation_source_id
        WHERE src.layer='auto' AND ma.word_id IN (SELECT value FROM json_each(?)) AND TRIM(COALESCE(ma.dulat_raw,'')) NOT IN ('','?') ORDER BY ma.word_id,ma.candidate_rank,ma.id`).all(JSON.stringify(bare)) as Array<{id:number;word_id:number;analysis_raw:string|null;dulat_raw:string;pos_raw:string|null;gloss_raw:string|null}>
      const byWord=new Map<number,typeof autos>()
      for(const row of autos){const list=byWord.get(row.word_id)??[];list.push(row);byWord.set(row.word_id,list)}
      for(const wordId of bare){
        const item=best.get(wordId)!,candidates=byWord.get(wordId)??[]
        const match=candidates.find(row=>row.analysis_raw===item.raw)??(UNANALYSED.test(item.raw.trim())?candidates[0]:candidates.find(row=>sameCucLexeme(item.raw,String(row.analysis_raw??''))))
        if(match)Object.assign(item,{dulatRaw:blank(match.dulat_raw),posRaw:item.posRaw??blank(match.pos_raw),glossRaw:item.glossRaw??blank(match.gloss_raw),dulatFrom:match.id})
      }
    }
    const analysisIds=JSON.stringify([...best.values()].flatMap(item=>item.dulatFrom?[item.id,item.dulatFrom]:[item.id]))
    const rows=db.prepare(`SELECT m.id,m.analysis_id,m.morpheme_position,m.morpheme_type,m.surface_segment,m.analysis_segment,m.lemma,m.root,m.part_of_speech,m.verb_stem,m.verb_form,m.person,m.gender,m.grammatical_number,m.grammatical_case,m.state,m.voice,m.suffix_person,m.suffix_gender,m.suffix_number,m.gloss,
        (SELECT lx.part_of_speech||char(31)||COALESCE(lx.gender,'')||char(31)||COALESCE(lx.onomastic_etymology,'')||char(31)||COALESCE(lx.dulat_lemma,'')||char(31)||COALESCE(lx.homonym,'')||char(31)||COALESCE(lx.dulat_page,'') FROM morpheme_lexicon_links ml JOIN lexicon lx ON lx.id=ml.lexicon_id WHERE ml.morpheme_id=m.id ORDER BY ml.link_confidence DESC,lx.id LIMIT 1) lex
      FROM morphemes m WHERE m.analysis_id IN (SELECT value FROM json_each(?)) ORDER BY m.analysis_id,m.morpheme_position`).all(analysisIds) as Array<Record<string,unknown>>
    const byAnalysis=new Map<number,{morphemes:UgariticMorpheme[];stored:string[];lex?:string[]}>()
    for(const row of rows){
      const entry=byAnalysis.get(Number(row.analysis_id))??{morphemes:[],stored:[]};byAnalysis.set(Number(row.analysis_id),entry)
      const suffix={person:blank(row.suffix_person),gender:blank(row.suffix_gender),number:blank(row.suffix_number)}
      const raw=String(row.analysis_segment??''),segment=row.morpheme_type==='lexical_core'?cucCoreSegment(raw):raw,lexemeForm=cucLexemeForm(segment)
      const morpheme:UgariticMorpheme={type:String(row.morpheme_type),surface:segment?cucSurface(segment):String(row.surface_segment??''),analysis:lexemeForm||undefined,lemma:blank(row.lemma),root:blank(row.root),pos:blank(row.part_of_speech),stem:blank(row.verb_stem),form:blank(row.verb_form),person:blank(row.person),gender:blank(row.gender),number:blank(row.grammatical_number),case:blank(row.grammatical_case),state:blank(row.state),voice:blank(row.voice),...(suffix.person||suffix.gender||suffix.number?{suffix}:{}),gloss:blank(row.gloss)}
      for(const key of Object.keys(morpheme) as Array<keyof UgariticMorpheme>)if(morpheme[key]===undefined)delete morpheme[key]
      entry.morphemes.push(morpheme);entry.stored.push(String(row.surface_segment??''))
      if(row.morpheme_type==='lexical_core'&&row.lex&&!entry.lex)entry.lex=String(row.lex).split('\u001f')
    }
    return units.map(unit=>({...unit,tokens:unit.tokens.map(token=>{
      const chosen=best.get(Number(token.id)),entry=chosen&&byAnalysis.get(chosen.id)
      if(!chosen||!entry?.morphemes.length)return token
      // the notation-derived letters spell the word in 97.5% of analyses; otherwise fall back to the stored segments when those do
      const word=String(token.surface??'').replace(/ˤ/g,'ʿ'),spelled=(parts:string[])=>parts.join('').replace(/ˤ/g,'ʿ')===word
      if(!spelled(entry.morphemes.map(item=>item.surface))&&spelled(entry.stored))entry.morphemes.forEach((item,index)=>{item.surface=entry.stored[index]})
      const [pos,gender,etymology,dulatLemma,homonym,page]=entry.lex??(chosen.dulatFrom?byAnalysis.get(chosen.dulatFrom)?.lex:undefined)??[]
      const analysis:UgariticAnalysis={...(chosen.reviewed?{reviewed:1 as const}:{}),...((count.get(Number(token.id))??1)>1?{others:(count.get(Number(token.id))??1)-1}:{}),...(blank(pos)?{pos:blank(pos)}:{}),...(blank(gender)?{gender:blank(gender)}:{}),...(blank(etymology)?{etymology:blank(etymology)}:{}),...(chosen.dulatRaw?{dulatAnalysis:chosen.dulatRaw}:{}),...(chosen.posRaw?{dulatPos:chosen.posRaw}:{}),...(chosen.glossRaw?{dulatGloss:chosen.glossRaw}:{}),...(blank(dulatLemma)||blank(page)?{dulat:{lemma:blank(dulatLemma),homonym:blank(homonym),page:blank(page)}}:{}),morphemes:entry.morphemes}
      return {...token,ugAnalysis:analysis}
    })}))
  }catch(error){console.error('Ugaritic analysis unavailable',error);return units}
}
