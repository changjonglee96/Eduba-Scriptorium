import type { CorpusId } from './types'

type BiblicalCorpusId = Extract<CorpusId, 'bhs' | 'lxx' | 'nt'>
type BookSpec = { name: string; aliases: string[] }

const bhs: Record<string, BookSpec> = {
  Genesis:{name:'Genesis',aliases:['Gen']}, Exodus:{name:'Exodus',aliases:['Ex','Exod']}, Leviticus:{name:'Leviticus',aliases:['Lev']},
  Numeri:{name:'Numbers',aliases:['Num','Numb']}, Deuteronomium:{name:'Deuteronomy',aliases:['Deut','Dt']}, Josua:{name:'Joshua',aliases:['Josh','Jos']},
  Judices:{name:'Judges',aliases:['Judg','Jdg']}, Samuel_I:{name:'1 Samuel',aliases:['1 Sam','1Sam','I Samuel']}, Samuel_II:{name:'2 Samuel',aliases:['2 Sam','2Sam','II Samuel']},
  Reges_I:{name:'1 Kings',aliases:['1 Kgs','1Kgs','1 Ki','I Kings']}, Reges_II:{name:'2 Kings',aliases:['2 Kgs','2Kgs','2 Ki','II Kings']},
  Jesaia:{name:'Isaiah',aliases:['Isa','Is']}, Jeremia:{name:'Jeremiah',aliases:['Jer']}, Ezechiel:{name:'Ezekiel',aliases:['Ezek']}, Hosea:{name:'Hosea',aliases:['Hos']},
  Joel:{name:'Joel',aliases:[]}, Amos:{name:'Amos',aliases:[]}, Obadia:{name:'Obadiah',aliases:['Obad']}, Jona:{name:'Jonah',aliases:['Jon']}, Micha:{name:'Micah',aliases:['Mic']},
  Nahum:{name:'Nahum',aliases:['Nah']}, Habakuk:{name:'Habakkuk',aliases:['Hab']}, Zephania:{name:'Zephaniah',aliases:['Zeph']}, Haggai:{name:'Haggai',aliases:['Hag']},
  Sacharia:{name:'Zechariah',aliases:['Zech']}, Maleachi:{name:'Malachi',aliases:['Mal']}, Psalmi:{name:'Psalms',aliases:['Ps','Psa','Psalm']}, Iob:{name:'Job',aliases:[]},
  Proverbia:{name:'Proverbs',aliases:['Prov','Pro','Pr']}, Ruth:{name:'Ruth',aliases:[]}, Canticum:{name:'Song of Songs',aliases:['Song','Song of Solomon','Canticles','Cant']},
  Ecclesiastes:{name:'Ecclesiastes',aliases:['Eccl','Qoh','Qoheleth']}, Threni:{name:'Lamentations',aliases:['Lam']}, Esther:{name:'Esther',aliases:['Esth']},
  Daniel:{name:'Daniel',aliases:['Dan']}, Esra:{name:'Ezra',aliases:['Ezr']}, Nehemia:{name:'Nehemiah',aliases:['Neh']},
  Chronica_I:{name:'1 Chronicles',aliases:['1 Chr','1Chr','I Chronicles']}, Chronica_II:{name:'2 Chronicles',aliases:['2 Chr','2Chr','II Chronicles']}
}

