/** Group source shelfmarks/inscription IDs by their prefix, without inventing topics. */
export function collectionFolderName(name:string):string{
  return name.match(/^[^0-9]+/)?.[0].trim()||name.trim()||'Other'
}

/** Geniza library folder = the repository part of the shelfmark ("AIU VII.D.12" → "AIU", "Moss. I,A.2" → "Moss.", "T-S 12.34" → "T-S").
 * Series and sub-series stay inside that folder; they are not folders of their own. */
export function pgpFolderName(shelfmark:string):string{
  const first=shelfmark.trim().split(/\s+/)[0]?.replace(/[,;:]+$/,'')
  return first&&/\p{L}/u.test(first)?first:'Other'
}

/** Source text determines direction; inserted note text must not flip the paragraph. */
export function collectionDirection(text:string,language:unknown):'rtl'|'ltr'{
  for(const char of text){if(/[\p{Script=Hebrew}\p{Script=Arabic}]/u.test(char))return 'rtl';if(/\p{L}/u.test(char))return 'ltr'}
  return language==='grc'?'ltr':'rtl'
}

/** Source-only page/column headings, never an arbitrary English sentence. */
export function pgpSectionLabel(line:string):string|undefined{
  const raw=line.replace(/[\u00a0\u202f]/gu,' ').trim()
  const address=raw.match(/^(Address|Text)\s*\(([^()]*)\)$/i)
  if(address&&/\b(recto|verso)\b/i.test(address[2])&&!/\b(?:likely|edited|according|mentioned|perhaps)\b/i.test(address[2]))return `${address[1][0].toUpperCase()}${address[1].slice(1).toLowerCase()} (${address[2].replace(/\b(recto|verso)\b/gi,part=>part[0].toUpperCase()+part.slice(1).toLowerCase())})`
  const dotsOnlyFace=raw.match(/^\.*\s*\(?\s*(recto|verso)\s*\)?\s*$/i)
  if(dotsOnlyFace)return dotsOnlyFace[1][0].toUpperCase()+dotsOnlyFace[1].slice(1).toLowerCase()
  const text=raw.replace(/^[([]\s*/u,'').replace(/[)\].:]\s*$/u,'').trim()
  if(/^:\s*(recto|verso)$/i.test(text))return text.replace(/\b(recto|verso)\b/gi,part=>part[0].toUpperCase()+part.slice(1).toLowerCase()).replace(/^:\s*/u,'')
  if(/^\s*(?:recto|verso)\s*\([^()\n]*[\u0590-\u05ff][^()\n]*\)\s*$/iu.test(raw))return raw.replace(/\b(recto|verso)\b/gi,part=>part[0].toUpperCase()+part.slice(1).toLowerCase())
  if(!/^[\x20-\x7e’°]+$/u.test(text))return undefined
  const marginOnly=/^(?:right|left|upper|lower|top|bottom)\s+(?:margin|column)\b|^margins?\b/i.test(text)
  const namedSection=/^(?:notes?\s+(?:to|on)\b|conclusion\s*,).*\b(recto|verso)\b/i.test(text)
  if((!marginOnly&&!namedSection&&!/\b(recto|verso)\b/i.test(text))||/\b(?:likely|edited|according|mentioned|perhaps|torn|unreadable|deciphered|letter|copies|announcements|recommendation|condolences|document)\b/i.test(text)||/\brest of the lines\b/i.test(text))return undefined
  const locationLead=/^(?:(?:recto|verso)(?:\b|$)|\d+\s+(?:recto|verso)\b|[a-z]\s+\(?(?:recto|verso)\b|(?:right|left|upper|lower|top|bottom)(?:\s+hand)?\s+(?:(?:side|margin|column)\s+)?(?:of\s+)?(?:the\s+)?(?:recto|verso)\b|(?:right|left|upper|lower|top|bottom)\s+(?:margin|column)\b|margins?\b|(?:column|page|fol\.?|folio|f\.?)\s+[\dA-Za-z]|(?:T-S|TS\b|Bodl\.?|ENA|JRL|JTS|CUL|BL\s+OR|IB\b|A\d+|L-G\b|MS\b|No\.\s*\d+|[IVX]+)\b)/i
  if(!namedSection&&!locationLead.test(text))return undefined
  return text.replace(/\b(recto|verso)\b/gi,part=>part[0].toUpperCase()+part.slice(1).toLowerCase())
}

/** The three sectarian scrolls whose ETCBC edition (Extra-biblical DB) is also shown under DSS › Sectarian with a "-2" label. */
export const DSS_SECTARIAN_DUPLICATES=['1QHa','1QM','1QS'] as const
export const isDssSectarianDuplicate=(designation:string)=>(DSS_SECTARIAN_DUPLICATES as readonly string[]).includes(designation)
/** SQL list literal of the same designations, for IN / NOT IN clauses. */
export const DSS_SECTARIAN_SQL=`(${DSS_SECTARIAN_DUPLICATES.map(value=>`'${value}'`).join(',')})`

/** DSS designations in reading order: numbers compare as numbers (4Q4 < 4Q39 < 4Q390), so 4Q399 is followed by 4Q400, not 4Q4. */
export const dssDesignationCompare=(a:string,b:string)=>a.localeCompare(b,'en',{numeric:true,sensitivity:'base'})||(a<b?-1:a>b?1:0)
