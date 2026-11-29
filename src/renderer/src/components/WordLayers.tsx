import type {BhsSuffix,DocumentLocation,NtDiscourse,UiLanguage,WordPointer} from '../../../shared/types'
import {parallelLabel} from '../../../shared/parallels'

// Word detail rows: BHSA pronominal suffix, and MACULA Greek discourse links (what a pronoun refers to, a verb's implied subject,
// its semantic roles). Each linked word opens at its place in the NT Reader.
type Pair=[string,string]
const PERSON:Record<string,Pair>={p1:['1인칭','1st person'],p2:['2인칭','2nd person'],p3:['3인칭','3rd person']}
const GENDER:Record<string,Pair>={m:['남성','masculine'],f:['여성','feminine']}
const NUMBER:Record<string,Pair>={sg:['단수','singular'],pl:['복수','plural'],du:['쌍수','dual']}
const ROLE:Record<string,Pair>={A0:['행위자','Agent'],A1:['대상','Patient'],A2:['기타 참여자','Other participant']}
const PRONOUN:Record<string,Pair>={personal:['인칭대명사','personal'],relative:['관계대명사','relative'],demonstrative:['지시대명사','demonstrative'],interrogative:['의문대명사','interrogative'],indefinite:['부정대명사','indefinite'],possessive:['소유대명사','possessive'],substantive:['명사적 용법','substantive']}
const pick=(table:Record<string,Pair>,value:string|undefined,_language:UiLanguage)=>value?(table[value]?.[1]??value):undefined

function Pointers({words,language,onNavigate}:{words:WordPointer[];language:UiLanguage;onNavigate(location:DocumentLocation):void}){
  return <>{words.map((word,index)=><span key={index}>{index>0&&', '}<button type="button" className="word-pointer" lang="grc" onClick={()=>onNavigate(word.location)}>{word.surface}</button><small className="word-pointer-ref"> {(()=>{try{return parallelLabel({corpusId:'nt',book:word.book,chapter:word.chapter,verse:word.verse},language)}catch{return `${word.book} ${word.chapter}:${word.verse}`}})()}</small></span>)}</>
}
export function BhsSuffixRow({suffix,language}:{suffix:BhsSuffix;language:UiLanguage}){
  const value=[pick(PERSON,suffix.person,language),pick(GENDER,suffix.gender,language),pick(NUMBER,suffix.number,language)].filter(Boolean).join(' ')
  return value?<div><dt>Pronominal suffix</dt><dd>{value}</dd></div>:null
}
export function NtDiscourseRows({discourse,language,onNavigate}:{discourse:NtDiscourse;language:UiLanguage;onNavigate(location:DocumentLocation):void}){
  return <>
    {discourse.pronounType&&<div><dt>Pronoun type</dt><dd>{pick(PRONOUN,discourse.pronounType,language)}</dd></div>}
    {discourse.referents&&<div><dt>Refers to</dt><dd><Pointers words={discourse.referents} language={language} onNavigate={onNavigate}/></dd></div>}
    {discourse.subject&&<div><dt>Hidden subject</dt><dd><Pointers words={discourse.subject} language={language} onNavigate={onNavigate}/></dd></div>}
    {discourse.roles?.map(item=><div key={item.role}><dt>{item.role in ROLE?`${pick(ROLE,item.role,language)} (${item.role})`:item.role}</dt><dd><Pointers words={item.words} language={language} onNavigate={onNavigate}/></dd></div>)}
  </>
}
