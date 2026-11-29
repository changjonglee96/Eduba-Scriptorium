type Analysis=Record<string,unknown>
const values:Record<string,string>={subs:'noun',verb:'verb',adjv:'adjective',ptcl:'particle',suff:'suffix',perf:'perfect',impf:'imperfect',impv:'imperative',infa:'infinitive absolute',infc:'infinitive construct',ptca:'active participle',ptcp:'passive participle',wayq:'wayyiqtol',wayy:'wayyiqtol',m:'masculine',f:'feminine',c:'common',b:'both genders',s:'singular',p:'plural',d:'dual','1':'1st person','2':'2nd person','3':'3rd person'}
const states:Record<string,string>={a:'absolute',c:'construct',e:'emphatic',d:'determined'}
Object.assign(values,{p1:'1st person',p2:'2nd person',p3:'3rd person',sg:'singular',pl:'plural',du:'dual'})
export function readableDssAnalysis(row:Analysis):string|undefined{
  const get=(key:string)=>{const value=String(row[key]??'').trim();return ['','NA','unknown'].includes(value)?undefined:value}
  const raw=get('morphology_raw'),stem=get('verbal_stem'),form=get('verbal_form'),pos=raw?.startsWith('v')?'verb':get('pos')
  const parts=[pos?values[pos]??pos:undefined,stem?stem[0].toUpperCase()+stem.slice(1):undefined,form?values[form]??form:undefined,...['person','gender','grammatical_number'].map(key=>{const value=get(key);return value?values[value]??value:undefined}),get('state')?states[get('state')!]??get('state'):undefined].filter(Boolean)
  if(!parts.length)return raw
  if(parts.length===1&&raw&&!raw.includes('X'))return raw==='np'?'proper noun':raw
  const suffix=raw?.match(/X([123])([mfcb])([spd])$/)
  if(suffix)parts.push('suffix: '+suffix.slice(1).map(value=>values[value]).join(' · '))
  else if(raw?.includes('X'))parts.push('source: '+raw)
  return parts.join(' · ')
}
export function readableDssMorphology(raw:string|undefined,json:unknown):string|undefined{
  if(typeof json!=='string')return raw
  try{const rows=JSON.parse(json);if(!Array.isArray(rows))return raw;const parts=[...new Set(rows.map(row=>readableDssAnalysis(row)).filter(Boolean))];return parts.length?parts.join(' / '):raw}catch{return raw}
}
