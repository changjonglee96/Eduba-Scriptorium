import {hebrewLemmaSearchKey} from '../../shared/hebrew'

/** Orthographic separators only. Shin/sin, matres and final letters stay distinct. */
export const bdbLemmaKey=(value:string)=>hebrewLemmaSearchKey(value).replace(/[\s\u05be-]/gu,'')

// Explicit, source-attested aliases, not general deletion/insertion of matres.
// BDB lexical 1300: "usually בִּנְיָמִן"; lexical 10241: cstr. מִשְׁפַּחַת.
// Spelling variants that BDB lists under another orthography (verified one by one against the BDB entry, checked in tests):
const HEBREW_SPELLING_ALIASES:Record<string,string[]>={
  'subs:שׁופר':['שׁפר'],'subs:ממלכת':['ממלכות'],'adjv:נטופתי':['נטפתי'],'subs:שׁעשׁועים':['שׁעשׁעים'],'subs:פעמון':['פעמן'],
  'subs:אגמון':['אגמן'],'subs:רפואה':['רפאה'],'subs:נפילים':['נפלים'],'subs:אפה':['איפה'],
  'nmpr:עיןדור':['עיןדר'],'nmpr:פיהחירות':['פיהחירת'],'nmpr:אבשׁי':['אבישׁי'],'nmpr:דישׁון':['דישׁן'],'nmpr:יעיאל':['יעואל'],
  'nmpr:יהצה':['יהץ'],'nmpr:תוגרמה':['תגרמה']
}
export function bdbLemmaKeys(lemma:string,pos:unknown,language:string):string[]{
  const key=bdbLemmaKey(lemma),keys=[key]
  if(language.toLowerCase()==='hebrew'){
    if(key==='בנימן'&&pos==='nmpr')keys.push('בנימין')
    if(key==='משׁפחת'&&pos==='subs')keys.push('משׁפחה')
    // Yahwistic names: BHS writes -יה and -יהו for the same name; BDB lists the attested form (חִזְקִיָּהוּ, עֲזַרְיָהוּ …).
    if(pos==='nmpr'){
      if(key.endsWith('יהו'))keys.push(key.slice(0,-1))
      else if(key.endsWith('יה'))keys.push(key+'ו')
    }
    for(const alias of HEBREW_SPELLING_ALIASES[`${pos}:${key}`]??[])keys.push(alias)
  }
  return keys
}

