// Generic consonantal witness comparison (SP, and any unvocalised Hebrew witness) against BHS/Leningrad.
// Mirrors the build-time rules of scripts/build-aleppo-sqlite.py: both sides get the same deliberate transform (stored text is never
// normalised), the consonant streams are aligned character by character (BHSA splits prefixes into separate words), and a witness
// word is "identical" only when it covers exactly one base word with the same consonants.
// Vowels, accents, shin/sin dots and final-letter shapes are not compared: an unvocalised witness carries no evidence for them.

const FINALS:Record<string,string>={'ך':'כ','ם':'מ','ן':'נ','ף':'פ','ץ':'צ'}
const LETTER=/[א-ת]/g
/** Consonants only (Hebrew letters; precomposed shin/sin forms → ש; final forms → base forms). */
export const consonantKey=(value:string)=>(value.normalize('NFD').match(LETTER)??[]).map(letter=>FINALS[letter]??letter).join('')

export type AlignmentOp={tag:'equal'|'replace'|'insert'|'delete';a0:number;a1:number;b0:number;b1:number}
/** Character alignment (LCS, deterministic) of two consonant sequences → opcodes over a (witness) and b (base). */
export function alignSequences(a:string,b:string):AlignmentOp[]{
  const n=a.length,m=b.length,width=m+1,lcs=new Uint16Array((n+1)*(m+1))
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)lcs[i*width+j]=a[i]===b[j]?lcs[(i+1)*width+j+1]+1:Math.max(lcs[(i+1)*width+j],lcs[i*width+j+1])
  const pairs:Array<[number,number]>=[]
  for(let i=0,j=0;i<n&&j<m;){if(a[i]===b[j]){pairs.push([i,j]);i++;j++}else if(lcs[(i+1)*width+j]>=lcs[i*width+j+1])i++;else j++}
  const ops:AlignmentOp[]=[];let i=0,j=0
  const gap=(i1:number,j1:number)=>{if(i<i1&&j<j1)ops.push({tag:'replace',a0:i,a1:i1,b0:j,b1:j1});else if(i<i1)ops.push({tag:'delete',a0:i,a1:i1,b0:j,b1:j});else if(j<j1)ops.push({tag:'insert',a0:i,a1:i,b0:j,b1:j1})}
  for(const [pi,pj] of pairs){gap(pi,pj);const last=ops.at(-1);if(last?.tag==='equal'&&last.a1===pi&&last.b1===pj){last.a1++;last.b1++}else ops.push({tag:'equal',a0:pi,a1:pi+1,b0:pj,b1:pj+1});i=pi+1;j=pj+1}
  gap(n,m)
  return ops
}

/**
 * For each witness word, whether its reading differs from the base text. A word is identical only when all of its consonants align
 * exactly ("equal") to exactly one base word, that base word is covered by no other witness word, and no base consonant inside
 * that base word is missing from the witness (so plene/defective spellings, consonant changes and word-division differences in
 * either direction are differences). Base words with no witness counterpart mark nothing.
 */
export function compareWitnessWords(witnessWords:string[],baseWords:string[]):boolean[]{
  const witnessKeys=witnessWords.map(consonantKey),baseKeys=baseWords.map(consonantKey),differs=witnessWords.map(()=>false)
  // 1. Anchor identical words with a word-level LCS (avoids letters of an added word being matched into a neighbour).
  const n=witnessKeys.length,m=baseKeys.length,width=m+1,lcs=new Uint16Array((n+1)*(m+1))
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)lcs[i*width+j]=witnessKeys[i]&&witnessKeys[i]===baseKeys[j]?lcs[(i+1)*width+j+1]+1:Math.max(lcs[(i+1)*width+j],lcs[i*width+j+1])
  const anchors:Array<[number,number]>=[]
  for(let i=0,j=0;i<n&&j<m;){if(witnessKeys[i]&&witnessKeys[i]===baseKeys[j]){anchors.push([i,j]);i++;j++}else if(lcs[(i+1)*width+j]>=lcs[i*width+j+1])i++;else j++}
  // 2. Inside each gap between anchors, align consonants character by character.
  let wi=0,bi=0
  for(const [ai,aj] of [...anchors,[n,m] as [number,number]]){
    compareGap(witnessKeys.slice(wi,ai),baseKeys.slice(bi,aj)).forEach((value,offset)=>{differs[wi+offset]=value})
    wi=ai+1;bi=aj+1
  }
  return differs
}

