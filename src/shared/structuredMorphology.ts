import {readableNtMorphology} from './ntMorphology'
const usable=(value:unknown)=>value!=null&&!['','NA','unknown','none'].includes(String(value))?String(value):undefined
export function bhsMorphology(row:Record<string,unknown>):string|undefined{
 const parts=['verbal_stem','verbal_tense','person','gender','number'].map(key=>usable(row[key]))
 const state=usable(row.state);if(state)parts.push(({a:'absolute',c:'construct',e:'emphatic'} as Record<string,string>)[state]??state)
 const suffix=['pronominal_suffix_person','pronominal_suffix_gender','pronominal_suffix_number'].map(key=>usable(row[key])).filter(Boolean)
 return [...parts,...(suffix.length?['suffix: '+suffix.join(' · ')]:[])].filter(Boolean).join(' · ')||undefined
}
export function oraccMorphology(row:Record<string,unknown>):string|undefined{
 const parts=['stem','verb_form','tense','mood','voice','grammatical_case','person','gender','grammatical_number','state'].map(key=>usable(row[key])).filter(Boolean)
 // A raw MORPH string may encode additional affixes absent from structured fields.
 const raw=usable(row.morph??row.morphology_raw)
 return [...parts,...(raw&&raw!=='~'&&!parts.includes(raw)?[raw]:[])].join(' · ')||undefined
}
export function ntMorphology(row:Record<string,unknown>):string|undefined{
 const raw=row.raw_tsv_json??row.nt_morphology_json
 if(typeof raw==='string')return readableNtMorphology(String(row.morphology_raw??row.morphology??''),raw)
 return ['tense','voice','mood','person','grammatical_case','gender','grammatical_number','degree'].map(key=>usable(row[key])).filter(Boolean).join(' · ')||usable(row.morphology_raw??row.parsing_code)
}
