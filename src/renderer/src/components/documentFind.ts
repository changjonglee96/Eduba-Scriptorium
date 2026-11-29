export type FindPoint={node:Text;start:number;end:number}
export type FindMatch={start:FindPoint;end:FindPoint}
export type DocumentFindIndex={text:string;points:Array<FindPoint|null>}
const blockSelector='p,div,article,section,li,td,th,h1,h2,h3,h4,h5,h6,blockquote'
const ignoredSelector='script,style,button,[hidden],[aria-hidden="true"]'

export function documentFindText(value:string,latinCaseInsensitive:boolean){
  const normalized=value.normalize('NFC')
  return latinCaseInsensitive?normalized.toLocaleLowerCase('en-US'):normalized
}

/** Index a visible text layer once; Range endpoints preserve grapheme boundaries. */
export function buildDocumentFindIndex(root:HTMLElement,latinCaseInsensitive:boolean):DocumentFindIndex{
  const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'})
  const points:Array<FindPoint|null>=[],chunks:string[]=[]
  const parents=new Map<Element,{excluded:boolean;block:Element|null}>()
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  let previousBlock:Element|null|undefined
  for(let node=walker.nextNode() as Text|null;node;node=walker.nextNode() as Text|null){
    const parent=node.parentElement
    if(!node.data||!parent)continue
    let info=parents.get(parent)
    if(!info){
      info={excluded:Boolean(parent.closest(ignoredSelector))||getComputedStyle(parent).display==='none',block:parent.closest(blockSelector)}
      parents.set(parent,info)
    }
    if(info.excluded)continue
    if(chunks.length&&info.block!==previousBlock){chunks.push('\u0000');points.push(null)}
    previousBlock=info.block
    for(const segment of segmenter.segment(node.data)){
      const folded=documentFindText(segment.segment,latinCaseInsensitive)
      chunks.push(folded)
      const point={node,start:segment.index,end:segment.index+segment.segment.length}
      for(let i=0;i<folded.length;i++)points.push(point)
    }
  }
  return {text:chunks.join(''),points}
}

export function findDocumentMatches(index:DocumentFindIndex,query:string,latinCaseInsensitive:boolean):FindMatch[]{
  const needle=documentFindText(query,latinCaseInsensitive),found:FindMatch[]=[]
  if(needle)for(let at=index.text.indexOf(needle);at>=0;at=index.text.indexOf(needle,at+needle.length)){
    const start=index.points[at],end=index.points[at+needle.length-1]
    if(start&&end)found.push({start,end})
  }
  return found
}