const lxx: Record<string, BookSpec> = {
  Gen:{name:'Genesis',aliases:['Gen']}, Exod:{name:'Exodus',aliases:['Ex','Exod']}, Lev:{name:'Leviticus',aliases:['Lev']}, Num:{name:'Numbers',aliases:['Num']},
  Deut:{name:'Deuteronomy',aliases:['Deut']}, Josh:{name:'Joshua',aliases:['Josh']}, Judg:{name:'Judges',aliases:['Judg']}, Ruth:{name:'Ruth',aliases:[]},
  '1Sam':{name:'1 Samuel',aliases:['1 Sam']}, '2Sam':{name:'2 Samuel',aliases:['2 Sam']}, '1Kgs':{name:'1 Kings',aliases:['1 Kgs']}, '2Kgs':{name:'2 Kings',aliases:['2 Kgs']},
  '1Chr':{name:'1 Chronicles',aliases:['1 Chr']}, '2Chr':{name:'2 Chronicles',aliases:['2 Chr']}, Esth:{name:'Esther',aliases:['Esth']}, Ps:{name:'Psalms',aliases:['Ps','Psalm']},
  Prov:{name:'Proverbs',aliases:['Prov','Pro']}, Qoh:{name:'Ecclesiastes',aliases:['Qoh','Eccl']}, Cant:{name:'Song of Songs',aliases:['Song','Canticles']}, Job:{name:'Job',aliases:[]},
  Hos:{name:'Hosea',aliases:['Hos']}, Mic:{name:'Micah',aliases:['Mic']}, Amos:{name:'Amos',aliases:[]}, Joel:{name:'Joel',aliases:[]}, Jonah:{name:'Jonah',aliases:['Jon']},
  Obad:{name:'Obadiah',aliases:['Obad']}, Nah:{name:'Nahum',aliases:['Nah']}, Hab:{name:'Habakkuk',aliases:['Hab']}, Zeph:{name:'Zephaniah',aliases:['Zeph']},
  Hag:{name:'Haggai',aliases:['Hag']}, Zech:{name:'Zechariah',aliases:['Zech']}, Mal:{name:'Malachi',aliases:['Mal']}, Isa:{name:'Isaiah',aliases:['Isa']},
  Jer:{name:'Jeremiah',aliases:['Jer']}, Lam:{name:'Lamentations',aliases:['Lam']}, Ezek:{name:'Ezekiel',aliases:['Ezek']}, Dan:{name:'Daniel',aliases:['Dan']},
  '1Esdr':{name:'1 Esdras',aliases:[]},'2Esdr':{name:'2 Esdras',aliases:[]},Jdt:{name:'Judith',aliases:[]},TobBA:{name:'Tobit (BA)',aliases:[]},TobS:{name:'Tobit (S)',aliases:[]},
  '1Mac':{name:'1 Maccabees',aliases:[]},'2Mac':{name:'2 Maccabees',aliases:[]},'3Mac':{name:'3 Maccabees',aliases:[]},'4Mac':{name:'4 Maccabees',aliases:[]},Od:{name:'Odes',aliases:[]},Wis:{name:'Wisdom of Solomon',aliases:[]},Sir:{name:'Sirach',aliases:[]},PsSol:{name:'Psalms of Solomon',aliases:[]},
  Bar:{name:'Baruch',aliases:[]},EpJer:{name:'Letter of Jeremiah',aliases:[]},Bel:{name:'Bel and the Dragon',aliases:[]},BelTh:{name:'Bel and the Dragon (Theodotion)',aliases:[]},DanTh:{name:'Daniel (Theodotion)',aliases:[]},Sus:{name:'Susanna',aliases:[]},SusTh:{name:'Susanna (Theodotion)',aliases:[]}
}