/** Character-level comparison of one unanchored stretch (see compareWitnessWords for the identity rule). */
function compareGap(witnessKeys:string[],baseKeys:string[]):boolean[]{
  if(!witnessKeys.length)return []
  if(!baseKeys.length)return witnessKeys.map(key=>Boolean(key))  // witness-only words
  const a:string[]=[],aOwner:number[]=[],b:string[]=[],bOwner:number[]=[]
  witnessKeys.forEach((key,index)=>{for(const char of key){a.push(char);aOwner.push(index)}})
  baseKeys.forEach((key,index)=>{for(const char of key){b.push(char);bOwner.push(index)}})
  const witnessToBase=witnessKeys.map(()=>new Set<number>()),baseToWitness=baseKeys.map(()=>new Set<number>()),inexact=new Set<number>(),baseInexact=new Set<number>()
  for(const op of alignSequences(a.join(''),b.join(''))){
    if(op.tag==='equal'){for(let k=0;k<op.a1-op.a0;k++){const w=aOwner[op.a0+k],base=bOwner[op.b0+k];witnessToBase[w].add(base);baseToWitness[base].add(w)}}
    else{
      for(let x=op.a0;x<op.a1;x++)inexact.add(aOwner[x])
      for(let y=op.b0;y<op.b1;y++)baseInexact.add(bOwner[y])
      if(op.tag==='replace')for(let x=op.a0;x<op.a1;x++)for(let y=op.b0;y<op.b1;y++){witnessToBase[aOwner[x]].add(bOwner[y]);baseToWitness[bOwner[y]].add(aOwner[x])}
    }
  }
  return witnessKeys.map((key,index)=>{
    if(!key)return false
    const bases=[...witnessToBase[index]]
    if(inexact.has(index)||bases.length!==1)return true
    const base=bases[0]
    return baseInexact.has(base)||baseToWitness[base].size!==1||baseKeys[base]!==key
  })
}

/** Split a base (BHS) verse into comparison words: a space or a maqaf ends a word (an unvocalised witness has no maqaf). */
export function baseWordsFromTrailers(words:Array<{surface:string;trailer:string|null}>):string[]{
  const result:string[]=[];let current=''
  for(const word of words){current+=word.surface;if(/[\s־]/.test(word.trailer??'')){result.push(current);current=''}}
  if(current)result.push(current)
  return result
}

/** Fragmentary DSS evidence is not a whole-verse witness. Do not turn missing/reconstructed letters or a moved identical word
 * into a spelling difference. Callers supply display words (proclitics already joined) and source uncertainty per word. */
/** Two- and three-letter words whose Qumran spelling only adds a mater or quiescent א/ה (too short for the general rule). */
const SHORT_SPELLINGS:Record<string,string>={'לוא':'לא','כוה':'כה','מיא':'מי','ליא':'לי','כיא':'כי','הואה':'הוא','היאה':'היא','כול':'כל','כוח':'כח','פוה':'פה','פיא':'פי','זוא':'זו','רוש':'ראש','ראוש':'ראש','צואן':'צאנ','צון':'צאנ','מאודה':'מאד','מודה':'מאד','זות':'זאת','זואת':'זאת','אתמה':'אתמ','בוא':'בא','יחוזקיה':'חזקיהו','יחזקיה':'חזקיהו','יחוזקיהו':'חזקיהו','חזקיה':'חזקיהו','המה':'המ'}
/** Same short word, allowing the same joined proclitics (ו, ב, כ, ל, מ, ש, ה) before it on both sides. */
function shortSpelling(key:string,base:string){
  for(let p=0;p<=3&&p<key.length;p++){if(key.slice(0,p)!==base.slice(0,p))break;if(SHORT_SPELLINGS[key.slice(p)]===base.slice(p))return true}
  return false
}
export function compareDssWords(words:Array<{text:string;uncertain:boolean}>,baseWords:string[]):boolean[]{
  // BHSA stores some multiword proper names as one lexical token. Their internal
  // spaces are actual word boundaries, not consonantal textual differences.
  baseWords=baseWords.flatMap(word=>word.split(/[\s־]+/u).filter(Boolean))
  const flags=compareWitnessWords(words.map(word=>word.text),baseWords),baseKeys=new Set(baseWords.map(consonantKey))
  // Qumran's expanded second-person suffix -כה corresponds to MT -ך.
  // This is display-only suppression; original readings remain unchanged.
  // Qumran scribal practice (Tov's "Qumran orthography"): matres ו/י, mater/quiescent א (ראוש, לוא, כיא, זואת),
  // and lengthened endings -כה/-כמה/-המה/-תמה/-תה for MT -ך/-כם/-הם/-תם/-ת, plus מאודה/הואה/היאה. These are spelling only.
  const vowelLetterKey=(key:string)=>{const suffix=key.replace(/(?<=..)א$/,'ה').replace(/כה$/,'כ').replace(/(כמ|המ|תמ)ה$/,'$1').replace(/תה$/,'ת');return suffix[0]+suffix.slice(1).replace(/[אוי]/g,'')}
  const lengthened=(key:string,base:string)=>/(מאד|הוא|היא)$/.test(base)&&key.endsWith('ה')&&vowelLetterKey(key.slice(0,-1))===vowelLetterKey(base)
  // Conservative display policy: suppress spelling-only candidates, not a lexical equivalence claim.
  // Preserve initial consonants and all other consonants.
  const orthographic=(key:string)=>[...baseKeys].some(base=>base[0]===key[0]&&vowelLetterKey(base).length>=2&&(vowelLetterKey(base)===vowelLetterKey(key)||lengthened(key,base)))||[...baseKeys].some(base=>shortSpelling(key,base))
  return flags.map((flag,index)=>flag&&!words[index].uncertain&&consonantKey(words[index].text).length>1&&!baseKeys.has(consonantKey(words[index].text))&&!orthographic(consonantKey(words[index].text)))
}

