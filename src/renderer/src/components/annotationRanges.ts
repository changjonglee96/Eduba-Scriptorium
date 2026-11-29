import type { AnnotationRange,RangeAnchor,UserAnnotation } from '../../../shared/annotations'

const selector='[data-annotation-unit][data-annotation-layer]'
// Note triggers and witness labels (e.g. "Leningrad" at the end of a BHS line) are UI, not text: they never count toward offsets.
const ignored=(node:Node)=>node.parentElement?.closest('.annotation-note-trigger,.witness-label,.ug-marker')!==null
const textNodes=(element:Element):Text[]=>{
  const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT)
  const nodes:Text[]=[]
  while(walker.nextNode())if(!ignored(walker.currentNode))nodes.push(walker.currentNode as Text)
  return nodes
}
export const annotatedText=(element:Element)=>textNodes(element).map(node=>node.data).join('')
const container=(node:Node)=>((node.nodeType===Node.ELEMENT_NODE?node:node.parentElement) as Element|null)?.closest(selector) as HTMLElement|null
const offsetAt=(element:HTMLElement,node:Node,offset:number):number|null=>{
  const range=document.createRange();range.selectNodeContents(element)
  try{range.setEnd(node,offset)}catch{return null}
  const fragment=range.cloneContents()
  fragment.querySelectorAll('.annotation-note-trigger,.witness-label,.ug-marker').forEach(item=>item.remove())
  return fragment.textContent?.length??0
}
const boundaryAt=(element:HTMLElement,offset:number):{node:Text;offset:number}|null=>{
  let remaining=offset
  for(const node of textNodes(element)){
    if(remaining<=node.length)return {node,offset:remaining}
    remaining-=node.length
  }
  return null
}
const tokenAt=(node:Node)=>{const token=((node.nodeType===Node.ELEMENT_NODE?node:node.parentElement) as Element|null)?.closest('[data-token-id],[data-catss-token-id]');return token?.getAttribute('data-token-id')??token?.getAttribute('data-catss-token-id')??undefined}
const anchor=(element:HTMLElement,node:Node,offset:number):RangeAnchor|null=>{
  const value=offsetAt(element,node,offset)
  return value===null?null:{unitId:element.dataset.annotationUnit!,offset:value,...(tokenAt(node)?{tokenId:tokenAt(node)}:{})}
}
const rangeKey=(layer:string,edition:string|null)=>JSON.stringify([layer,edition])
export function annotationRangeIndex(root:Element){
  const index=new Map<string,HTMLElement[]>()
  for(const element of root.querySelectorAll<HTMLElement>(selector)){const key=rangeKey(element.dataset.annotationLayer!,element.dataset.annotationEdition??null),items=index.get(key)??[];items.push(element);index.set(key,items)}
  return index
}
const elementsFor=(root:Element,layer:string,edition:string|null,index?:Map<string,HTMLElement[]>)=>index?index.get(rangeKey(layer,edition))??[]:Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(element=>element.dataset.annotationLayer===layer&&(element.dataset.annotationEdition??null)===edition)
export function selectedAnnotationRange(root:Element,selection:Selection|null):Omit<AnnotationRange,'documentId'|'documentOccurrenceId'>|null{
  if(!selection||selection.rangeCount===0||selection.isCollapsed)return null
  const domRange=selection.getRangeAt(0),startElement=container(domRange.startContainer),endElement=container(domRange.endContainer)
  if(!startElement||!endElement||!root.contains(startElement)||!root.contains(endElement))return null
  const layer=startElement.dataset.annotationLayer,editionId=startElement.dataset.annotationEdition??null
  if(layer!=='source'&&layer!=='translation'&&layer!=='correspondence'||endElement.dataset.annotationLayer!==layer||(endElement.dataset.annotationEdition??null)!==editionId)return null
  const elements=elementsFor(root,layer,editionId),first=elements.indexOf(startElement),last=elements.indexOf(endElement)
  if(first<0||last<first)return null
  const start=anchor(startElement,domRange.startContainer,domRange.startOffset),end=anchor(endElement,domRange.endContainer,domRange.endOffset)
  if(!start||!end||first===last&&start.offset>=end.offset)return null
  const quote=elements.slice(first,last+1).map((element,index)=>{const text=annotatedText(element);return text.slice(index===0?start.offset:0,index===last-first?end.offset:text.length)}).join('\n')
  if(!quote.trim())return null
  return {layer,editionId,start,end,quote}
}
export function annotationDomRanges(root:Element,range:AnnotationRange,index?:Map<string,HTMLElement[]>):Range[]{
  const elements=elementsFor(root,range.layer,range.editionId,index),first=elements.findIndex(element=>element.dataset.annotationUnit===range.start.unitId),last=elements.findIndex(element=>element.dataset.annotationUnit===range.end.unitId)
  if(first<0||last<first)return []
  const quote=elements.slice(first,last+1).map((element,index)=>{const text=annotatedText(element);return text.slice(index===0?range.start.offset:0,index===last-first?range.end.offset:text.length)}).join('\n')
  if(quote!==range.quote)return []
  return elements.slice(first,last+1).flatMap((element,index)=>{
    const start=boundaryAt(element,index===0?range.start.offset:0),end=boundaryAt(element,index===last-first?range.end.offset:annotatedText(element).length)
    if(!start||!end)return []
    const domRange=document.createRange();domRange.setStart(start.node,start.offset);domRange.setEnd(end.node,end.offset)
    return [domRange]
  })
}
export function rangeAnnotationAtPoint(root:Element,target:Element,x:number,y:number,annotations:UserAnnotation[]):UserAnnotation|undefined{
  const element=target.closest(selector) as HTMLElement|null,caret=document.caretRangeFromPoint?.(x,y)
  if(!element||!root.contains(element)||!caret||!element.contains(caret.startContainer))return undefined
  const offset=offsetAt(element,caret.startContainer,caret.startOffset)
  if(offset===null)return undefined
  const layer=element.dataset.annotationLayer,edition=element.dataset.annotationEdition??null
  const elements=elementsFor(root,layer!,edition),position=elements.indexOf(element)
  if(position<0)return undefined
  return annotations.find(item=>{
    const range=item.range
    if((!item.highlight&&!item.note)||item.targetType!=='range'||!range||range.layer!==layer||range.editionId!==edition)return false
    const start=elements.findIndex(candidate=>candidate.dataset.annotationUnit===range.start.unitId),end=elements.findIndex(candidate=>candidate.dataset.annotationUnit===range.end.unitId)
    return start>=0&&end>=start&&position>=start&&position<=end&&(position>start||offset>=range.start.offset)&&(position<end||offset<range.end.offset)&&annotationDomRanges(root,range).length>0
  })
}
