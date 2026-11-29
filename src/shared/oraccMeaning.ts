/** ORACC numeric zero guideword/sense placeholders are not lexical definitions.
 * Do not replace them with meanings from a similarly spelled (possibly proper-name) lemma. */
export function oraccMeaning(...values:unknown[]):string|undefined{
  for(const value of values){
    if(value==null)continue
    const text=String(value).trim()
    if(text&&!/^0+(?:\s*\/\s*0+)*$/.test(text))return text
  }
  return undefined
}