export type DssLexicalAnalysis={lemma?:string|null;pos?:string|null;stem?:string|null;form?:string|null;person?:string|null;gender?:string|null;number?:string|null;state?:string|null;suffix?:string|null}
export type DssLexicalReading={text:string;analyses:DssLexicalAnalysis[]}
/** Second-stage audit, not a lemma-only deletion rule: lexical identity + compatible
 * morphology + vowel-letter/paragogic-only spelling. Other consonantal readings remain. */
export function reviewDssLemma(witness:DssLexicalReading,bases:DssLexicalReading[]):{suppress:boolean;lemmaMatched:boolean;reason:string;target?:string}{
  const aliases:Record<string,string>={subs:'noun',nmpr:'noun',numr:'noun',verb:'verb',adjv:'adjective',prps:'pronoun',prde:'pronoun',prep:'preposition',ptcl:'particle',qal:'qal',hifil:'hif',nifal:'nif',hithpael:'hit',hofal:'hof',wayy:'wayq',sg:'s',pl:'p',du:'d',p1:'1',p2:'2',p3:'3'}
  const clean=(value:string|null|undefined)=>!value||['NA','unknown','absent'].includes(value)?'':aliases[value]??value
  const lemma=(value:string|null|undefined)=>consonantKey(value??'')
  const spelling=(value:string)=>{let key=consonantKey(value);key=key[0]+key.slice(1).replace(/[אוי]/g,'');return key.replace(/ה$/,'')}
  let lemmaMatched=false,conflict=false
  for(const base of bases)for(const a of witness.analyses)for(const b of base.analyses){
    if(!lemma(a.lemma)||lemma(a.lemma)!==lemma(b.lemma))continue
    lemmaMatched=true
    const kindA=clean(a.pos),kindB=clean(b.pos)
    if(kindA&&kindB&&kindA!==kindB){conflict=true;continue}
    const fields=['stem','form','person','gender','number','state','suffix'] as const
    if(fields.some(key=>clean(a[key])&&clean(b[key])&&clean(a[key])!==clean(b[key]))){conflict=true;continue}
    // Require grammatical support for a verbal comparison; no guessing from its lemma.
    if(kindA==='verb'&&(!clean(a.stem)||!clean(b.stem)||!clean(a.form)||!clean(b.form)))continue
    const sourceKey=consonantKey(witness.text),targetKey=consonantKey(base.text)
    if(sourceKey[0]===targetKey[0]&&spelling(witness.text).length>=2&&spelling(witness.text)===spelling(base.text))return {suppress:true,lemmaMatched:true,reason:'same lemma; compatible morphology; vowel-letter/paragogic spelling only',target:base.text}
  }
  return {suppress:false,lemmaMatched,reason:conflict?'lemma candidate has a grammatical conflict':lemmaMatched?'same lemma but substantive or unverified spelling difference':'no verified lemma counterpart'}
}
