import {MorphologyText} from './MorphologyText'
import type {UgariticAnalysis,UgariticMorpheme,UiLanguage} from '../../../shared/types'

// Word detail rows for the CUC morphological analysis of an Ugaritic word: review status (manual review only), part of speech and gender
// (DULAT), personal-name etymology, verb stem and the morpheme division with each morpheme's grammar.
type Pair=[ko:string,en:string]
const MORPHEME_TYPE:Record<string,Pair>={prefix:['접두사','Prefix'],stem_augment:['어간 확장','Stem augment'],lexical_core:['어휘핵','Lexical core'],ending:['어미','Ending'],enclitic:['접어','Enclitic'],pronominal_suffix:['대명접미사','Pronominal suffix']}
const STEM:Record<string,Pair>={G:['기본','basic'],Gpass:['기본 수동','basic passive'],Gt:['기본 재귀','basic reflexive'],D:['강화','intensive'],Dpass:['강화 수동','intensive passive'],Dt:['강화 재귀','intensive reflexive'],Š:['사역','causative'],Št:['사역 재귀','causative reflexive'],N:['N 어간','N-stem'],L:['L 어간','L-stem'],R:['R 어간','R-stem']}
const FORM:Record<string,Pair>={prefix_conjugation:['접두 활용','Prefix conjugation'],suffix_conjugation:['접미 활용','Suffix conjugation'],imperative:['명령법','Imperative'],infinitive:['부정사','Infinitive'],active_participle:['능동 분사','Active participle'],passive_participle:['수동 분사','Passive participle']}
const CASE:Record<string,Pair>={nom:['주격','nominative'],gen:['속격','genitive'],acc:['대격','accusative']}
const STATE:Record<string,Pair>={abs:['절대형','absolute'],cstr:['연계형','construct']}
const VOICE:Record<string,Pair>={active:['능동','active'],passive:['수동','passive']}
const PERSON:Record<string,Pair>={'1':['1인칭','1st person'],'2':['2인칭','2nd person'],'3':['3인칭','3rd person']}
const GENDER:Record<string,Pair>={m:['남성','masculine'],masculine:['남성','masculine'],f:['여성','feminine'],feminine:['여성','feminine'],c:['통성','common'],common:['통성','common']}
const NUMBER:Record<string,Pair>={sg:['단수','singular'],singular:['단수','singular'],pl:['복수','plural'],plural:['복수','plural'],du:['쌍수','dual'],dual:['쌍수','dual']}
const POS:Record<string,Pair>={'vb':['동사','verb'],'n.':['명사','noun'],'adj.':['형용사','adjective'],'adv.':['부사','adverb'],'prep.':['전치사','preposition'],'conj.':['접속사','conjunction'],'interj.':['감탄사','interjection'],'num.':['수사','numeral'],'PN':['인명','personal name'],'DN':['신명','divine name'],'GN':['지명','geographical name'],'TN':['지명','toponym'],'MN':['월 이름','month name'],'pron.':['대명사','pronoun'],'dem.':['지시사','demonstrative']}
const LEXICON_GENDER:Record<string,Pair>={'m.':['남성','masculine'],'f.':['여성','feminine'],'c.':['통성','common'],'m./f.':['남성/여성','masculine/feminine'],'f./m.':['여성/남성','feminine/masculine']}
const ETYMOLOGY:Record<string,Pair>={sem:['셈어','Semitic'],hurr:['후리어','Hurrian'],anat:['아나톨리아어','Anatolian'],hit:['히타이트어','Hittite'],akk:['아카드어','Akkadian'],unc:['불명','unknown'],etym:['어원','etymology']}

const MORPHEME_POS:Record<string,Pair>={verb:['동사','verb'],noun:['명사','noun'],adjective:['형용사','adjective'],adverb:['부사','adverb'],conjunction:['접속사','conjunction'],preposition:['전치사','preposition'],divine_name:['신명','divine name'],personal_name:['인명','personal name'],pronoun:['대명사','pronoun'],numeral:['수사','numeral'],particle:['불변화사','particle'],negation:['부정사','negation']}
const pick=(table:Record<string,Pair>,value:string|undefined,_language:UiLanguage)=>{if(!value)return undefined;const found=table[value];return found?found[1]:value}
const person=(item:{person?:string;gender?:string;number?:string},language:UiLanguage)=>[pick(PERSON,item.person,language),pick(GENDER,item.gender,language),pick(NUMBER,item.number,language)].filter(Boolean).join(' ')
const label=(_table:Record<string,Pair>,value:string,_language:UiLanguage)=>`${value}-stem`
function etymology(value:string,language:UiLanguage){
  const words=value.replace(/\?/g,' ? ').split(/\s+/).filter(Boolean),uncertain=words.includes('?')
  if(words.join(' ')==='etym unc')return pick(ETYMOLOGY,'unc',language)
  const names=words.filter(word=>word!=='?').map(word=>pick(ETYMOLOGY,word,language))
  return names.join(language==='ko'?' · ':' · ')+(uncertain?(' (uncertain)'):'')
}
function describe(morpheme:UgariticMorpheme,language:UiLanguage){
  const parts:string[]=[]
  // the morpheme's own part of speech, unless it merely repeats the morpheme type (e.g. pronominal_suffix)
  if(morpheme.pos&&morpheme.pos!==morpheme.type)parts.push(pick(MORPHEME_POS,morpheme.pos,language)!)
  if(morpheme.stem)parts.push(label(STEM,morpheme.stem,language))
  if(morpheme.form)parts.push(pick(FORM,morpheme.form,language)!)
  const who=person(morpheme,language);if(who)parts.push(who)
  if(morpheme.case)parts.push(pick(CASE,morpheme.case,language)!)
  if(morpheme.state)parts.push(pick(STATE,morpheme.state,language)!)
  if(morpheme.voice)parts.push(pick(VOICE,morpheme.voice,language)!)
  if(morpheme.suffix)parts.push(person(morpheme.suffix,language))
  return parts.filter(Boolean).join(' · ')
}

