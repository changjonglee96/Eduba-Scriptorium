import type {DocumentReaderData} from '../../../shared/types'

const COPY_LANGUAGE_NAMES:Record<string,string>={
  he:'Hebrew',hbo:'Hebrew',heb:'Hebrew',hebrew:'Hebrew',
  arc:'Aramaic',aramaic:'Aramaic',jpa:'Aramaic',jba:'Aramaic',
  grc:'Greek',el:'Greek',greek:'Greek',syc:'Syriac',syr:'Syriac',syriac:'Syriac',
  ug:'Ugaritic',uga:'Ugaritic',ugaritic:'Ugaritic',akk:'Akkadian',sux:'Sumerian',
  hit:'Hittite',hittite:'Hittite',hluw:'Luwian',luw:'Luwian',sumerian:'Sumerian',sum:'Sumerian',akkadian:'Akkadian',egy:'Egyptian',egyptian:'Egyptian',
  la:'Latin',lat:'Latin',ar:'Arabic',ara:'Arabic',jrb:'Judeo-Arabic',
}
const COPY_CORPUS_LANGUAGES:Partial<Record<DocumentReaderData['corpusId'],string>>={
  bhs:'Hebrew',aleppo:'Hebrew',sp:'Hebrew',nt:'Greek',lxx:'Greek',
  classical_greek:'Greek',targum:'Aramaic',syriac:'Syriac',
  mishnah:'Hebrew',ugaritic:'Ugaritic',hittite:'Hittite',egyptian:'Egyptian',
}
/** Mixed collections use their document/token language rather than a corpus title. */
export function copySourceLanguage(data:DocumentReaderData):string{
  const known=COPY_CORPUS_LANGUAGES[data.searchCorpus??data.corpusId]
  const metadata=typeof data.metadata.language==='string'?data.metadata.language:undefined
  const codes=metadata?[metadata]:data.units.flatMap(unit=>unit.tokens.map(token=>token.language).filter((value):value is string=>Boolean(value)))
  const names=[...new Set(codes.map(code=>COPY_LANGUAGE_NAMES[code.toLowerCase()]??COPY_LANGUAGE_NAMES[code.toLowerCase().split('-')[0]]??code))]
  return names.join(' / ')||known||'Original'
}

const COPY_EXCLUDED_SELECTOR='.manuscript-marker-wrap,.manuscript-marker,.aleppo-marker,.sign-popover,.apparatus-popover,.annotation-note-trigger,.dss-more'

/** Copy only manuscript text and visible edition labels, not interactive apparatus controls. */
export function copyableReaderLineText(element:HTMLElement):string{
  const clone=element.cloneNode(true) as HTMLElement
  clone.querySelectorAll(COPY_EXCLUDED_SELECTOR).forEach(node=>node.remove())
  clone.querySelectorAll<HTMLElement>('[data-egyptian-copy]').forEach(node=>node.replaceWith(node.dataset.egyptianCopy??''))
  // DSS-TF `r` signs are editor reconstructions. Group adjacent reconstructed
  // letters and put them in square brackets (the usual sign for restored text) in plain text, without changing the UI.
  const parents=new Set([...clone.querySelectorAll<HTMLElement>('.dss-recon')].map(sign=>sign.parentElement).filter((parent):parent is HTMLElement=>parent!==null))
  parents.forEach(token=>{
    const nodes=[...token.childNodes]
    let group:Node[]=[]
    const flush=()=>{
      if(!group.length)return
      const text=group.map(node=>node.textContent??'').join('')
      const first=group[0]
      // an empty reconstruction span (lacuna marker) must not leave "[]" behind
      if(text)first.parentNode?.replaceChild(token.ownerDocument.createTextNode(`[${text}]`),first)
      else first.parentNode?.removeChild(first)
      group.slice(1).forEach(node=>node.parentNode?.removeChild(node))
      group=[]
    }
    for(const node of nodes){
      if(node.nodeType===Node.ELEMENT_NODE&&(node as Element).classList.contains('dss-recon'))group.push(node)
      else flush()
    }
    flush()
  })
  return (clone.innerText||clone.textContent||'').replace(/\s+/g,' ').trim()
}

const withEdition=(text:string,edition?:string)=>edition?`${text} · [${edition}]`:text

/** One visible line of a Reader unit: `key` identifies its edition across units (for [구절 선택 복사] and range grouping),
 * `label` is the edition label shown on screen (Leningrad, SP, DSS designation …), if any. */
export interface ReaderCopyPart{key:string;label?:string;text:string}

const paragraphKey=(child:Element,label?:string)=>{
  const edition=child.getAttribute('data-annotation-edition')
  if(edition)return edition
  if(label)return label
  if(child.classList.contains('external-parallel-translation'))return `translation:${child.getAttribute('lang')??''}`
  if(child.classList.contains('reader-translation'))return 'translation'
  if(child.classList.contains('cuneiform-line'))return 'script'
  if(child.classList.contains('reader-secondary'))return 'secondary'
  if(child.classList.contains('script-line-text'))return 'script'
  return 'line'
}

