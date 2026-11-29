// Egyptian morphology in dictionary abbreviations. Two source forms: AES/TLA JSON ({"pos":"substantive","genus":"masculine",…}) and
// Universal Dependencies features (Gender=Masc|Number=Sing). "subst. m. sg. st. abs.", "vb. 3-lit. suff. conj.", "pers. pron. 3 m. sg. suff.".
const AES:Record<string,Record<string,string>>={
  pos:{substantive:'subst.',verb:'vb.',preposition:'prep.',adjective:'adj.',epitheton_title:'epith.',particle:'partcl.',numeral:'num.',adverb:'adv.',interjection:'interj.',unknown:'',undefined:'',pronoun:'',entity_name:''},
  pronoun:{personal_pronoun:'pers. pron.',demonstrative_pronoun:'dem. pron.',relative_pronoun:'rel. pron.',interrogative_pronoun:'interr. pron.'},
  name:{gods_name:'DN',person_name:'PN',kings_name:'royal name',place_name:'TN',artifact_name:'artifact name',org_name:'org. name',animal_name:'animal name'},
  adjective:{nisbe_adjective_preposition:'nisbe (prep.)',nisbe_adjective_substantive:'nisbe (subst.)'},
  adverb:{prepositional_adverb:'prep. adv.'},
  particle:{particle_enclitic:'encl.',particle_nonenclitic:'non-encl.'},
  inflection:{suffixConjugation:'suff. conj.','suffixConjugation;special':'suff. conj. (special)',infinitive:'inf.',participle:'ptcp.',pseudoParticiple:'pseudopart.',imperative:'imp.',relativeform:'rel. form'},
  voice:{active:'',passive:'pass.'},
  genus:{masculine:'m.',feminine:'f.',commonGender:'c.'},
  numerus:{singular:'sg.',plural:'pl.',dual:'du.',substantive_masc:'m.',substantive_fem:'f.'},
  status:{st_absolutus:'st. abs.',st_pronominalis:'st. pron.',st_constructus:'st. cstr.'},
}
const AES_ORDER=['pos','pronoun','name','adjective','adverb','particle','verbalClass','inflection','voice','morphology','genus','numerus','status']
const verbalClass=(value:string)=>value.replace(/^verb_/,'').replace(/^caus_/,'caus. ').replace(/_/g,' ')+'.'
const morpheme=(value:string)=>value==='prefixed'?'(prefixed)':value==='geminated'?'(gem.)':`(.${value.replace(/-morpheme$/,'')})`
function aes(fields:Record<string,unknown>){
  const keys=[...AES_ORDER,...Object.keys(fields).filter(key=>!AES_ORDER.includes(key))]
  // A subtype (pronoun, adverb, particle kind) already names the part of speech.
  const subtype=['pronoun','adverb'].some(key=>typeof fields[key]==='string'&&fields[key])
  return keys.flatMap(key=>{
    if(key==='pos'&&subtype)return []
    const value=typeof fields[key]==='string'?String(fields[key]).trim():''
    if(!value)return []
    const label=key==='verbalClass'?verbalClass(value):key==='morphology'?morpheme(value):AES[key]?.[value]??value.replace(/_/g,' ')
    return label?[label]:[]
  }).join(' ')
}
const UD:Record<string,Record<string,string>>={
  Gender:{Masc:'m.',Fem:'f.',Com:'c.'},Number:{Sing:'sg.',Plur:'pl.',Dual:'du.',Coll:'coll.'},
  PronType:{Prs:'pers. pron.',Dem:'dem. pron.',Rel:'rel. pron.',Int:'interr. pron.',Emp:'emph. pron.'},PronClass:{Suffix:'suff.',Dep:'dep.',Ind:'indep.'},
  Poss:{Yes:'poss.'},Reflex:{Yes:'refl.'},NameType:{God:'DN',King:'royal name',Place:'TN',Epith:'epith.'},
  Case:{Abl:'abl.',All:'all.',Ben:'ben.',Cau:'caus.',Cmp:'comp.',Com:'com.',Dat:'dat.',Dis:'distr.',Ela:'elat.',Equ:'equ.',Ess:'ess.',Gen:'gen.',Ins:'instr.',Lat:'lat.',Loc:'loc.',Par:'part.',Sub:'subl.',Sup:'superl.',Tem:'temp.'},
  StatPrep:{Pron:'st. pron.',Cons:'st. cstr.'},AdvType:{Deg:'adv. (degree)',Loc:'adv. (place)',Man:'adv. (manner)',Mod:'adv. (modal)',Tim:'adv. (time)'},
  VerbClass:{'2aeinf':'2-inf.','2aered':'2-red.','2lit':'2-lit.','3aeinf':'3-inf.','3aered':'3-red.','3lit':'3-lit.','4aeinf':'4-inf.','4lit':'4-lit.','5aeinf':'5-inf.','5lit':'5-lit.',Anom:'anom.',Def:'def.',Caus2aered:'caus. 2-red.',Caus2lit:'caus. 2-lit.',Caus3aeinf:'caus. 3-inf.',Caus3lit:'caus. 3-lit.',Caus4aeinf:'caus. 4-inf.',Caus4lit:'caus. 4-lit.',Caus5lit:'caus. 5-lit.'},
  VerbType:{Aux:'aux.'},VerbForm:{Conv:'conv.',Fin:'',Inf:'inf.',Part:'ptcp.',Vnoun:'vb. noun'},Conjug:{Suffix:'suff. conj.',AfroAsia:'prefix conj.'},
  SubForm:{AbstRel:'abstr. rel. form',Pred:'pred.',RelForm:'rel. form'},Aspect:{Hab:'hab.',Perf:'perf.',Prosp:'prosp.',Stat:'stat.'},
  Tense:{Fut:'fut.',Past:'past',Pres:'pres.'},Mood:{Cnd:'cond.',Imp:'imp.',Ind:'',Pot:'pot.',Sub:'subj.'},Voice:{Act:'',Pass:'pass.'},Polarity:{Neg:'neg.'},
  PartType:{Emp:'emph. partcl.',Int:'interr. partcl.',Mod:'mod. partcl.',Neg:'neg. partcl.'},NumType:{Card:'card. num.',Ord:'ord. num.'},Nisba:{DePrep:'nisbe (prep.)',DeNom:'nisbe (subst.)'},
  Nominal:{Yes:'nominal'},Prefix:{Yodh:'j-prefix'},Foreign:{Yes:'foreign'},Typo:{Yes:'(typo)'},
  ExtPos:{ADJ:'as adj.',ADP:'as prep.',ADV:'as adv.',INTJ:'as interj.',PRON:'as pron.',SCONJ:'as conj.'},
}
const UD_ORDER=['NameType','PronType','PartType','AdvType','NumType','Nisba','VerbType','VerbClass','Conjug','VerbForm','SubForm','Aspect','Tense','Mood','Voice','Polarity','Nominal','Person','Gender','Number','Case','StatPrep','PronClass','Poss','Reflex','Prefix','ExtPos','Foreign','Typo']
function ud(text:string){
  const fields=new Map(text.split('|').map(pair=>pair.split('=') as [string,string]))
  const keys=[...UD_ORDER,...[...fields.keys()].filter(key=>!UD_ORDER.includes(key))]
  return keys.flatMap(key=>{const value=fields.get(key);if(!value)return [];const label=key==='Person'?value:UD[key]?.[value]??`${key}=${value}`;return label?[label]:[]}).join(' ')
}
function one(text:string){
  if(text.startsWith('{')){try{const parsed=JSON.parse(text);return parsed&&typeof parsed==='object'&&!Array.isArray(parsed)?aes(parsed as Record<string,unknown>):text}catch{return text}}
  return /^[A-Z][A-Za-z]*=/.test(text)?ud(text):text
}
/** One analysis, or several joined by commas (a word with more than one source analysis). */
export function readableEgyptianMorphology(value:unknown):string|undefined{
  const text=typeof value==='string'?value.trim():''
  if(!text)return undefined
  const readings=[...new Set(text.split(/,(?=\{|[A-Z][A-Za-z]*=)/).map(part=>one(part.trim())).filter(Boolean))]
  return readings.length?readings.join(' / '):undefined
}
