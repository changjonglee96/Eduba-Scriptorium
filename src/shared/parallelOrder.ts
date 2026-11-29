import type {DocumentLocation} from './types'
import {biblicalBookNameFromCode,biblicalBookOrder,resolveBibleBookName} from './biblicalBooks'
import {PARALLEL_GROUPS,parallelGroupOf,type ParallelGroup} from './userParallels'

export const PARALLEL_DISPLAY_ORDER:readonly ParallelGroup[]=PARALLEL_GROUPS
const natural=new Intl.Collator('en',{numeric:true,sensitivity:'base'})
const tractates=['Berakhot','Peah','Demai','Kilayim','Sheviit','Terumot','Maasrot','Maaser Sheni','Challah','Orlah','Bikkurim','Shabbat','Eruvin','Pesachim','Shekalim','Yoma','Sukkah','Beitzah','Rosh Hashanah','Taanit','Megillah','Moed Katan','Chagigah','Yevamot','Ketubot','Nedarim','Nazir','Sotah','Gittin','Kiddushin','Bava Kamma','Bava Metzia','Bava Batra','Sanhedrin','Makkot','Shevuot','Eduyot','Avodah Zarah','Avot','Horayot','Zevachim','Menachot','Chullin','Bekhorot','Arakhin','Temurah','Keritot','Meilah','Tamid','Middot','Kinnim','Kelim','Oholot','Negaim','Parah','Tohorot','Mikvaot','Niddah','Makhshirin','Zavim','Tevul Yom','Yadayim','Oktzin']
const clean=(s:string)=>s.toLowerCase().replace(/[^a-z]/g,'')
const tractateRank=(s:string)=>{const key=clean(s.replace(/^Mishnah\s+/i,'').replace(/\s+\d.*$/,''));const i=tractates.findIndex(t=>clean(t)===key);return i<0?999:i}
export interface ParallelSortTarget {location:Partial<DocumentLocation>&Pick<DocumentLocation,'corpusId'>;label:string}
/** Sort destinations, never storage IDs or insertion order. Locale-independent of the UI language. */
export function compareParallelTargets(a:ParallelSortTarget,b:ParallelSortTarget):number{
 const x=a.location,y=b.location,gx=parallelGroupOf(x.catalogCorpus??x.corpusId),gy=parallelGroupOf(y.catalogCorpus??y.corpusId)
 const group=(g:ParallelGroup|undefined)=>g?PARALLEL_DISPLAY_ORDER.indexOf(g):999
 let delta=group(gx)-group(gy);if(delta)return delta
 if(gx==='ot'||gx==='nt'){
  const rank=(s:string)=>biblicalBookOrder(resolveBibleBookName(s)??biblicalBookNameFromCode(s)??s)
  delta=rank(x.book??a.label)-rank(y.book??b.label);if(delta)return delta
 }else if(gx==='mishnah'){
  delta=tractateRank(x.book??a.label)-tractateRank(y.book??b.label);if(delta)return delta
 }
 // Labels carry the catalog designation (KTU, shelfmark, author/work, project title).
 // Numeric collation orders 2 before 10, including fragment/column/line designations.
 const title=(t:ParallelSortTarget)=>t.location.book??t.label.replace(/\s+\d+(?::[^ ]+)?$/,'')
 if(gx!=='ot'&&gx!=='nt'){delta=natural.compare(title(a),title(b));if(delta)return delta}
 for(const key of ['chapter','verse','tablet','surface','column','line','section'] as const){delta=natural.compare(String(x[key]??''),String(y[key]??''));if(delta)return delta}
 return natural.compare(a.label,b.label)||natural.compare(String(x.contextUnitId??''),String(y.contextUnitId??''))
}
