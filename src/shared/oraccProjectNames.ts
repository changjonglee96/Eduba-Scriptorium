import names from './oraccProjectNames.json'
/** Display-only official Oracc names; database IDs and project paths stay stable.
 * Source: https://oracc.museum.upenn.edu/projectlist.html and the corpus project_name metadata.
 */
export function oraccProjectLabel(code:unknown){const key=String(code??'');const name=(names as Record<string,string>)[key.toLowerCase()];return name?`${name} (${key})`:key}
export function oraccPackageLabel(project:unknown,code:unknown,name?:unknown){
  const key=String(code??project??''),raw=String(name??'').trim(),prefix=String(project??'')+'/'
  const title=raw.toLowerCase().startsWith(prefix.toLowerCase())?raw.slice(prefix.length):raw
  return title&&title!==key?`${title} (${key})`:oraccProjectLabel(key)
}

export const oraccProjectCodesForName=(query:string)=>Object.entries(names).filter(([,name])=>name.toLocaleLowerCase().includes(query.toLocaleLowerCase())).map(([code])=>code)
