import {parseCatssNote,type CatssNote} from './catssNotes'
import type {CatssLxxToken} from './types'

const GREEK:Record<string,string>={A:'α',B:'β',G:'γ',D:'δ',E:'ε',Z:'ζ',H:'η',Q:'θ',I:'ι',K:'κ',L:'λ',M:'μ',N:'ν',C:'ξ',O:'ο',P:'π',R:'ρ',S:'σ',T:'τ',U:'υ',F:'φ',X:'χ',Y:'ψ',W:'ω'}
const MARKS:Record<string,string>={'(':'\u0314',')':'\u0313','/':'\u0301','\\':'\u0300','=':'\u0342','+':'\u0308','|':'\u0345'}

/** Conversion is confined to the Greek quotation in a CATSS note, never corpus identities. */
export function catssEditorialGreek(raw:string):string{
  const body=raw.replace(/^\{(?:\.{2,}[\^~pdr]?|c)?/,'').replace(/\}$/,'').replace(/\{[^{}]*\}|\[[^\[\]]*\]|<[^<>]*>/g,' ').replace(/[\^~#]/g,' ')
  return body.replace(/\*?[A-Z][A-Z()*\/\\=+|']*/g,beta=>{
    let upper=false;const letters:string[]=[]
    for(const char of beta){if(char==='*'){upper=true;continue}if(GREEK[char]){letters.push(upper?GREEK[char].toUpperCase():GREEK[char]);upper=false}else if(MARKS[char]&&letters.length){letters[letters.length-1]+=MARKS[char]}else if(char==="'"){letters.push('’')}else return beta}
    return letters.join('').replace(/σ(?=[\p{M}]*[’]?$)/u,'ς').normalize('NFC')
  }).replace(/\s+/g,' ').trim()
}

export function catssEditorialNote(raw:string,side:CatssNote['side']='greek'):CatssNote{
  const note=parseCatssNote(raw,side)
  if(!raw.startsWith('{')||side!=='greek')return note
  const excerpt=catssEditorialGreek(raw)
  return /\p{Script=Greek}/u.test(excerpt)?{...note,description:`${note.description}: ${excerpt}`}:note
}

/** Balanced outer spans retain nested notes; unmatched braces are left unresolved. */
export function catssBraceSpans(raw:string){
  const spans:Array<{start:number;end:number;raw:string}>=[];let depth=0,start=0
  for(let i=0;i<raw.length;i++){if(raw[i]==='{'){if(depth++===0)start=i}else if(raw[i]==='}'&&depth>0&&--depth===0)spans.push({start,end:i+1,raw:raw.slice(start,i+1)})}
  return spans
}

/** Reproduce the builder's lexical mask without losing source character offsets.
 * The builder removes innermost braces only, leaving outer fragments as lexical members.
 * Masking first prevents a repeated real word from matching the same word in a removed note.
 */
function lexicalPositions(raw:string){
  let masked=raw.replace(/\{[^{}]*\}|\[[^\[\]]*\]|<[^<>]*>/g,match=>' '.repeat(match.length))
  masked=masked.replace(/\^\^\^|\^|~~~|''|#/g,match=>' '.repeat(match.length)).replace(/^--\+|^---/,'   ')
  return [...masked.matchAll(/\S+/g)].flatMap(match=>{
    const part=match[0]
    if(['---','--+','--','?'].includes(part)||part.startsWith('.')||/[a-z]/.test(part))return []
    const value=part.replace(/\*/g,'').replace(/^\?+|\?+$/g,'')
    return value&&!/^[’'`~^]+$/.test(value)?[{value,start:match.index,end:match.index+part.length}]:[]
  })
}

export function classifyCatssEditorialMembers(raw:string,members:Array<{id:number;order:number;raw:string}>){
  const result=classifyCatssEditorialBlock([{id:1,raw,members}])
  return {...result,notes:result.notesByGroup.get(1)??[]}
}

/** Continuation lines (#) can split a single note across several alignment groups. */
export function classifyCatssEditorialBlock(groups:Array<{id:number;raw:string;members:Array<{id:number;order:number;raw:string}>}>){
  const combined=groups.map(group=>group.raw).join('\n'),spans=catssBraceSpans(combined)
  const hiddenMemberIds:number[]=[],unresolvedMemberIds:number[]=[],malformedMemberIds:number[]=[],displayOverrides=new Map<number,string>(),owners=new Map<number,number>(),notesByGroup=new Map<number,CatssNote[]>();let offset=0
  for(const group of groups){
    const positions=lexicalPositions(group.raw)
    for(const member of group.members){
      const position=positions[member.order-1]
      if(!position||position.value!==member.raw){unresolvedMemberIds.push(member.id);continue}
      const index=spans.findIndex(span=>position.start+offset<span.end&&position.end+offset>span.start)
      if(index>=0){hiddenMemberIds.push(member.id);if(!owners.has(index))owners.set(index,group.id)}
      else if(/[{}]/.test(member.raw)){
        // A missing source delimiter cannot justify deleting Greek words.
        // Move the broken notation to a note and retain its readable lexical text.
        const excerpt=catssEditorialGreek(member.raw),hasGreek=/\p{Script=Greek}/u.test(excerpt)
        malformedMemberIds.push(member.id)
        if(hasGreek)displayOverrides.set(member.id,excerpt);else hiddenMemberIds.push(member.id)
        const notes=notesByGroup.get(group.id)??[]
        notes.push({raw:member.raw,symbol:'…',description:`Incomplete CATSS editorial notation${hasGreek?': '+excerpt:''}`,side:'greek',undocumented:false,uncertain:true})
        notesByGroup.set(group.id,notes)
      }
    }
    offset+=group.raw.length+1
  }
  for(const [index,id] of owners){const notes=notesByGroup.get(id)??[];notes.push(catssEditorialNote(spans[index].raw));notesByGroup.set(id,notes)}
  return {hiddenMemberIds,unresolvedMemberIds,malformedMemberIds,displayOverrides,notesByGroup}
}


/** Only display members are removed. Canonical Greek words and lexical links remain intact. */
export function moveCatssEditorialMembers(tokens:CatssLxxToken[],hidden:Set<number>,overrides=new Map<number,string>()):CatssLxxToken[]{
  const retained:CatssLxxToken[]=tokens.filter(token=>!hidden.has(token.memberId)).map(token=>({...token,surface:overrides.get(token.memberId)??token.surface,notes:token.notes?[...token.notes]:undefined}))
  for(let index=0;index<tokens.length;index++){
    const removed=tokens[index];if(!hidden.has(removed.memberId)||!removed.notes?.length)continue
    let anchor:CatssLxxToken|undefined=retained.find(token=>token.alignmentGroupId===removed.alignmentGroupId)
      ??tokens.slice(index+1).find(token=>!hidden.has(token.memberId)&&!token.placeholder)
      ??[...retained].reverse().find(token=>!token.placeholder)??retained[0]
    anchor=anchor?retained.find(token=>token.memberId===anchor!.memberId):undefined
    if(!anchor){anchor={...removed,id:-removed.alignmentGroupId,memberId:-removed.alignmentGroupId,surface:'—',placeholder:true,notes:[]};retained.push(anchor)}
    const notes=anchor.notes??=[]
    for(const note of removed.notes)if(!notes.some(item=>item.raw===note.raw&&item.side===note.side))notes.push(note)
  }
  return retained
}
