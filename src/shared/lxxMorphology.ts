// CATSS/LXX Robinson codes. Decode recognised components only; retain unusual source codes verbatim.
const pos:Record<string,string>={N:'noun',A:'adjective',V:'verb',D:'adverb',C:'conjunction',P:'preposition',X:'particle',I:'interjection',M:'number',RA:'article',RD:'demonstrative pronoun',RP:'personal pronoun',RR:'relative pronoun',RI:'interrogative pronoun',RX:'indefinite pronoun',RC:'reciprocal pronoun',RF:'reflexive pronoun'}
const cases:Record<string,string>={N:'nominative',G:'genitive',D:'dative',A:'accusative',V:'vocative'}
const numbers:Record<string,string>={S:'singular',P:'plural',D:'dual'}
const genders:Record<string,string>={M:'masculine',F:'feminine',N:'neuter',C:'common'}
// CATSS uses X=perfect and Y=pluperfect (confirmed against the source tense columns).
const tenses:Record<string,string>={P:'present',I:'imperfect',F:'future',A:'aorist',X:'perfect',Y:'pluperfect'}
const voices:Record<string,string>={A:'active',M:'middle',P:'passive',D:'middle deponent',O:'passive deponent',N:'middle/passive deponent',E:'middle/passive'}
const moods:Record<string,string>={I:'indicative',S:'subjunctive',O:'optative',D:'imperative',N:'infinitive',P:'participle'}
function nominal(code:string):string[]|undefined{
  if(code.length===1)return cases[code]?[cases[code]]:numbers[code]?[numbers[code]]:undefined
  const match=code.match(/^([NGDAV])([SPD])([MFNC])?([CS])?$/)
  return match?[cases[match[1]],numbers[match[2]],...(match[3]?[genders[match[3]]]:[]),...(match[4]?[match[4]==='C'?'comparative':'superlative']:[])]:undefined
}
export function readableLxxMorphology(value:string|undefined):string|undefined{
  if(!value)return value
  if(value.includes('+')){
    const [heads,tail]=value.split('.'),parts=heads.split('+'),decoded=parts.map((head,index)=>readableLxxMorphology(head+(index===parts.length-1&&tail?'.'+tail:'')))
    return decoded.some((item,index)=>item===parts[index]+(index===parts.length-1&&tail?'.'+tail:''))?value:decoded.join(' + ')
  }
  const match=value.match(/^([A-Z]+)(?:\.(.+))?$/),kind=match&&pos[match[1]]
  if(!match||!kind)return value
  if(!match[2])return kind
  const code=match[2]
  if(match[1]!=='V'){
    const fields=nominal(code)
    return fields?[kind,...fields].join(' · '):value
  }
  const verb=code.match(/^(2?)([PIFAXY])([AMPDONE])([ISODNP])(.*)$/)
  if(!verb)return value
  const [,second,tense,voice,mood,tail]=verb,fields=[kind,`${second?'second ':''}${tenses[tense]}`,voices[voice],moods[mood]]
  if(tail){
    const person=tail.match(/^([123])([SPD])$/),declension=nominal(tail)
    if(person)fields.push(`${person[1]}${person[1]==='1'?'st':person[1]==='2'?'nd':'rd'} person`,numbers[person[2]])
    else if(declension)fields.push(...declension)
    else return value
  }
  return fields.join(' · ')
}

/** Compact correspondence rows show POS once, followed by inflection. */
export function lxxCorrespondenceAnalysis(partOfSpeech?:string,morphology?:string):string{
  const part=readableLxxMorphology(partOfSpeech)?.trim()
  const fields=readableLxxMorphology(morphology)?.split(' · ')??[]
  if(part&&part.toLowerCase().split(/\s*[,;]\s*/u).includes(fields[0]?.trim().toLowerCase()))fields.shift()
  return [part,...fields].filter(Boolean).join(' · ')
}
