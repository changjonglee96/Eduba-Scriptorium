// MAM apparatus sigla. The list lives in the Aleppo DB (`sigla` table, written by scripts/build-aleppo-sqlite.py) and reaches the
// renderer as DocumentReaderData.aleppoSigla; the apparatus text is shown verbatim and only these sigla become clickable.
export type ApparatusSiglum=readonly [siglum:string,meaning:string]

export type ApparatusSegment={text:string;siglum?:string;meaning?:string}

const escape=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const quoteless=(value:string)=>value.replace(/["״]/g,'"')
type Matcher={meanings:Map<string,{siglum:string;meaning:string}>;pattern:RegExp}
const matchers=new WeakMap<ReadonlyArray<ApparatusSiglum>,Matcher>()
function matcher(sigla:ReadonlyArray<ApparatusSiglum>):Matcher{
  let found=matchers.get(sigla)
  if(found)return found
  const meanings=new Map(sigla.map(([siglum,meaning])=>[quoteless(siglum),{siglum,meaning}]))
  // Longest first so ל1 wins over ל, שיטת-א over א, א(ס) over א. Gershayim may be typed as ״ or ".
  const alternatives=[...sigla].sort((a,b)=>b[0].length-a[0].length).map(([siglum])=>escape(siglum).replace(/["״]/g,'["״]'))
  // A siglum stands alone: not inside a Hebrew word (letters, points, quotes, digits). A one-letter prefix (ו ב ל כ מ: and/in/to/like/from)
  // may precede a multi-letter siglum (ומג"ה, בדפוסים, לשיטת-ל); the prefix stays plain text.
  const pattern=new RegExp(`(?<![\\u05D0-\\u05EA\\u0591-\\u05C7"״'׳\\w])([ובלכמ](?=[\\u05D0-\\u05EA][\\u05D0-\\u05EA"״]))?(${alternatives.join('|')||'(?!)'})(?![\\u05D0-\\u05EA\\u0591-\\u05C7"״'׳\\w])`,'gu')
  found={meanings,pattern};matchers.set(sigla,found);return found
}

/** Splits apparatus text into plain and siglum segments without changing a single character. */
export function splitApparatusSigla(text:string,sigla:ReadonlyArray<ApparatusSiglum>):ApparatusSegment[]{
  const {meanings,pattern}=matcher(sigla),segments:ApparatusSegment[]=[];let last=0
  for(const match of text.matchAll(pattern)){
    const prefix=match[1]??'',siglum=match[2],start=match.index!+prefix.length,entry=meanings.get(quoteless(siglum))
    if(!entry||(prefix&&siglum.length<2)||quoteless(siglum)==='מ"ש')continue
    // A one-letter siglum (א ל ק ש ב) counts only where a witness list uses it: right after =, or followed by = , ! ? ; [ ( or a -suffix
    // (א-כתיב), a reading <…>, a comment (…) or ו…, or closing a list before │ / the end; after a comma the previous item must be a siglum. This keeps verse references (יד,ב;), "the letter ב" (באות ב) and ב-BHQ ("in BHQ") as plain text.
    if(siglum.length===1){const after=text.slice(match.index!+match[0].length),before=text.slice(0,start)
      const previous=/(?:^|[\s(])([\u05D0-\u05EA]{1,3}),$/u.exec(before)?.[1]
      // and before a comma the next list item must look like a siglum too (ב,יג / ב,ז are chapter-verse references)
      const next=/^,\s*([^\s,=│;:.()[\]!?]+)/u.exec(after)?.[1]
      if(next!==undefined&&!meanings.has(quoteless(next))&&!/^[\u05D0-\u05EA]{1,4}\d|^[\u05D0-\u05EA]-/u.test(next))continue
      if(/-$/u.test(before)||!/=$/u.test(before)&&!/^([=,!?;[(]|-[\u05D0-\u05EA]|\s+[(<ו]|\s*│|\s*$)/u.test(after)||previous!==undefined&&!meanings.has(previous)||/אות\s$/u.test(before))continue}
    if(start>last)segments.push({text:text.slice(last,start)})
    segments.push({text:siglum,siglum:entry.siglum,meaning:entry.meaning})
    last=start+siglum.length
  }
  if(last<text.length)segments.push({text:text.slice(last)})
  return segments
}