const nt: Record<string, BookSpec> = {
  Mt:{name:'Matthew',aliases:['Matt']},Mk:{name:'Mark',aliases:[]},Lk:{name:'Luke',aliases:[]},Jn:{name:'John',aliases:['Jhn']},Ac:{name:'Acts',aliases:[]},Ro:{name:'Romans',aliases:['Rom']},
  '1Co':{name:'1 Corinthians',aliases:['1 Cor','1Cor']},'2Co':{name:'2 Corinthians',aliases:['2 Cor','2Cor']},Ga:{name:'Galatians',aliases:['Gal']},Eph:{name:'Ephesians',aliases:[]},Php:{name:'Philippians',aliases:['Phil']},Col:{name:'Colossians',aliases:[]},
  '1Th':{name:'1 Thessalonians',aliases:['1 Thess']},'2Th':{name:'2 Thessalonians',aliases:['2 Thess']},'1Ti':{name:'1 Timothy',aliases:['1 Tim']},'2Ti':{name:'2 Timothy',aliases:['2 Tim']},Tit:{name:'Titus',aliases:[]},Phm:{name:'Philemon',aliases:[]},
  Heb:{name:'Hebrews',aliases:[]},Jas:{name:'James',aliases:[]},'1Pe':{name:'1 Peter',aliases:['1 Pet']},'2Pe':{name:'2 Peter',aliases:['2 Pet']},'1Jn':{name:'1 John',aliases:[]},'2Jn':{name:'2 John',aliases:[]},'3Jn':{name:'3 John',aliases:[]},Jud:{name:'Jude',aliases:[]},Re:{name:'Revelation',aliases:['Rev']}
}
const koreanBooks: ReadonlyArray<readonly [string,string,string]> = [
  ['Genesis','창세기','창'],['Exodus','출애굽기','출'],['Leviticus','레위기','레'],['Numbers','민수기','민'],['Deuteronomy','신명기','신'],
  ['Joshua','여호수아','수'],['Judges','사사기','삿'],['Ruth','룻기','룻'],['1 Samuel','사무엘상','삼상'],['2 Samuel','사무엘하','삼하'],['1 Kings','열왕기상','왕상'],['2 Kings','열왕기하','왕하'],['1 Chronicles','역대상','대상'],['2 Chronicles','역대하','대하'],['Ezra','에스라','스'],['Nehemiah','느헤미야','느'],['Esther','에스더','에'],
  ['Job','욥기','욥'],['Psalms','시편','시'],['Proverbs','잠언','잠'],['Ecclesiastes','전도서','전'],['Song of Songs','아가','아'],['Isaiah','이사야','사'],['Jeremiah','예레미야','렘'],['Lamentations','예레미야애가','애'],['Ezekiel','에스겔','겔'],['Daniel','다니엘','단'],
  ['Hosea','호세아','호'],['Joel','요엘','욜'],['Amos','아모스','암'],['Obadiah','오바댜','옵'],['Jonah','요나','욘'],['Micah','미가','미'],['Nahum','나훔','나'],['Habakkuk','하박국','합'],['Zephaniah','스바냐','습'],['Haggai','학개','학'],['Zechariah','스가랴','슥'],['Malachi','말라기','말'],
  ['Matthew','마태복음','마'],['Mark','마가복음','막'],['Luke','누가복음','눅'],['John','요한복음','요'],['Acts','사도행전','행'],['Romans','로마서','롬'],['1 Corinthians','고린도전서','고전'],['2 Corinthians','고린도후서','고후'],['Galatians','갈라디아서','갈'],['Ephesians','에베소서','엡'],['Philippians','빌립보서','빌'],['Colossians','골로새서','골'],['1 Thessalonians','데살로니가전서','살전'],['2 Thessalonians','데살로니가후서','살후'],['1 Timothy','디모데전서','딤전'],['2 Timothy','디모데후서','딤후'],['Titus','디도서','딛'],['Philemon','빌레몬서','몬'],['Hebrews','히브리서','히'],['James','야고보서','약'],['1 Peter','베드로전서','벧전'],['2 Peter','베드로후서','벧후'],['1 John','요한일서','요일'],['2 John','요한이서','요이'],['3 John','요한삼서','요삼'],['Jude','유다서','유'],['Revelation','요한계시록','계'],
  ['1 Esdras','에스드라상','1에스드라'],['2 Esdras','에스드라하','2에스드라'],['Judith','유딧기','유딧'],['Tobit (BA)','토빗기 (BA)','토빗BA'],['Tobit (S)','토빗기 (S)','토빗S'],['1 Maccabees','마카베오기상','1마카베오'],['2 Maccabees','마카베오기하','2마카베오'],['3 Maccabees','마카베오기 3','3마카베오'],['4 Maccabees','마카베오기 4','4마카베오'],['Odes','송가','송가'],['Wisdom of Solomon','솔로몬의 지혜','지혜서'],['Sirach','집회서','집회'],['Psalms of Solomon','솔로몬의 시편','솔시'],['Baruch','바룩서','바룩'],['Letter of Jeremiah','예레미야의 편지','렘편'],['Bel and the Dragon','벨과 용','벨용'],['Bel and the Dragon (Theodotion)','벨과 용 (테오도티온)','벨용Th'],['Daniel (Theodotion)','다니엘 (테오도티온)','단Th'],['Susanna','수산나','수산나'],['Susanna (Theodotion)','수산나 (테오도티온)','수산나Th']
]
const koreanByEnglish=new Map(koreanBooks.map(([en,ko,short])=>[en,{ko,short}]))
const specs: Record<BiblicalCorpusId, Record<string, BookSpec>> = { bhs, lxx, nt }
export const CANONICAL_BIBLE_BOOK_CODES=[...Object.keys(bhs),...Object.keys(nt)]
export function biblicalBookNameFromCode(code:string):string|undefined{
  const names=new Set(Object.values(specs).map(group=>group[code]?.name).filter((name):name is string=>Boolean(name)))
  return names.size===1?[...names][0]:undefined
}
export const normalizeBookAlias = (value: string) => value.normalize('NFC').toLocaleLowerCase('en').replace(/[.\s_-]+/g, '')
// The book tables are static, so name resolution is pure. Relation rails resolve one citation label per reference (thousands per chapter);
// without memoisation each label rescanned and re-normalised every alias of every book (~700 ms for one NT chapter).
const memoLimit=2048
function memoize<T>(compute:(key:string)=>T):(key:string)=>T{
  const memo=new Map<string,T>()
  return key=>{
    if(memo.has(key))return memo.get(key) as T
    const value=compute(key)
    if(memo.size>=memoLimit)memo.clear()
    memo.set(key,value);return value
  }
}

