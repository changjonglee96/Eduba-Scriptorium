import type {ContextToken} from '../../../shared/types'

export interface SourceTextPart {text:string;token?:ContextToken}
const alignmentIgnored=/[⸢⸣⌈⌉\[\]]/u
// Fold only presentation variants; the displayed source substring and token identity stay intact.
const alignmentFold=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').replace(/[⸢⸣⌈⌉\[\]]/gu,'').replace(/[‐‑‒–—−]/gu,'-').replace(/[⁄∕]/gu,'/').replace(/\+/gu,'').replace(/[‘’ʼ]/gu,"'").toLocaleLowerCase('en')
// Characters repeat across a chapter: fold each distinct one once.
const foldedCharacters=new Map<string,string>()
const foldCharacter=(character:string)=>{let folded=foldedCharacters.get(character);if(folded===undefined){folded=alignmentFold(character);foldedCharacters.set(character,folded)}return folded}
const alignmentProjection=(value:string)=>{let folded='';const starts:number[]=[],ends:number[]=[];for(let offset=0;offset<value.length;){const character=String.fromCodePoint(value.codePointAt(offset)!),end=offset+character.length,normalized=foldCharacter(character);for(const unit of normalized){folded+=unit;starts.push(offset);ends.push(end)}offset=end}return{folded,starts,ends}}
// Readers re-render on every selection or toggle: the alignment of a unit's text and tokens is computed once.
const aligned=new WeakMap<ContextToken[],Map<string,SourceTextPart[]>>()
export const sourceTextParts=(text:string,tokens:ContextToken[]):SourceTextPart[]=>{
  let byText=aligned.get(tokens);if(!byText){byText=new Map();aligned.set(tokens,byText)}
  let parts=byText.get(text);if(!parts){parts=alignParts(text,tokens);byText.set(text,parts)}
  return parts
}
const alignParts=(text:string,tokens:ContextToken[]):SourceTextPart[]=>{
  const parts:SourceTextPart[]=[],ordered=[...tokens].filter(token=>token.surface).sort((a,b)=>a.position-b.position),projection=alignmentProjection(text)
  type Match={token:ContextToken;start:number;end:number};type State={cursor:number;matches:Match[]}
  let states:State[]=[{cursor:0,matches:[]}]
  const candidates=ordered.map(token=>{
    const found:Array<{start:number;end:number}>=[]
    // Consume marked source surfaces intact so the apparatus can resolve both brackets.
    if(token.dssSigns||token.sourceTextParts||token.egyptianTeiRawXml||/^\[(?:\.{3}|…)\]$/.test(token.surface)){for(let at=text.indexOf(token.surface);at>=0;at=text.indexOf(token.surface,at+1))found.push({start:at,end:at+token.surface.length});if(found.length)return found}
    const needle=alignmentFold(token.surface);if(!needle)return found
    for(let at=projection.folded.indexOf(needle);at>=0;at=projection.folded.indexOf(needle,at+1)){let start=projection.starts[at],end=projection.ends[at+needle.length-1];while(end<text.length&&alignmentIgnored.test(text[end]))end++;found.push({start,end})}
    return found
  })
  for(let tokenIndex=0;tokenIndex<ordered.length;tokenIndex++){
    const next:State[]=[];for(const state of states){next.push(state);for(const candidate of candidates[tokenIndex])if(candidate.start>=state.cursor)next.push({cursor:candidate.end,matches:[...state.matches,{token:ordered[tokenIndex],...candidate}]})}
    next.sort((a,b)=>a.cursor-b.cursor||b.matches.length-a.matches.length);states=[];let best=-1;for(const state of next)if(state.matches.length>best){states.push(state);best=state.matches.length}
  }
  const selected=states.sort((a,b)=>b.matches.length-a.matches.length||a.cursor-b.cursor)[0]?.matches??[];let cursor=0
  for(const match of selected){if(match.start>cursor)parts.push({text:text.slice(cursor,match.start)});parts.push({text:text.slice(match.start,match.end),token:match.token});cursor=match.end}
  if(cursor<text.length)parts.push({text:text.slice(cursor)});return parts.length?parts:[{text}]
}
