/** Macula's explicit grammatical fields take precedence over Robinson shorthand. */
export function readableNtMorphology(code:string|undefined,raw:unknown):string|undefined{
  if(typeof raw!=='string')return code
  let fields:Record<string,unknown>
  try{fields=JSON.parse(raw)}catch{return code}
  if(!fields||typeof fields!=='object'||Array.isArray(fields))return code
  const read=(key:string)=>typeof fields[key]==='string'?String(fields[key]).trim().replaceAll('_',' '):''
  const person:Record<string,string>={first:'1st person',second:'2nd person',third:'3rd person'}
  const tense=read('tense'),parts=[read('class'),tense?(code?.startsWith('V-2')?'second ':'')+tense:'',read('voice'),read('mood'),person[read('person')]??read('person'),read('case'),read('number'),read('gender'),read('degree')].filter(Boolean)
  return parts.length?parts.join(' · '):code
}
