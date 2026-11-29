const bdbStemMarker=/^(?:Qal|Niph\.?|Niphal|Pi\.?|Piel|Pu\.?|Pual|Hiph\.?|Hiphil|Hoph\.?|Hophal|Hithp\.?|Hithpael)$/
const bdbSenseMarker=/^\d{1,3}\.$/
export const formatBdbArticleHtml=(html:string)=>{
  const template=document.createElement('template')
  template.innerHTML=html
  // Some canonical sources put markers directly in blockquotes or the fragment,
  // not inside <p>. Work from inner containers outward, preserving every node.
  for(const paragraph of [...template.content.querySelectorAll('p,blockquote,div')].reverse()){
    structure(paragraph)
  }
  structure(template.content)
  function structure(paragraph:Element|DocumentFragment){
    if(paragraph instanceof Element&&paragraph.closest('.bdb-structured-entry'))return
    const children=[...paragraph.childNodes],marker=(node:ChildNode)=>{
      if(node.nodeType!==Node.ELEMENT_NODE)return null
      const element=node as HTMLElement
      if(element.tagName!=='B'&&element.tagName!=='STRONG')return null
      const label=element.textContent?.trim()??''
      const previous=node.previousSibling?.textContent??''
      if(/(?:\b(?:cf|v|sub|see|under|in)\.?\s*)$/i.test(previous))return null
      return bdbStemMarker.test(label)?'stem':/^(?:I|II|III|IV|V|VI)\.$/.test(label)?'major':bdbSenseMarker.test(label)||/^\d{1,3}\.\s*[a-z]\.$/.test(label)?'sense':/^[a-z]\.$/.test(label)?'subsense':null
    }
    const markers=new Map(children.map(child=>[child,marker(child)]))
    if(![...markers.values()].some(Boolean))return
    const structured=document.createElement('div')
    if(paragraph instanceof Element)for(const attribute of paragraph.attributes)structured.setAttribute(attribute.name,attribute.value)
    structured.classList.add('bdb-structured-entry')
    let block=document.createElement('div')
    block.className='bdb-entry-block bdb-entry-introduction'
    const flush=()=>{if(block.childNodes.length)structured.appendChild(block)}
    for(const child of children){
      const kind=markers.get(child)
      if(kind){flush();block=document.createElement('div');block.className=`bdb-entry-block bdb-entry-${kind}`}
      block.appendChild(child)
    }
    flush()
    if(paragraph instanceof Element)paragraph.replaceWith(structured)
    else paragraph.appendChild(structured)
  }
  return template.innerHTML
}