// Display abbreviations for New Testament citations. The NT specs carry few aliases (and `aliases[0]` is not always an abbreviation), so relation labels such as `Heb 1:1` need an explicit table.
const ntEnglishAbbreviation:Record<string,string>={Matthew:'Matt',Mark:'Mark',Luke:'Luke',John:'John',Acts:'Acts',Romans:'Rom','1 Corinthians':'1 Cor','2 Corinthians':'2 Cor',Galatians:'Gal',Ephesians:'Eph',Philippians:'Phil',Colossians:'Col','1 Thessalonians':'1 Thess','2 Thessalonians':'2 Thess','1 Timothy':'1 Tim','2 Timothy':'2 Tim',Titus:'Titus',Philemon:'Phlm',Hebrews:'Heb',James:'Jas','1 Peter':'1 Pet','2 Peter':'2 Pet','1 John':'1 John','2 John':'2 John','3 John':'3 John',Jude:'Jude',Revelation:'Rev'}
const citationAbbreviation=memoize(key=>{
  const [language,englishName]=[key.slice(0,2),key.slice(3)]
  const canonical=resolveBibleBookName(englishName)??englishName
  if(language==='ko')return koreanByEnglish.get(canonical)?.short??canonical
  if(ntEnglishAbbreviation[canonical])return ntEnglishAbbreviation[canonical]
  const spec=[...Object.values(bhs),...Object.values(lxx),...Object.values(nt)].find(item=>item.name===canonical)
  return spec?.aliases[0]??canonical
})
export function bibleBookCitationAbbreviation(englishName:string,language:'en'|'ko'):string{return citationAbbreviation(`${language} ${englishName}`)}
/** Hebrew Bible (BHS) order: Torah, Prophets, Writings, Chronicles last. Unknown names sort last. */
const hebrewOrder=Object.values(bhs).map(spec=>spec.name)
export function hebrewBibleBookOrder(englishName:string):number{const index=hebrewOrder.indexOf(englishName);return index<0?Number.MAX_SAFE_INTEGER:index}
export function biblicalBookOrder(englishName:string):number{const index=koreanBooks.findIndex(([name])=>name===englishName);return index<0?Number.MAX_SAFE_INTEGER:index}
export function resolveKoreanBibleBook(value:string):string|undefined{
  const key=normalizeBookAlias(value)
  const exact=koreanBooks.find(([,name,short])=>normalizeBookAlias(name)===key||normalizeBookAlias(short)===key)
  if(exact)return exact[0]
  const matches=koreanBooks.filter(([,name])=>normalizeBookAlias(name).startsWith(key))
  return matches.length===1?matches[0][0]:undefined
}
export function localizeBibleLabel(value:string,language:'en'|'ko'):string{
  // Some source databases write numbered books with an underscore (Peshitta "1_Kings"); show them as "1 Kings" / "열왕기상".
  if(/^[1-4]_[A-Z]/.test(value))value=value.replace('_',' ')
  if(language==='en'){
    const chapter=value.match(/^Chapter (\d+)$/i)
    if(chapter)return `Ch. ${chapter[1]}`
  }
  if(language!=='ko')return value
  if(/^Chapter \d+$/i.test(value))return `${value.slice(8)}장`
  if(/^Verse \d+$/i.test(value))return `${value.slice(6)}절`
  const match=[...koreanBooks].sort((a,b)=>b[0].length-a[0].length).find(([english])=>value===english||value.startsWith(`${english} `))
  return match?`${match[1]}${value.slice(match[0].length)}`:value
}
export function resolveBibleBookName(value:string):string|undefined{return resolveBibleBookNameMemo(value)}
const resolveBibleBookNameMemo=memoize(value=>resolveBibleBookNameUncached(value))
function resolveBibleBookNameUncached(value:string):string|undefined{
  const korean=resolveKoreanBibleBook(value)
  if(korean)return korean
  const key=normalizeBookAlias(value),names=new Set<string>()
  for(const spec of [...Object.values(bhs),...Object.values(lxx),...Object.values(nt)])
    if([spec.name,...spec.aliases].some(alias=>normalizeBookAlias(alias)===key))names.add(spec.name)
  // Standard English NT citation abbreviations (Heb, Jas, Phlm, 1 Thess …) are aliases too, so `Heb 4 12` resolves like `Heb 4:12`.
  for(const [name,abbreviation] of Object.entries(ntEnglishAbbreviation))if(normalizeBookAlias(abbreviation)===key)names.add(name)
  return names.size===1?[...names][0]:undefined
}

