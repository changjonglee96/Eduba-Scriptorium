import {DOMParser,type Node,type Element} from '@xmldom/xmldom'
import type {ContextToken,SourceTextMark} from '../../shared/types'

/** Source edition references explicitly cited by an IIP translation's TEI attrs. */
export function collectionSourceReferences(raw:string):{corresp:string[];ana:string[]}{
  const document=new DOMParser().parseFromString(raw,'application/xml')
  const root=document.documentElement
  const split=(value:string)=>value.trim().split(/\s+/u).map(target=>target.replace(/^#/u,'')).filter(Boolean)
  return {corresp:split(root?.getAttribute('corresp')??''),ana:split(root?.getAttribute('ana')??'')}
}

const MARKS:Record<string,[string,string]>={supplied:['*','Supplied text'],unclear:['?','Unclear text'],illegible:['?','Illegible text'],gap:['…','Gap'],above_line:['↑','Written above the line'],damage:['⌁','Damaged text'],del:['−','Deleted text'],add:['+','Added text'],surplus:['†','Surplus text'],app:['V','Variant reading'],choice:['V','Editorial reading']}

/** Project PGP editorial sigla to the same clickable manuscript-marker UI used
 * by DSS. The source SQLite remains untouched; source notation is retained in
 * each mark's popup text and attributes. */
// Consecutive characters carrying the same mark kinds form one display part of a word.
function wordParts(content:Array<{text:string;marks:SourceTextMark[]}>){
  const parts:Array<{text:string;kinds:string[]}>=[]
  let lastKey:string|undefined
  for(const char of content){const kinds=[...new Set(char.marks.map(mark=>mark.kind))],key=kinds.join(',');if(parts.length&&key===lastKey)parts[parts.length-1].text+=char.text;else{parts.push({text:char.text,kinds});lastKey=key}}
  return parts
}
function plainPgpLine(raw:string,prefix:string):{text:string;tokens:ContextToken[]}{
  const words=[...raw.matchAll(/\S+/gu)]
  return {text:raw,tokens:words.map((word,position)=>({id:`${prefix}:w${position+1}`,position:position+1,surface:word[0],trailer:raw.slice(word.index!+word[0].length,words[position+1]?.index??raw.length)}))}
}
const NO_MARKS:SourceTextMark[]=[]
// Without brackets, slashes or a dot run nothing in the projection can mark a line.
const hasPgpNotation=(raw:string)=>/[[\]()/]/.test(raw)||/\.\s*\./.test(raw)
/** The reading of a PGP line without building its tokens (search index). */
export const pgpLineText=(raw:string,prefix:string)=>hasPgpNotation(raw)?projectPgpLine(raw,prefix,true).text:raw
export function projectPgpLine(raw:string,prefix:string,textOnly=false):{text:string;tokens:ContextToken[]} {
  if(!hasPgpNotation(raw))return plainPgpLine(raw,prefix)
  type Range={start:number;end:number;markStart:number;markEnd:number;mark?:SourceTextMark;remove:number[]}
  const ranges:Range[]=[],stack:Array<{index:number;close:']'|')'}>=[],edgeMarks:Array<{offset:number;mark:SourceTextMark}>=[],allMarks:SourceTextMark[]=[],reserved=new Set<number>(),insertions=new Map<number,{text:string;mark:SourceTextMark}>()
  const makeMark=(kind:'supplied'|'unclear'|'illegible'|'gap'|'above_line'|'del',notation:string,notationType:string):SourceTextMark=>{
    const [symbol,title]=MARKS[kind]
    const interpretation=kind==='supplied'?'editorial restoration':kind==='gap'?'lacuna':kind==='del'?'deleted text':kind==='above_line'?'text written above the line':kind==='illegible'?'text present but unreadable':'uncertain restoration'
    const mark:SourceTextMark={id:`${prefix}:mark${allMarks.length+1}`,kind,symbol,title,attributes:{notation:notationType,interpretation},text:notation}
    allMarks.push(mark);return mark
  }
  for(let index=0;index<raw.length;index++){
    // PGP double brackets are a single deletion convention. Consume the whole
    // pair here so the inner brackets cannot also be mistaken for supplied text.
    if(raw.startsWith('[[' ,index)){
      const close=raw.indexOf(']]',index+2)
      if(close>=0){
        const mark=makeMark('del',raw.slice(index,close+2),'[[ ]]'),remove=[index,index+1,close,close+1]
        // Some diplomatic transcriptions nest supplied/unclear brackets or
        // above-line sigla inside a deleted span. The deletion mark already
        // covers that whole span, so strip those inner notation delimiters
        // while retaining their readable content instead of leaking glyphs.
        for(let inner=index+2;inner<close;inner++){
          if(raw[inner]==='['||raw[inner]===']')remove.push(inner)
          if(raw.startsWith('//',inner)){
            const innerClose=raw.indexOf('//',inner+2)
            if(innerClose>=0&&innerClose<close)remove.push(inner,inner+1,innerClose,innerClose+1)
          }else if(raw[inner]==='/'&&inner+2<close&&raw[inner+2]==='/'&&!/\s/u.test(raw[inner+1]))remove.push(inner,inner+2)
        }
        ranges.push({start:index,end:close+1,markStart:index+2,markEnd:close-1,mark,remove})
        for(const position of remove)reserved.add(position)
        index=close+1
        continue
      }
    }
    if(raw[index]==='[')stack.push({index,close:']'})
    else if(raw[index]==='('){
      const close=raw.indexOf(')',index+1),inside=close>=0?raw.slice(index+1,close):''
      // Princeton notes that Phase 1 documents sometimes use round brackets
      // in place of square editorial brackets; preserve ordinary (2-1)-style
      // line references and prose parentheses.
      if(close>=0&&!inside.includes('\n')&&/[\u0590-\u05ff\u0600-\u06ff.?]/u.test(inside))stack.push({index,close:')'})
    }
    else if((raw[index]===']'||raw[index]===')')&&stack.at(-1)?.close===raw[index]){
      const start=stack.pop()!.index,content=raw.slice(start+1,index),notation=raw.slice(start,index+1),kind=/[?]/u.test(content)?'unclear':/[\p{L}\p{N}]/u.test(content)?'supplied':'gap',delimiter=raw[start]==='('?['(',')']:['[',']'],mark=makeMark(kind,notation,kind==='gap'?`${delimiter[0]} ${delimiter[1]}`:`${delimiter[0]}text${delimiter[1]}`)
      const remove=kind==='gap'?Array.from({length:index-start+1},(_,offset)=>start+offset):[start,index]
      ranges.push({start,end:index,markStart:kind==='gap'?start:start+1,markEnd:kind==='gap'?index:index-1,mark,remove});for(const position of remove)reserved.add(position)
      if(kind==='gap')insertions.set(start,{text:'…',mark})
    }
  }
  const addDelimited=(start:number,end:number,contentStart:number,contentEnd:number,remove:number[],kind:'above_line',notationType:string)=>{
    if(start<0||end<start||[...Array(end-start+1)].some((_,offset)=>reserved.has(start+offset))||ranges.some(range=>range.start<=end&&range.end>=start))return
    const mark=makeMark(kind,raw.slice(start,end+1),notationType);ranges.push({start,end,markStart:contentStart,markEnd:contentEnd,mark,remove});for(const position of remove)reserved.add(position)
  }
  // PGP: //word// marks a word and /x/ a single letter written above the line.
  for(const match of raw.matchAll(/\/\/([^/\n]+?)\/\//gu)){
    const start=match.index!,end=start+match[0].length-1
    addDelimited(start,end,start+2,end-2,[start,start+1,end-1,end],'above_line','// //')
  }
  for(const match of raw.matchAll(/\/([^/\s])\//gu)){
    const start=match.index!,end=start+match[0].length-1
    addDelimited(start,end,start+1,end-1,[start,end],'above_line','/ /')
  }
  // Dots outside brackets denote letters visible on the line but unreadable.
  for(const match of raw.matchAll(/(?<!\S)(?:\.\s*){2,}(?!\S)/gu)){
    const start=match.index!,end=start+match[0].length-1
    if([...Array(end-start+1)].some((_,offset)=>reserved.has(start+offset))||ranges.some(range=>range.start<=end&&range.end>=start))continue
    const mark=makeMark('illegible',match[0],'unbracketed dot sequence');ranges.push({start,end,markStart:start,markEnd:end,mark,remove:[]})
  }
  // Convert unpaired bracket glyphs too, rather than leaking raw editorial
  // punctuation into the reading. Only the documented line-edge positions
  // receive a lacuna interpretation; other unmatched marks stay explicitly
  // unresolved in the popup.
  const first=raw.search(/\S/u);let last=raw.length-1
  while(last>=0&&/\s/u.test(raw[last]))last--
  const pairedPositions=new Set<number>(ranges.flatMap(range=>range.remove))
  for(const {index} of stack){
    if(pairedPositions.has(index))continue
    const symbol=raw[index],lineEdge=index===first||index===last,mark=makeMark('gap',symbol,lineEdge?'line-edge bracket':'unpaired bracket')
    if(index===first){mark.title='Missing text at line start';mark.attributes.interpretation='the line beginning is torn off'}
    else if(index===last){mark.title='Missing text at line end';mark.attributes.interpretation='the remainder of the line is torn off'}
    else{mark.title='Unresolved bracket notation';mark.attributes.interpretation='unpaired source mark; meaning uncertain'}
    edgeMarks.push({offset:index,mark});pairedPositions.add(index)
  }
  for(let index=0;index<raw.length;index++)if((raw[index]===']'||raw[index]===')')&&!pairedPositions.has(index)&&!ranges.some(range=>range.end===index)){
    const lineEdge=index===first||index===last,mark=makeMark('gap',raw[index],lineEdge?'line-edge bracket':'unpaired bracket')
    if(index===first){mark.title='Missing text at line start';mark.attributes.interpretation='the line beginning is torn off'}
    else if(index===last){mark.title='Missing text at line end';mark.attributes.interpretation='the remainder of the line is torn off'}
    else{mark.title='Unresolved bracket notation';mark.attributes.interpretation='unpaired source mark; meaning uncertain'}
    edgeMarks.push({offset:index,mark});pairedPositions.add(index)
  }
  // Most lines carry no editorial notation: their reading is the raw line.
  if(!ranges.length&&!edgeMarks.length&&!insertions.size)return plainPgpLine(raw,prefix)
  // Indexing needs the projected reading only, without per-character or token metadata.
  if(textOnly){
    let text=''
    for(let i=0;i<raw.length;i++){
      text+=insertions.get(i)?.text??''
      if(!pairedPositions.has(i)&&!reserved.has(i))text+=raw[i]
    }
    return {text,tokens:[]}
  }
  // Marks per source offset, in range order then edge order (one pass per range, not per character).
  const marksAt:Array<SourceTextMark[]|undefined>=new Array(raw.length)
  for(const range of ranges)if(range.mark)for(let index=Math.max(0,range.markStart);index<=range.markEnd&&index<raw.length;index++)(marksAt[index]??=[]).push(range.mark)
  for(const item of edgeMarks)(marksAt[item.offset]??=[]).push(item.mark)
  const chars:Array<{text:string;marks:SourceTextMark[]}>=[],offsetMap:number[]=[]
  for(let index=0;index<raw.length;index++){
    offsetMap[index]=chars.length
    const insertion=insertions.get(index)
    if(insertion)chars.push({text:insertion.text,marks:[insertion.mark]})
    if(pairedPositions.has(index))continue
    if(!reserved.has(index))chars.push({text:raw[index],marks:marksAt[index]??NO_MARKS})
  }
  offsetMap[raw.length]=chars.length
  const text=chars.map(char=>char.text).join(''),words=[...text.matchAll(/\S+/gu)]
  // A gap belongs to the first word at or after it (else the last word).
  const gapOwners=edgeMarks.map(item=>{const offset=offsetMap[item.offset]??0,target=words.findIndex(candidate=>candidate.index!>=offset);return {owner:target>=0?target:words.length-1,mark:item.mark}})
  const tokens=words.map((word,position):ContextToken=>{
    const start=word.index!,end=start+word[0].length,content=chars.slice(start,end),marks=new Map<string,SourceTextMark>()
    for(const char of content)for(const mark of char.marks)marks.set(mark.id,mark)
    for(const item of gapOwners)if(item.owner===position)marks.set(item.mark.id,item.mark)
    return {id:`${prefix}:w${position+1}`,position:position+1,surface:word[0],trailer:text.slice(end,words[position+1]?.index??text.length),...(marks.size?{sourceTextMarks:[...marks.values()].map(mark=>({...mark})),sourceTextParts:wordParts(content)}:{})}
  })
  return {text,tokens}
}

/** Interpret the retained EpiDoc XML without dropping nested editing marks.
 * Output text follows the source builder's whitespace/lb projection. */
export function projectCollectionXml(raw:string,prefix:string):Array<{label:string;text:string;tokens:ContextToken[]}>{
  const document=new DOMParser().parseFromString(raw,'application/xml')
  type Char={text:string;marks:SourceTextMark[]}
  const chars:Char[]=[],pending:SourceTextMark[]=[],allMarks:SourceTextMark[]=[],stack:SourceTextMark[]=[]
  const append=(text:string)=>{for(const char of text){const markers=[...stack];if(pending.length&&!/\s/u.test(char))markers.push(...pending.splice(0));chars.push({text:char,marks:markers});for(const mark of stack)mark.text+=char}}
  const walk=(node:Node)=>{
    if(node.nodeType===3||node.nodeType===4){append(node.nodeValue??'');return}
    const name=node.localName??node.nodeName.replace(/^.*:/,'')
    if(name==='lb'){append('\n');return}
    let mark:SourceTextMark|undefined
    if(MARKS[name]){
      const attrs:Record<string,string>={},element=node as Element
      for(let index=0;index<element.attributes.length;index++){const attr=element.attributes.item(index)!;attrs[attr.name]=attr.value}
      mark={id:`${prefix}:mark${allMarks.length+1}`,kind:name,symbol:MARKS[name][0],title:MARKS[name][1],attributes:attrs,text:''};allMarks.push(mark);stack.push(mark)
    }
    for(let child=node.firstChild;child;child=child.nextSibling)walk(child)
    if(mark){stack.pop();if(!mark.text.trim())pending.push(mark)}
  }
  if(!document.documentElement)return []
  walk(document.documentElement)
  if(pending.length){const last=[...chars].reverse().find(char=>!(/\s/u.test(char.text)));last?.marks.push(...pending)}
  const lines:Char[][]=[[]]
  for(const char of chars){if(char.text==='\n')lines.push([]);else lines.at(-1)!.push(char)}
  const normalized=lines.map(line=>{
    const output:Char[]=[];let whitespace:Char|undefined
    for(const char of line){if(/\s/u.test(char.text)){if(output.length)whitespace={text:' ',marks:char.marks};continue}if(whitespace){output.push(whitespace);whitespace=undefined}output.push(char)}
    return output
  })
  while(normalized.length&&!normalized[0].length)normalized.shift()
  while(normalized.length&&!normalized.at(-1)!.length)normalized.pop()
  return normalized.flatMap((line,index)=>{
    const text=line.map(char=>char.text).join('');if(!text)return []
    const id=`${prefix}:l${index+1}`,words=[...text.matchAll(/\S+/gu)]
    const tokens=words.map((word,position):ContextToken=>{
      const start=word.index!,content=line.slice(start,start+word[0].length),marks=[...new Map(content.flatMap(char=>char.marks).map(mark=>[mark.id,mark])).values()]
      return {id:`${id}:w${position+1}`,position:position+1,surface:word[0],trailer:text.slice(start+word[0].length,words[position+1]?.index??text.length),...(marks.length?{sourceTextMarks:marks.map(mark=>({...mark,text:mark.text.trim()})),sourceTextParts:wordParts(content)}:{})}
    })
    return [{label:String(index+1),text,tokens}]
  })
}
