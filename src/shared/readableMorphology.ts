// Morphology stored as a JSON object (ETCBC-style SP/Targum/Syriac `morphology_json`, AES Egyptian `morphology_raw`) is shown as a short
// readable string: "noun · masculine · singular · absolute" instead of {"sp":"subs","vt":"NA",…}. Anything that is not such JSON is returned unchanged.
const ETCBC:Record<string,Record<string,string>>={
  sp:{subs:'noun',verb:'verb',prep:'preposition',conj:'conjunction',art:'article',nmpr:'proper noun',advb:'adverb',adjv:'adjective',prps:'personal pronoun',prde:'demonstrative pronoun',prin:'interrogative pronoun',pron:'pronoun',intj:'interjection',nega:'negative',inrg:'interrogative'},
  vt:{perf:'perfect',pf:'perfect',impf:'imperfect',if:'imperfect',wayq:'wayyiqtol',impv:'imperative',imv:'imperative',infa:'infinitive absolute',infc:'infinitive construct',inf:'infinitive',ptca:'active participle',ptcp:'passive participle',ptc:'participle',ipf:'imperfect',imp:'imperative'},
  vo:{act:'active',pas:'passive',mid:'middle'},
  ps:{p1:'1st person',p2:'2nd person',p3:'3rd person',first:'1st person',second:'2nd person',third:'3rd person'},
  gn:{m:'masculine',f:'feminine',c:'common'},
  nu:{sg:'singular',s:'singular',pl:'plural',du:'dual'},
  st:{a:'absolute',abs:'absolute',c:'construct',cst:'construct',e:'emphatic',emph:'emphatic'},
}
const EMPTY=new Set(['','NA','unknown','absent','none','n/a'])
const ETCBC_ORDER=['sp','vs','vt','vo','ps','gn','nu','st']
/** g_vbs records written root-formation letters, not the linguistic vs stem.
 * In particular ]] is a zero formative, and must never be inferred as Qal. */
export function readableStemFormative(value:unknown):string|undefined{
  if(typeof value!=='string')return undefined
  const match=value.trim().match(/^\]([A-Z>]*)\]$/)
  if(!match)return undefined
  if(!match[1])return 'no written stem formative'
  const letters:Record<string,string>={H:'ה',N:'נ',T:'ת',W:'ו',C:'שׁ',F:'שׂ',S:'ס',X:'ח',Y:'צ','>':'א'}
  if([...match[1]].some(letter=>!letters[letter]))return `stem formative ${match[1]}`
  return `stem formative ${[...match[1]].map(letter=>letters[letter]).join('')}־`
}
export function readableMorphology(value:unknown):string|undefined{
  const text=typeof value==='string'?value.trim():value===undefined||value===null?'':String(value)
  if(!text.startsWith('{'))return readableStemFormative(text)||text||undefined
  let parsed:Record<string,unknown>
  try{parsed=JSON.parse(text) as Record<string,unknown>}catch{return text}
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))return text
  const val=(key:string)=>{const raw=parsed[key];return typeof raw==='string'&&!EMPTY.has(raw.trim())?raw.trim():undefined}
  let parts:string[]
  if('sp' in parsed||'g_vbs' in parsed){
    parts=ETCBC_ORDER.flatMap(key=>{const raw=val(key);if(!raw)return [];return [key==='vs'?(readableStemFormative(raw)??`${raw} stem`):ETCBC[key]?.[raw]??raw]})
    if(!val('vs')&&val('g_vbs'))parts.push(readableStemFormative(val('g_vbs'))??`stem formative ${val('g_vbs')}`)
    const suffix=['prs_ps','prs_gn','prs_nu'].map(key=>{const raw=val(key);return raw?ETCBC[key.slice(4)]?.[raw]??raw:undefined}).filter(Boolean)
    if(suffix.length)parts.push(`suffix ${suffix.join(' ')}`)
  }else parts=Object.values(parsed).filter((item):item is string=>typeof item==='string'&&!EMPTY.has(item.trim())).map(item=>item.replace(/_/g,' '))
  return parts.length?parts.join(' · '):undefined
}

/** Omit a repeated leading POS only when it already has its own detail row. */
export function morphologyWithoutPos(morphology:string|undefined,partOfSpeech:string|undefined):string|undefined{
  if(!morphology||!partOfSpeech)return morphology
  const fields=morphology.split(' · ')
  const labels=partOfSpeech.toLowerCase().split(/\s*[,;]\s*/u)
  if(!labels.includes(fields[0].trim().toLowerCase()))return morphology
  return fields.slice(1).join(' · ')||undefined
}
