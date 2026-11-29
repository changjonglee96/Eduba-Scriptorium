import type {SearchCondition} from '../../shared/types'

export function hebrewUgariticKey(value:string):string|undefined{
  const source=value.normalize('NFD').replace(/\p{M}/gu,'').normalize('NFC')
  if(!source||!/^[\u05d0-\u05ea]+$/u.test(source))return undefined
  const map:Record<string,string>={א:'ʾ',ב:'b',ג:'g',ד:'d',ה:'h',ו:'w',ז:'z',ח:'ḥ',ט:'ṭ',י:'y',כ:'k',ך:'k',ל:'l',מ:'m',ם:'m',נ:'n',ן:'n',ס:'s',ע:'ʿ',פ:'p',ף:'p',צ:'ṣ',ץ:'ṣ',ק:'q',ר:'r',ש:'š',ת:'t'}
  return [...source].map(char=>map[char]).join('')
}

/** Preserve consonants: only a vowel-qualified aleph is written a/i/u in CUC. */
export function ugariticSearchValue(value:string,root=false){
  const key=(hebrewUgariticKey(value)??value.normalize('NFC')).replace(/ˤ/g,'ʿ').replace(/ʔ/g,'ʾ')
  if(root){
    const consonants=key.replace(/ʾ/g,'ʔ')
    return {value:consonants.includes('-')?consonants:[...consonants].join('-'),unknownAleph:false}
  }
  const surface=key.replace(/ʾ(?=[aiu])/g,'')
  return {value:surface,unknownAleph:surface.includes('ʾ')}
}

/** ORACC is restricted to its small Ugaritic catalog before these expressions run. */
export function oraccUgariticField(field:string){
  return `replace(replace(replace(replace(replace(${field},'ˤ','ʿ'),'ʔ','ʾ'),'ʾa','a'),'ʾi','i'),'ʾu','u')`
}

export function ugariticGlob(value:string,operator:SearchCondition['operator'],oracc=false){
  // Literal input must not become SQL/GLOB wildcards. Only unknown aleph expands.
  const pattern=[...value].map(char=>char==='ʾ'?(oracc?'[aiuʾ]':'[aiu]'):char==='*'?'[*]':char==='?'?'[?]':char==='['?'[[]':char).join('')
  return operator==='contains'?`*${pattern}*`:operator==='startsWith'?`${pattern}*`:operator==='endsWith'?`*${pattern}`:pattern
}

export function shortUgariticSignSearch(condition:SearchCondition){
  return ['general','surface','normalizedSurface','lemma','root'].includes(condition.field)&&
    /[ʾʔʿˤאעaiu]/u.test(condition.value)&&/^[\p{L}\p{M}]+$/u.test(condition.value.trim())
}
