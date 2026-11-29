/** Display-only grammar normalization. Source analyses and search keys are untouched. */
export interface MorphologyPart {text:string;title?:string}
type Entry={text:string;title:string;order:number;group?:'person'|'gender'|'number'}
const entries=new Map<string,Entry>()
function define(text:string,title:string,order:number,aliases:string[],group?:Entry['group']){
 const entry={text,title,order,group};for(const alias of [text,...aliases])for(const spelling of [alias,alias.replace(/\./g,'')])entries.set(spelling.toLowerCase().replace(/\.$/,''),entry)
}
define('vb.','verb',0,['verb','V']);define('n.','noun',0,['noun','subs','subst.']);define('adj.','adjective',0,['adjective','ADJ']);define('adv.','adverb',0,['adverb']);define('prep.','preposition',0,['preposition']);define('conj.','conjunction',0,['conjunction','CONN','CNJ']);define('ptcl.','particle',0,['particle','PTCL','partcl.']);define('pron.','pronoun',0,['pronoun','PPRO']);define('PN','personal name',0,['personal name','PN(m)','PN(f)']);define('DN','divine name',0,['divine name']);define('TN','place name',0,['place name'])
for(const [stem,aliases] of Object.entries({Qal:['qal'],Nifal:['nif','nifal'],Piel:['piel','pi'],Pual:['pual','pu'],Hifil:['hif','hiphil','hifil'],Hofal:['hof','hophal','hofal'],Hitpael:['hit','hithpael','hitpael'],G:[],D:[],Š:[],N:[],Gt:[],Dt:[],Št:[],pe:[],pa:[],af:[]}))define(stem,`${stem} stem`,1,[...aliases,...[stem,...aliases].flatMap(value=>[value+' stem',value+'-stem'])])
define('abs.','absolute',9,['st. abs.','st absolutus']);define('cstr.','construct',9,['st. cstr.','st constructus']);define('pron. st.','pronominal state',9,['st. pron.']);define('2aor.','second aorist',3,['second aorist']);
for(const shape of ['2-lit.','3-lit.','4-lit.','5-lit.','2-inf.','3-inf.','4-inf.','2-red.','3-red.'])define(shape,shape.replace('-lit.','-consonant verb').replace('-inf.','-weak verb class').replace('-red.','-geminating verb class'),1,[shape]);
define('refl.','reflexive',11,['REFL','reflexive']);define('conn.','connective',0,['CONN']);define('dem.','demonstrative',0,['DEM']);define('rel.','relative',0,['REL']);define('neg.','negative',0,['NEG']);define('indef.','indefinite',0,['INDF']);define('num.','numeral',0,['numeral','NUM']);define('stf.','stem form',1,['STF','stem form']);
define('infc.','infinitive construct',2,['infc','infinitive construct']);define('infa.','infinitive absolute',2,['infa','infinitive absolute']);define('inf.','infinitive',2,['infinitive']);define('prefc.','prefix conjugation',2,['prefix conjugation','prefix_conjugation','prefix conj.']);define('suffc.','suffix conjugation',2,['suffix conjugation','suffix_conjugation','suff. conj.']);define('ptcp.','participle',2,['participle','ptc.']);define('act. ptcp.','active participle',2,['active participle','act. ptc.']);define('pass. ptcp.','passive participle',2,['passive participle','pass. ptc.'])
for(const [text,title,aliases] of [['perf.','perfect',['perf','perfect','pf']],['impf.','imperfect',['impf','imperfect','ipf']],['wayq.','wayyiqtol',['wayq','wayyiqtol']],['pres.','present',['present','PRS']],['aor.','aorist',['aorist']],['fut.','future',['future']],['past','past',[]],['plupf.','pluperfect',['pluperfect']]] as Array<[string,string,string[]]>)define(text,title,3,aliases)
for(const [text,title,aliases] of [['impv.','imperative',['imperative','impv','imp.']],['ind.','indicative',['indicative']],['subj.','subjunctive',['subjunctive']],['opt.','optative',['optative']],['cond.','conditional',['conditional']],['pot.','potential',['potential']]] as Array<[string,string,string[]]>)define(text,title,4,aliases)
for(const [text,title] of [['act.','active'],['pass.','passive'],['mid.','middle'],['mp.','middle/passive']])define(text,title,5,[title,text==='mp.'?'MP':text])
for(const [text,title] of [['nom.','nominative'],['acc.','accusative'],['gen.','genitive'],['dat.','dative'],['voc.','vocative'],['abl.','ablative'],['loc.','locative'],['ins.','instrumental'],['erg.','ergative'],['abs.','absolute'],['cstr.','construct'],['emph.','emphatic'],['comp.','comparative'],['sup.','superlative']])define(text,title,['absolute','construct','emphatic'].includes(title)?9:['comparative','superlative'].includes(title)?10:6,[title,text==='cstr.'?'construct state':title])
for(const p of ['1','2','3'])define(p,`${p}${p==='1'?'st':p==='2'?'nd':'rd'} person`,7,[`${p}${p==='1'?'st':p==='2'?'nd':'rd'} person`,p+' person','p'+p,{'1':'first','2':'second','3':'third'}[p]!], 'person')
for(const [text,title,aliases] of [['m','masculine',['m.','masc']],['f','feminine',['f.','fem']],['c','common gender',['c.','common']],['n','neuter',['neuter']]] as Array<[string,string,string[]]>)define(text,title,7,[title,...aliases],'gender')
for(const [text,title,aliases] of [['s','singular',['sg.','singular','SING']],['p','plural',['pl.','plural']],['d','dual',['du.','dual']]] as Array<[string,string,string[]]>)define(text,title,8,aliases,'number')
// Standalone gender/number keep readable dictionary abbreviations; agreement fuses to 3ms.
const standalone:Record<string,string>={s:'sg.',p:'pl.',d:'du.',m:'m.',f:'f.',c:'c.',n:'neut.'}
// n. denotes noun; neuter is unambiguous when spelled out or inside 3ns.
entries.set('n',entries.get('noun')!)
const aliases=[...entries.keys()].sort((a,b)=>b.length-a.length)
const escaped=(value:string)=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const scanner=new RegExp(`^(${aliases.map(escaped).join('|')})(?:\\.)?(?=$|[\\s·.,])`,'i')
function one(value:string):MorphologyPart[]{
 const found:Array<Entry|MorphologyPart>=[];let rest=value.trim().replace(/^[·.\s]+/,'')
 while(rest){
  rest=rest.replace(/^[\s·.,]+/,'');if(!rest)break
  const suffixAgreement=rest.match(/^([123][mfcnb]?[spd])-suff(?=$|[\s·,.])/i)
  if(suffixAgreement){const agreement=one(suffixAgreement[1])[0];found.push({text:suffixAgreement[1].toLowerCase()+'-suff',title:[agreement?.title,'pronominal suffix'].filter(Boolean).join(' · ')});rest=rest.slice(suffixAgreement[0].length).replace(/^[\s·.,]+/,'');continue}
  const agreement=/^(1st|2nd|3rd)\s+person/i.test(rest)?null:rest.match(/^([123])([mfcnb])?(sg|pl|du|[spd])\.?($|[\s·,.])/i)
  if(agreement){const [,p,g,rawNumber]=agreement,n=rawNumber.toLowerCase()[0];found.push({text:p+(g??'')+n+'.',title:[entries.get(p)?.title,g?({m:'masculine',f:'feminine',c:'common gender',b:'both genders',n:'neuter'} as Record<string,string>)[g]:undefined,entries.get(n)?.title].filter(Boolean).join(' · '),order:7} as Entry);rest=rest.slice(agreement[0].length).replace(/^[\s·.,]+/,'');continue}
  const stem=rest.match(/^(G|D|N)(?=$|[\s·.])/);if(stem){found.push({text:stem[1],title:stem[1]+' stem',order:1} as Entry);rest=rest.slice(stem[0].length).replace(/^[\s·.]+/,'');continue}
  const match=rest.match(scanner)
  if(match){found.push(entries.get(match[1].toLowerCase().replace(/\.$/,''))!);rest=rest.slice(match[0].length).replace(/^[\s·.,]+/,'');continue}
  // Keep unrecognised notation intact. Never infer a linguistic analysis from spelling.
  const sourceChain=rest.match(/^((?:[a-zšŋĝḫ]+\.)*V(?:\.[a-zšŋĝḫ]+)*)(:~)?(?=$|[\s·])/u);if(sourceChain){found.push(...morphologyParts(sourceChain[0]));rest=rest.slice(sourceChain[0].length).replace(/^[\s·]+/,'');continue}
  const unknown=(rest.match(/^[^·]+/)?.[0]??rest),suffix=unknown.match(/^(.*?)[=]([A-Z]{2,})$/);if(suffix&&entries.has(suffix[2].toLowerCase())){found.push({text:suffix[1]},entries.get(suffix[2].toLowerCase())!);rest=rest.slice(unknown.length).replace(/^[\s·]+/,'');continue}const literal=unknown.trim();found.push({text:literal,...(literal==='~'?{title:'citation-form base (ORACC source placeholder)'}:/^[a-zšŋĝḫV]+-$/u.test(literal)?{title:literal==='ha-'?'modal prefix ha- (Sumerian)':`ORACC source prefix ${literal.slice(0,-1)}`}:{})});rest=rest.slice(unknown.length).replace(/^[\s·]+/,'')
 }
 const result:MorphologyPart[]=[];let run:Entry[]=[]
 const flush=()=>{
  const constructInfinitive=run.some(item=>item.title==='infinitive construct'),absoluteInfinitive=run.some(item=>item.title==='infinitive absolute')
  run=run.filter(item=>!(constructInfinitive&&item.title==='construct')&&!(absoluteInfinitive&&item.title==='absolute'))
  if(constructInfinitive)run=run.flatMap(item=>item.title==='infinitive construct'?[entries.get('inf')!,entries.get('construct')!]:[item])
  const persons=run.filter(item=>item.group==='person'),genders=run.filter(item=>item.group==='gender'),numbers=run.filter(item=>item.group==='number')
  if(persons.length===1&&genders.length<=1&&numbers.length<=1&&(genders.length||numbers.length)){
   const agreement=[...persons,...genders,...numbers]
   run=run.filter(item=>!agreement.includes(item))
   run.push({text:agreement.map(item=>item.text).join('')+'.',title:agreement.map(item=>item.title).join(' · '),order:7})
  }
  run.sort((a,b)=>a.order-b.order)
  result.push(...run.map(item=>item.group?{...item,text:standalone[item.text]??item.text}:item));run=[]
 }
 for(const item of found){if('order' in item)run.push(item as Entry);else{flush();result.push(item)}}flush()
 return result.filter((item,index)=>!index||item.text!==result[index-1].text).map(({text,title})=>({text:title&&!title.startsWith('ORACC')&&!title.includes('(Sumerian)')&&!title.includes('placeholder')?text.replace(/\./g,''):text,title}))
}
export function morphologyParts(value:unknown):MorphologyPart[]{
 if(typeof value!=='string'||!value.trim())return []
 // Sumerian prefix-chain notation is ordered morphology, not a verb/POS code.
 const chain=value.trim().match(/^((?:[a-zšŋĝḫ]+\.)*V(?:\.[a-zšŋĝḫ]+)*)(:~)?$/u)
 if(chain)return chain[1].split('.').map(text=>({text:text+'-',title:text==='ha'?'modal prefix ha- (Sumerian)':`ORACC source prefix ${text}`})).concat(chain[2]?[{text:'~',title:'citation-form base (ORACC source placeholder)'}]:[])
 // Alternatives and attached morphemes have their own scopes; never reorder across them.
 const chunks=value.split(/(\s+\/\s+|\s+\+\s+|\([^)]*\)|(?<![\w-])suffix:|(?<![\w-])suffix |(?<![\w-])suff\.?(?![a-z.])(?!\s*conj\.?)\s*)/i).filter(Boolean)
 const result:MorphologyPart[]=[]
 for(let index=0;index<chunks.length;index++){
  const part=chunks[index]
  if(/^\s*[+/]\s*$/.test(part)){result.push({text:part.trim()});continue}
  if(part.startsWith('(')){result.push({text:part});continue}
  if(/^(suffix[: ]|suff\.?\s*$)/i.test(part)){
   const following=chunks[index+1],agreement=following?one(following):[]
   if(agreement[0]?.title&&/^[123][mfcnb]?[spd]$/i.test(agreement[0].text)){
    result.push({...agreement[0],text:agreement[0].text+'-suff',title:agreement[0].title+' · pronominal suffix'},...agreement.slice(1));index++;continue
   }
   result.push({text:'suff',title:'pronominal suffix'});continue
  }
  result.push(...one(part))
 }
 return result
}
export function compactMorphology(value:unknown):string|undefined{
 const parts=morphologyParts(value);return parts.length?parts.map(item=>item.text).join(' · ').replace(/ · ([+/]) · /g,' $1 '):undefined
}