export function bdbPosFamily(value:unknown):string{
  const pos=String(value??'').toLowerCase()
  const codes:Record<string,string>={np:'proper noun',pp:'personal pronoun',pd:'demonstrative pronoun',r:'preposition',c:'conjunction',d:'adverb'}
  if(codes[pos])return codes[pos]
  if(/proper|n\.pr|name/.test(pos))return 'proper noun'
  if(/^v\b|verb|vb\./.test(pos))return 'verb'
  if(/^n\b|noun|n\./.test(pos))return 'noun'
  if(/adj/.test(pos))return 'adjective'
  return pos
}
/** Prefer an explicit first headword POS label, never an etymological mention. */
export function bdbDeclaredPos(html:unknown,fallback:unknown):string{
  // Unknown POS stays unknown: substantivized adjectives etc. must not be
  // newly excluded merely because metadata was previously absent.
  if(!fallback)return ''
  const source=String(html??'')
  const headword=source.match(/<span\b[^>]*class=["']hebrew["'][^>]*>[\s\S]*?<\/span>/i)
  if(!headword)return String(fallback??'')
  const after=source.slice((headword.index??0)+headword[0].length)
  const bold=after.match(/<(?:b|strong)\b[^>]*>([\s\S]*?)<\/(?:b|strong)>/i)
  if(!bold||(bold.index??0)>300||after.slice(0,bold.index).includes('('))return String(fallback??'')
  const label=bold[1].replace(/<[^>]+>/g,'').trim()
  if(/^n\.\s*pr/i.test(label))return 'proper noun'
  if(/^n\.[\s\[mf]/i.test(label))return 'noun'
  if(/^vb\./i.test(label))return 'verb'
  if(/^adj\./i.test(label))return 'adjective'
  return String(fallback??'')
}

/** Audited source declaration: lexical 7148 is Str5975, עָמַד, "stand",
 * with Qal and other verb stems; the stored proper_noun is from etymology. */
export function bdbEntryPos(row:Record<string,unknown>):string{
  if(Number(row.lexical_entry_id)===7148&&row.display_headword==='עָמַד')return 'verb'
  return bdbDeclaredPos(row.focused_safe_html,row.part_of_speech)
}

const HEBREW_POINTS=/[ְ-ׇ]/u
export const hasHebrewPoints=(value:string)=>HEBREW_POINTS.test(value.normalize('NFD'))
export type BdbEntryBrief={lexicalEntryId:number;canonicalEntryId:number;displayHeadword:string;partOfSpeech?:string|null;language?:string|null;textLength:number}

/** Substantive articles are long; root headings ("מלך (√ of foll.; …)") and "v. X" redirects are short stubs. */
export const BDB_SUBSTANTIVE_LENGTH=400
export const BDB_ROOT_HEADING_MAX_LENGTH=700
export const BDB_REDIRECT_MAX_LENGTH=220

/** Pointed target of a single "[Str …] X v. Y" redirect entry; undefined when the redirect is unpointed (a root), repeated or absent. */
export function bdbRedirectTarget(text:string):string|undefined{
  if(text.length>BDB_REDIRECT_MAX_LENGTH||!text.startsWith('[Str'))return undefined
  const marks=text.match(/\bv\.\s/g)
  if(!marks||marks.length!==1)return undefined
  const found=text.match(/\bv\.\s+(?:sub\s+)?(?:[IVX]+\.\s*)?([א-ת][֑-ׇא-ת]*)/u)
  return found&&hasHebrewPoints(found[1])?found[1]:undefined
}

const normalizedPos=(value:unknown)=>{
  const family=bdbPosFamily(value)
  return family==='a'?'adjective':family==='v'?'verb':family
}
/** A BHS substantive may be a BDB noun or adjective; a BHS adjective is never a BDB noun (זָקֵן "old" must not become זָקָן "chin").
 * An unlabelled BDB entry never excludes a candidate. */
export function bdbPosCompatible(wanted:string,entryPos:unknown):boolean{
  const candidate=normalizedPos(entryPos)
  if(!wanted||!candidate||wanted===candidate)return true
  return wanted==='noun'&&candidate==='adjective'
}

/** True for an unpointed headword whose article is only a root heading: the sibling entry carries the actual lemma. */
export const isBdbRootHeading=(entry:BdbEntryBrief)=>!hasHebrewPoints(entry.displayHeadword)&&entry.textLength<BDB_ROOT_HEADING_MAX_LENGTH

/** Exactly one pointed, substantive sibling with the same consonants and a compatible part of speech, else undefined (ambiguity keeps the original link). */
export function bdbRootHeadingReplacement(current:BdbEntryBrief,siblings:BdbEntryBrief[],wantedPos:string,consonants:(value:string)=>string):number|undefined{
  if(!isBdbRootHeading(current))return undefined
  const key=consonants(current.displayHeadword)
  const found=siblings.filter(item=>item.lexicalEntryId!==current.lexicalEntryId&&hasHebrewPoints(item.displayHeadword)&&item.textLength>=BDB_SUBSTANTIVE_LENGTH&&consonants(item.displayHeadword)===key&&bdbPosCompatible(wantedPos,item.partOfSpeech))
  return found.length===1?found[0].lexicalEntryId:undefined
}

/** Exactly one substantive entry for a redirect target, same language and compatible POS, else undefined. */
export function bdbRedirectReplacement(current:BdbEntryBrief,candidates:BdbEntryBrief[],wantedPos:string):number|undefined{
  const found=candidates.filter(item=>item.lexicalEntryId!==current.lexicalEntryId&&item.textLength>=BDB_SUBSTANTIVE_LENGTH&&(current.language==='aramaic')===(item.language==='aramaic')&&bdbPosCompatible(wantedPos,item.partOfSpeech))
  return found.length===1?found[0].lexicalEntryId:undefined
}

/** A redirect is only followed between plausible variants of one word (זאת→זֶה, יונתן→יְהוֺנָתָן, למה→מָה): same first consonant,
 * or the target is the source minus a leading particle/consonant. Stops "רֶמֶת v. …" style accidents. */
export function bdbRedirectPlausible(sourceConsonants:string,targetConsonants:string):boolean{
  if(targetConsonants.length<2||sourceConsonants.length<2)return false
  return sourceConsonants[0]===targetConsonants[0]||sourceConsonants.slice(1)===targetConsonants
}
