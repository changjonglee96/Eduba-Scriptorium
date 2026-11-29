/** Display projection of preserved AED-TEI XML. The AES transcription and source XML stay unchanged. */
export const EGYPTIAN_MARKS = {
  supplied: {symbol:'*',title:'Supplied text'},
  damage: {symbol:'⌁',title:'Damaged text'},
  unclear: {symbol:'?',title:'Unclear text'},
  del: {symbol:'−',title:'Deleted text'},
  add: {symbol:'+',title:'Added text'},
  gap: {symbol:'…',title:'Gap'},
  surplus: {symbol:'‖',title:'Surplus text'},
} as const
type Kind=keyof typeof EGYPTIAN_MARKS
type Mark={kind:Kind;start:number;end:number;text:string;attributes:Array<[string,string]>;depth:number}
export type EgyptianTextRun={text:string;faded:boolean;deleted:boolean}
export type EgyptianTextPresentation={symbols:string;rows:Array<[string,string]>;runs:EgyptianTextRun[];aligned:boolean}

// AES serializes the same TEI spans with these editorial delimiters. Hide editorial delimiters only when they match a TEI span.
// A full audit of the 150,089 migrated mark-bearing words confirmed exact text equality after removing only these characters.
const AES_DELIMITERS=new Set(Array.from('[]⸢⸣(){}⟦⟧⟨⟩〈〉⸮?⸌⸍'))
const EDITORIAL_PAIRS=new Map([
  [']','['],['⸣','⸢'],['?','⸮'],[')','('],['〉','〈'],['⟩','⟨'],['}','{'],
])
const OPENING_BY_MARK:Partial<Record<Kind,string[]>>={
  supplied:['[','(','〈','⟨'],
  damage:['⸢'],
  unclear:['⸮'],
  surplus:['{'],
}
const plain=(surface:string):EgyptianTextPresentation=>({symbols:'',rows:[],runs:[{text:surface,faded:false,deleted:false}],aligned:false})

export function egyptianTextPresentation(surface:string,rawXml?:string):EgyptianTextPresentation {
  if(!rawXml)return plain(surface)
  const doc=new DOMParser().parseFromString(rawXml,'application/xml')
  if(doc.querySelector('parsererror'))return plain(surface)
  const characters:string[]=[],marks:Mark[]=[]
  const walk=(node:Node,depth:number)=>{
    if(node.nodeType===Node.TEXT_NODE){characters.push(...Array.from(node.nodeValue??''));return}
    if(node.nodeType!==Node.ELEMENT_NODE)return
    const element=node as Element,tag=element.localName
    if(tag==='fs')return // linguistic features, not manuscript text
    const kind=Object.hasOwn(EGYPTIAN_MARKS,tag)?tag as Kind:undefined
    const start=characters.length
    const mark=kind?{kind,start,end:start,text:'',attributes:Array.from(element.attributes).map(attribute=>[attribute.name,attribute.value] as [string,string]),depth}:undefined
    if(mark)marks.push(mark) // source order, including nested elements
    for(const child of Array.from(element.childNodes))walk(child,depth+(kind?1:0))
    if(mark){mark.end=characters.length;mark.text=characters.slice(start,mark.end).join('')}
  }
  walk(doc.documentElement,0)
  if(!marks.length)return plain(surface)
  const symbols=(Object.keys(EGYPTIAN_MARKS) as Kind[]).filter(kind=>marks.some(mark=>mark.kind===kind)).map(kind=>EGYPTIAN_MARKS[kind].symbol).join('')
  const rows=marks.map(mark=>[
    `${mark.depth?'↳ '.repeat(mark.depth):''}${EGYPTIAN_MARKS[mark.kind].title}`,
    [mark.text,...mark.attributes.map(([name,value])=>name==='reason'?value:`${name}: ${value}`)].filter(Boolean).join(' · ')||'No characters recorded',
  ] as [string,string])
  const displayed=Array.from(surface),mapping:number[]=[]
  displayed.forEach((character,index)=>{if(!AES_DELIMITERS.has(character))mapping.push(index)})
  const aligned=mapping.map(index=>displayed[index]).join('')===characters.join('')
  // Never guess a character offset if a future transcription differs from the preserved source. Notes still remain accessible.
  if(!aligned)return {...plain(surface),symbols,rows}
  const kinds=displayed.map(()=>new Set<Kind>())
  for(const mark of marks)for(let index=mark.start;index<mark.end;index++)kinds[mapping[index]].add(mark.kind)
  const hiddenDelimiters=new Set<number>()
  const bracketRanges=new Set<string>()
  for(const mark of marks){
    if(mark.start===mark.end)continue
    for(const opening of OPENING_BY_MARK[mark.kind]??[]){
      if(opening==='['&&!mark.attributes.some(([name,value])=>name==='reason'&&value==='lost'))continue
      bracketRanges.add(`${opening}:${mapping[mark.start]}:${mapping[mark.end-1]}`)
    }
  }
  const openings=new Map([...EDITORIAL_PAIRS.values()].map(opening=>[opening,[] as number[]]))
  displayed.forEach((character,index)=>{
    openings.get(character)?.push(index)
    const opening=EDITORIAL_PAIRS.get(character)
    if(!opening)return
    const open=openings.get(opening)?.pop()
    if(open===undefined)return
    const first=mapping.find(position=>position>open)
    const after=mapping.findIndex(position=>position>index)
    const last=mapping[(after===-1?mapping.length:after)-1]
    if(bracketRanges.has(`${opening}:${first}:${last}`)){
      hiddenDelimiters.add(open)
      hiddenDelimiters.add(index)
    }
  })
  const runs:EgyptianTextRun[]=[]
  displayed.forEach((text,index)=>{
    if(hiddenDelimiters.has(index))return
    const present=kinds[index],deleted=present.has('del'),faded=deleted||(!present.has('add')&&[...present].some(kind=>kind!=='add'))
    const previous=runs[runs.length-1]
    if(previous&&previous.faded===faded&&previous.deleted===deleted)previous.text+=text
    else runs.push({text,faded,deleted})
  })
  return {symbols,rows,runs,aligned}
}