export function copyableReaderVerseParts(content:HTMLElement,primaryText:string):ReaderCopyPart[]{
  const parts:ReaderCopyPart[]=[]
  for(const child of Array.from(content.children)){
    if(child.matches('.source-context')){
      const edition=child.querySelector('.witness-label')?.textContent?.trim()
      const body=child.cloneNode(true) as HTMLElement
      body.querySelectorAll('.witness-label').forEach(node=>node.remove())
      const text=primaryText||copyableReaderLineText(body)
      if(text)parts.push({key:'source',label:edition,text})
    }else if(child.matches('.dss-witnesses')){
      for(const witness of Array.from(child.querySelectorAll<HTMLElement>('.dss-hebrew'))){
        const designation=witness.querySelector('.dss-designation')?.textContent?.trim()
        const body=witness.cloneNode(true) as HTMLElement
        body.querySelectorAll('.dss-designation').forEach(node=>node.remove())
        // every DSS manuscript is one edition "DSS"; the manuscript stays in the label (4Q7, 4Q2 …)
        const line=copyableReaderLineText(body),label=designation?`DSS:${designation}`:'DSS'
        if(line)parts.push({key:'DSS',label,text:line})
      }
    }else if(child instanceof HTMLParagraphElement){
      const edition=child.querySelector('.dss-designation,.witness-label')?.textContent?.trim()
      const body=child.cloneNode(true) as HTMLElement
      body.querySelectorAll('.dss-designation,.witness-label').forEach(node=>node.remove())
      // source-translation labels ("English · Open Dead Sea (draft)") are hidden on screen; never copy them
      if(child.classList.contains('external-parallel-translation'))body.querySelectorAll(':scope > small').forEach(node=>node.remove())
      const line=copyableReaderLineText(body)
      if(line)parts.push({key:paragraphKey(child,edition),label:edition,text:line})
    }
  }
  return parts
}

export function copyableReaderVerseLines(content:HTMLElement,primaryText:string):string[]{
  return copyableReaderVerseParts(content,primaryText).map(part=>withEdition(part.text,part.label))
}

/** Single verse with only some editions: the same lines as [구절 복사], filtered. */
export const filteredVerseLines=(parts:ReaderCopyPart[],include?:ReadonlySet<string>)=>parts.filter(part=>!include||include.has(part.key)).map(part=>withEdition(part.text,part.label))

/** Several verses: one paragraph per edition (first-seen order), its verses joined by a space, no verse numbers or per-edition headers.
 * An edition that shows a label on screen (Leningrad, Aleppo, SP, DSS manuscript) ends with " · [label]", as a single-verse copy does.
 * DSS manuscripts form one paragraph aligned by verse; each run of verses from one manuscript ends with " · [DSS:4Q7]". */
export interface RangeCopyLayout{lineBreaks?:boolean;grouping?:'edition'|'verse'}
export function rangeCopyBlocks(units:Array<{parts:ReaderCopyPart[]}>,include?:ReadonlySet<string>,marker?:(unitIndex:number)=>string,layout:RangeCopyLayout={}):string{
  if(layout.grouping==='verse')return units.map((unit,index)=>filteredVerseLines(unit.parts.map(part=>({...part,text:(marker?.(index)??'')+part.text})),include).join('\n')).filter(Boolean).join(layout.lineBreaks?'\n\n':'\n')
  const separator=layout.lineBreaks?'\n':' ';
  const order:string[]=[],texts=new Map<string,Array<{text:string;label?:string}>>()
  for(const [unitIndex,unit] of units.entries()){
    const byKey=new Map<string,ReaderCopyPart[]>(),prefix=marker?.(unitIndex)??''
    for(const part of unit.parts){if(include&&!include.has(part.key))continue;byKey.set(part.key,[...(byKey.get(part.key)??[]),part])}
    for(const [key,parts] of byKey){
      if(!texts.has(key)){order.push(key);texts.set(key,[])}
      if(key==='DSS')for(const part of parts)texts.get(key)!.push({text:prefix+part.text,label:part.label})
      else texts.get(key)!.push({text:prefix+parts.map(part=>part.text).join(' '),label:parts.find(part=>part.label)?.label})
    }
  }
  return order.map(key=>{
    const items=texts.get(key)!
    if(key==='DSS')return items.map((item,index)=>item.label&&items[index+1]?.label!==item.label?withEdition(item.text,item.label):item.text).join(separator)
    return withEdition(items.map(item=>item.text).join(separator),items.find(item=>item.label)?.label)
  }).join('\n')
}

/** Bible range copy: each verse starts with its number; where a new chapter starts inside the range it is "chapter:verse". */
export interface RangeVerseNumber{chapter:string;verse:string}
export const verseMarkerLabels=(numbers:RangeVerseNumber[])=>numbers.map((item,index)=>index>0&&item.chapter!==numbers[index-1].chapter?`${item.chapter}:${item.verse}`:item.verse)
const SUPERSCRIPT:Record<string,string>={0:'⁰',1:'¹',2:'²',3:'³',4:'⁴',5:'⁵',6:'⁶',7:'⁷',8:'⁸',9:'⁹'}
const superscript=(value:string)=>[...value].map(char=>SUPERSCRIPT[char]??char).join('')
// The number is isolated left-to-right (LRI…PDI, LRM around the colon) so a Hebrew paragraph keeps "32:1", not "1:32".
export const plainVerseMarker=(label:string)=>`\u2066${label.split(':').map(superscript).join('\u200e˸\u200e')}\u2069`
const escapeHtml=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
/** The same blocks as rich text: verse numbers as <sup>, one paragraph per edition, each paragraph's direction from its text. */
export function rangeCopyHtml(units:Array<{parts:ReaderCopyPart[]}>,include:ReadonlySet<string>|undefined,labels:string[],citation:string,layout:RangeCopyLayout={}):string{
  const lines=rangeCopyBlocks(units,include,index=>`\u0000${index}\u0001`,layout).split('\n')
  const paragraph=(line:string)=>`<p dir="auto">${escapeHtml(line).replace(/\u0000(\d+)\u0001/g,(_,index:string)=>`<sup><bdi dir="ltr">${escapeHtml(labels[Number(index)]??'')}</bdi></sup>`)}</p>`
  return lines.map((line,index)=>paragraph(`${index===0?'"':''}${line}${index===lines.length-1?`" ${citation}`:''}`)).join('')
}