export function biblicalBookDisplayName(corpusId: BiblicalCorpusId, code: string, databaseName?: string): string {
  return specs[corpusId][code]?.name ?? databaseName ?? code.replaceAll('_', ' ')
}

export function biblicalBookSearchValues(corpusId: BiblicalCorpusId, code: string, databaseName?: string): string[] {
  const spec = specs[corpusId][code]
  const korean=koreanByEnglish.get(spec?.name??databaseName??'')
  return [...new Set([code, databaseName, spec?.name, ...(spec?.aliases ?? []),korean?.ko,korean?.short].filter((value): value is string => Boolean(value)))]
}

export function resolveBiblicalBookCode(corpusId:BiblicalCorpusId,value:string):string|undefined{
  const normalized=normalizeBookAlias(value)
  return Object.keys(specs[corpusId]).find(code=>biblicalBookSearchValues(corpusId,code).some(candidate=>normalizeBookAlias(candidate)===normalized))
}

export interface ParsedBiblicalReference { book: string; chapter?: number; verse?: string }
export function parseBiblicalReference(value: string, currentBook?:string): ParsedBiblicalReference | undefined {
  let cleaned = value.normalize('NFC').trim().replace(/\s+/g, ' ')
  // Relative references inside the current book: `32`, `32:2`, and `32 2` (same as `32:2`).
  if(currentBook&&/^\d+ \d+[a-z]?$/i.test(cleaned))cleaned=cleaned.replace(' ',':')
  if(currentBook&&/^\d+(?::\d+)?$/.test(cleaned))cleaned=currentBook+' '+cleaned
  if (!cleaned) return undefined
  // `Book chapter verse` (space-separated) is the same reference as `Book chapter:verse`, but only when the leading text is a known Bible book, so ordinary search terms are not misread.
  const spaced = cleaned.match(/^(.+?)\s+(\d+)\s+(\d+[a-z]?)$/i)
  const spacedBook = spaced?.[1].trim().replace(/\.$/, '')
  if (spaced && spacedBook && resolveBibleBookName(spacedBook)) return { book: spacedBook, chapter: Number(spaced[2]), verse: spaced[3] }
  const match = cleaned.match(/^(.*?)(?:\s+(\d+)(?::(\d+[a-z]?))?)?$/i)
  const book = match?.[1]?.trim().replace(/\.$/, '')
  if (!book) return undefined
  return { book, chapter: match?.[2] ? Number(match[2]) : undefined, verse: match?.[3] }
}

/** Testament of a Bible book name/alias (Korean or English), from the canonical BHS / NT book tables; undefined for unknown or ambiguous names. */
export function biblicalTestament(value:string):'ot'|'nt'|undefined{
  const canonical=resolveBibleBookName(value)
  if(!canonical)return undefined
  if(Object.values(nt).some(spec=>spec.name===canonical))return 'nt'
  if(Object.values(bhs).some(spec=>spec.name===canonical))return 'ot'
  return undefined
}

// Paseq (׀) spacing: BHS stores it tight to the word with a space after ("׀ "); Aleppo stores " ׀ ". Both render as "׀ ".
export const tidyPaseq=(trailer:string):string=>trailer.includes('\u05c0')?trailer.replace(/\s+(?=\u05c0)/g,''):trailer
