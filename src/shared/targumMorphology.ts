import {readableMorphology} from './readableMorphology'

/** Targum grammar may omit sp while retaining vs/nu/st. Lexical keys are not morphology. */
export function readableTargumMorphology(value:unknown):string|undefined{
  if(typeof value!=='string'||!value.trim().startsWith('{'))return readableMorphology(value)
  try{
    const parsed=JSON.parse(value)
    if(!parsed||Array.isArray(parsed)||typeof parsed!=='object')return undefined
    return readableMorphology(JSON.stringify({sp:'',...parsed}))
  }catch{return undefined}
}

type GrammarValue={field:string;code:string;label:string}
const grammar:Record<string,Record<string,string>>={
  sp:{subs:'noun',nmpr:'proper noun',verb:'verb',prep:'preposition',conj:'conjunction',pron:'pronoun',prps:'personal pronoun',prde:'demonstrative pronoun',prin:'interrogative pronoun',advb:'adverb',adjv:'adjective',art:'article',intj:'interjection',nega:'negative'},
  vs:Object.fromEntries(['G','D','C','Gt','Dt','DD','Ct','POT','PO','pe','pa','af'].map(code=>[code,`${code} stem`])),
  nu:{s:'singular',sg:'singular',pl:'plural',du:'dual'},
  gn:{m:'masculine',f:'feminine',c:'common'},
  st:{emphatic:'emphatic',emph:'emphatic',e:'emphatic',absolute:'absolute',abs:'absolute',a:'absolute',construct:'construct',cst:'construct',c:'construct','absolute or construct':'absolute or construct'},
  vt:{perf:'perfect',pf:'perfect',impf:'imperfect',if:'imperfect',ipf:'imperfect',impv:'imperative',imv:'imperative',imp:'imperative',infa:'infinitive absolute',infc:'infinitive construct',inf:'infinitive',ptca:'active participle',ptcp:'passive participle',ptc:'participle'},
  ps:{p1:'1st person',p2:'2nd person',p3:'3rd person',first:'1st person',second:'2nd person',third:'3rd person'},vo:{act:'active',pas:'passive',mid:'middle'},
}
const values:GrammarValue[]=Object.entries(grammar).flatMap(([field,codes])=>Object.entries(codes).map(([code,label])=>({field,code,label})))
/** Exact codes/labels take precedence: D must not match g_lex, and noun must not match pronoun. */
export function targumMorphologyMatches(value:string,operator:string):GrammarValue[]{
  const exactStem=grammar.vs[value.trim()]
  if(exactStem)return [{field:'vs',code:value.trim(),label:exactStem}]
  const query=value.trim().toLowerCase()
  if(!query)return []
  const exact=values.filter(item=>item.code.toLowerCase()===query||item.label.toLowerCase()===query)
  if(exact.length)return exact
  const match=(label:string)=>operator==='contains'?label.includes(query):operator==='startsWith'?label.startsWith(query):operator==='endsWith'?label.endsWith(query):label===query
  return values.filter(item=>match(item.label.toLowerCase()))
}