export function UgariticAnalysisDetail({analysis,language}:{analysis:UgariticAnalysis;language:UiLanguage}){
  const ko=false,core=analysis.morphemes.find(item=>item.type==='lexical_core')
  const stem=analysis.morphemes.find(item=>item.stem)?.stem
  const row=(title:string,value:string,className?:string)=><div className="ugaritic-analysis-row" key={title}><dt>{title}</dt><dd className={className}>{value}</dd></div>
  return <>
    {analysis.pos&&row('POS',pick(POS,analysis.pos,language)===analysis.pos?analysis.pos:`${pick(POS,analysis.pos,language)} (${analysis.pos})`)}
    {analysis.gender&&row(ko?'성':'Gender',pick(LEXICON_GENDER,analysis.gender,language)===analysis.gender?analysis.gender:`${pick(LEXICON_GENDER,analysis.gender,language)} (${analysis.gender})`)}
    {analysis.etymology&&row(ko?'고유명사 어원':'Name etymology',etymology(analysis.etymology,language)??analysis.etymology)}
    {core?.root&&row(ko?'어근':'Root',core.root)}
    {stem&&row(ko?'동사 어간':'Verb stem',label(STEM,stem,language))}
    <div className="ugaritic-analysis-row ugaritic-morphemes"><dt>{ko?'형태소 구성':'Morphemes'}</dt><dd>
      <ol>{analysis.morphemes.map((item,index)=><li key={index}><span className="ugaritic-morpheme-surface" dir="ltr">{item.surface}</span>{item.analysis&&item.analysis!==item.surface&&<span className="ugaritic-morpheme-analysis" dir="ltr" title="Lexeme form (CUC)">← {item.analysis}</span>}<span className="ugaritic-morpheme-type">{pick(MORPHEME_TYPE,item.type,language)}</span>{describe(item,language)&&<span className="ugaritic-morpheme-grammar">{<MorphologyText value={describe(item,language)}/>}</span>}</li>)}</ol>
      {analysis.others?<small>{ko?`다른 후보 분석 ${analysis.others}개`:`${analysis.others} other candidate analyses`}</small>:null}
    </dd></div>
  </>
}

/** DULAT entry and analysis: a separate block under the word detail list, divided from it by a rule. */
export function UgariticDulatSection({analysis,meaning}:{analysis:UgariticAnalysis;meaning?:string}){
  const same=(a?:string,b?:string)=>!a||!b||a.trim().toLowerCase()===b.trim().toLowerCase()
  const pos=analysis.dulatPos&&!same(analysis.dulatPos,analysis.pos)?analysis.dulatPos:undefined,gloss=analysis.dulatGloss&&!same(analysis.dulatGloss,meaning)?analysis.dulatGloss:undefined
  if(!analysis.dulat&&!analysis.dulatAnalysis&&!pos&&!gloss)return null
  const head=analysis.dulat&&[analysis.dulat.lemma,analysis.dulat.homonym&&`(${analysis.dulat.homonym})`].filter(Boolean).join(' '),entry=analysis.dulat&&[head,analysis.dulat.page&&`p. ${analysis.dulat.page}`].filter(Boolean).join(' · ')
  return <section className="ugaritic-dulat"><h4>DULAT</h4><dl>
    {entry&&<div><dt>Entry</dt><dd>{entry}</dd></div>}
    {analysis.dulatAnalysis&&<div><dt>Analysis</dt><dd dir="ltr">{analysis.dulatAnalysis}</dd></div>}
    {pos&&<div><dt>POS</dt><dd>{pos}</dd></div>}
    {gloss&&<div><dt>Gloss</dt><dd>{gloss}</dd></div>}
  </dl></section>
}
