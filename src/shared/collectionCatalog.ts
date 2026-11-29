/** Display-only catalog taxonomy. Source document IDs and metadata are never rewritten. */
export type CollectionCatalogSource='pgp'|'iip'|'etcbc'
export const COLLECTION_SOURCE_LABELS:Record<CollectionCatalogSource,string>={pgp:'Cairo Geniza',iip:'IIP inscriptions',etcbc:'ETCBC texts'}
export const CAIRO_GENRES=['Letter','Legal document','Legal query or responsum','Credit instrument or private receipt','State document','List or table','Literary text','Paraliterary text','Unclassified']
export const IIP_GENRES:Record<string,string>={funerary:'Funerary inscriptions',dedicatory:'Dedicatory and votive inscriptions',administrative:'Administrative and financial texts',legal:'Legal texts and receipts',prayer:'Prayers and invocations',building:'Building inscriptions',honorific:'Honorific inscriptions',graffiti:'Graffiti',markers:'Labels and boundary markers',poetry:'Poetry and verse',magic:'Magic and protective texts',prophecy:'Prophetic texts',alphabet:'Alphabets and calendars',other:'Other inscriptions',unknown:'Unclassified'}
const IIP_ROOTS:Record<string,string>={funerary:'funerary',dedicatory:'dedicatory',commodity_chit:'administrative',document:'administrative',financial:'administrative',list:'administrative',legal:'legal',prayer:'prayer',invocation:'prayer',acclamation:'prayer',building:'building',honorific:'honorific',graffiti:'graffiti',label:'markers',place_marker:'markers',verse:'poetry',magic:'magic',malediction:'magic',prophecy:'prophecy',abecedary:'alphabet',calendar:'alphabet',text_other:'other',quotation:'other',text_unknown:'unknown'}
/** Multiple source genre tags remain multiple memberships, with no duplicate within a group. */
export function iipGenreKeys(raw:string|null|undefined):string[]{
 const keys=new Set((raw??'').split(/\s+/u).filter(Boolean).map(tag=>IIP_ROOTS[tag.replace(/^#/u,'').split('.')[0].toLowerCase()]??'unknown'))
 return keys.size?[...keys]:['unknown']
}
export const ETCBC_GENRES:Record<string,string>={letters:'Letters and administrative texts',historical:'Historical and monumental inscriptions',blessings:'Blessings and protective texts',dedicatory:'Dedicatory inscriptions',prophetic:'Prophetic and literary texts',legal:'Legal petitions',rabbinic:'Rabbinic interpretation and instruction',unknown:'Unclassified'}
const ETCBC_CLASSIFICATION:Record<string,string>={Ajrud:'dedicatory',Arad:'letters',Lachish:'letters',Balaam:'prophetic',Ketef_Hinnom:'blessings',Mesa:'historical',Siloam:'historical',Mesad_Hashavyahu:'legal',Pirqe:'rabbinic',Shirata:'rabbinic'}
export const etcbcGenreKey=(designation:string)=>ETCBC_CLASSIFICATION[designation]??'unknown'
export const collectionCatalogLanguageLabel=(language:string)=>({he:'Hebrew',arc:'Aramaic',grc:'Greek',other:'Other languages'} as Record<string,string>)[language]??language
export function collectionCatalogLanguageMatches(languages:readonly string[],language?:string):boolean{
 if(!language)return true
 if(language==='other')return !languages.some(value=>['he','arc','grc'].includes(value))
 return languages.includes(language)
}
export const collectionGenreLabel=(source:string,genre:string)=>source==='iip'?IIP_GENRES[genre]??genre:source==='etcbc'?ETCBC_GENRES[genre]??genre:genre
const KO:Record<string,string>={
 'Other languages':'기타 언어','IIP inscriptions':'IIP 비문','ETCBC texts':'ETCBC 문헌','Letter':'편지','Legal document':'법률 문서','Legal query or responsum':'법률 질의와 응답','Credit instrument or private receipt':'신용 증서와 사적 영수증','State document':'국가 문서','List or table':'목록과 표','Literary text':'문학 작품','Paraliterary text':'실용·준문학 문헌','Unclassified':'장르 미분류',
 'Funerary inscriptions':'장례 비문','Dedicatory and votive inscriptions':'봉헌·서원 비문','Administrative and financial texts':'행정·재정 문서','Legal texts and receipts':'법률 문서와 영수증','Prayers and invocations':'기도와 기원문','Building inscriptions':'건축 비문','Honorific inscriptions':'현창 비문','Graffiti':'낙서 비문','Labels and boundary markers':'표지와 경계 비문','Poetry and verse':'시와 운문','Magic and protective texts':'주술·보호 문헌','Prophetic texts':'예언 문헌','Alphabets and calendars':'알파벳과 달력','Other inscriptions':'기타 비문',
 'Letters and administrative texts':'서신·행정 문헌','Historical and monumental inscriptions':'역사·기념 비문','Blessings and protective texts':'축복·보호 문헌','Dedicatory inscriptions':'봉헌 비문','Prophetic and literary texts':'예언·문학 문헌','Legal petitions':'법률 청원','Rabbinic interpretation and instruction':'랍비 해석·교훈 문헌',
}
export const collectionCatalogLabel=(value:string,language:string)=>language==='ko'?KO[value]??value:value
