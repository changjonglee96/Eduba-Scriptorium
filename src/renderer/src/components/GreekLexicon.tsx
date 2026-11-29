import {useEffect,useMemo,useState} from 'react'
import type {DocumentLocation,UiLanguage} from '../../../shared/types'
import type {GreekLexiconArticle,GreekLexiconMatch} from '../../../shared/greekLexicon'
import {splitActionLabel} from '../../../shared/readerLabels'
import './greekLexicon.css'

export function GreekWordDetail({corpus,tokenId,form,onOpen,language}:{corpus:'lxx'|'nt';tokenId?:string|number;form?:string;onOpen?:(location:DocumentLocation)=>void;language:UiLanguage}){
  const [result,setResult]=useState<GreekLexiconMatch>(),[error,setError]=useState(false)
  useEffect(()=>{let current=true;setResult(undefined);setError(false);const request=form!==undefined?window.ancientSources.lookupGreekForm(corpus,form):tokenId!==undefined?window.ancientSources.lookupGreekToken(corpus,tokenId):Promise.resolve({state:'unmatched' as const,entries:[]});request.then(value=>{if(current)setResult(value)}).catch(()=>{if(current)setError(true)});return()=>{current=false}},[corpus,form,tokenId])
  const ko=language==='ko'
  return <section className="correspondence-detail lsj-word-detail" aria-label="LSJ"><h4>LSJ</h4>{error?<p role="alert">{ko?'사전 조회 실패':'Lexicon lookup failed'}</p>:!result?<p>{ko?'불러오는 중…':'Loading…'}</p>:<>{result.method==='alias'&&<p className="muted">{ko?'LSJ 본문에서 확인한 lemma 변형 후보':'Lemma variant verified in the LSJ article'}</p>}{result.method==='normalized'&&<p className="muted">{ko?'정규화한 lemma로 찾은 후보':'Normalized lemma candidate'}</p>}{result.method==='form'&&<p className="muted">{ko?'LXX의 동일 정규화 형태에서 찾은 어휘 후보':'Lexical candidates from the same normalized LXX form'}</p>}{result.state==='ambiguous'&&<p>{ko?'복수의 사전 후보':'Multiple lexical candidates'}</p>}{result.entries.map(entry=><article key={entry.entryId}><div className="lexicon-entry-heading"><strong>{entry.headword}</strong><button disabled={!onOpen} onClick={()=>onOpen?.(entry.location)}>{splitActionLabel(language)}</button></div><p className="lexicon-entry-meaning">{entry.gloss}</p></article>)}{!result.entries.length&&<p>{result.state==='unavailable'?(ko?'설치되지 않음':'Not installed'):(ko?'일치하는 항목 없음':'No exact mapping')}</p>}</>}</section>
}

/** Reconstruct an allowlisted DOM, never expose source javascript links/event attributes. */
export function formatGreekArticle(html:string,references:GreekLexiconArticle['references']):string{
  const template=document.createElement('template')
  template.innerHTML=html.replace(/<ref=(['"])(.*?)\1>/gi,'<span title="$2">').replace(/<\/ref>/gi,'</span>')
  const safe=document.createElement('div'),allowed=new Set(['B','STRONG','I','EM','BR','P','DIV','SPAN','SUP','SUB'])
  const appendText=(target:HTMLElement,text:string)=>{
    let remaining=text
    while(remaining){let start=-1,selected=-1;references.forEach((ref,index)=>{const at=remaining.indexOf(ref.citation);if(at>=0&&!/\d/.test(remaining[at+ref.citation.length]??'')&&(start<0||at<start||at===start&&ref.citation.length>references[selected].citation.length)){start=at;selected=index}})
      if(start<0){target.append(document.createTextNode(remaining));break}
      target.append(document.createTextNode(remaining.slice(0,start)));const anchor=document.createElement('a');anchor.href='#';anchor.dataset.lsjReference=String(selected);anchor.textContent=references[selected].citation;target.append(anchor);remaining=remaining.slice(start+references[selected].citation.length)
    }
  }
  const visit=(node:Node,parent:HTMLElement)=>{
    if(node.nodeType===Node.TEXT_NODE){appendText(parent,node.textContent??'');return}
    if(!(node instanceof Element)||['SCRIPT','STYLE','IFRAME','OBJECT'].includes(node.tagName))return
    const level=node.tagName.match(/^LEVEL([234])$/)
    const element=document.createElement(level?'div':allowed.has(node.tagName)?node.tagName.toLowerCase():'span')
    if(level)element.className=`lsj-level lsj-level-${level[1]}`
    for(const child of node.childNodes)visit(child,element)
    const title=node.getAttribute('title')
    // A <ref> whose target resolves to a verse becomes a direct link on the visible citation text (one click navigates);
    // unresolved refs keep the fold-out showing the source target.
    const direct=title?references.findIndex(ref=>ref.citation===title.trim()):-1
    if(direct>=0){const anchor=document.createElement('a');anchor.href='#';anchor.dataset.lsjReference=String(direct);anchor.title=title!;anchor.textContent=element.textContent||references[direct].citation;parent.append(anchor);return}
    // Multi-verse refs (`Jhn.2.22; 6.60`, `Mat.13.20-23`): the leading verse is resolvable → link the leading citation in the visible text, rest stays plain.
    const leading=title?references.findIndex(ref=>title.trim().startsWith(ref.citation)&&!/\d/.test(title.trim()[ref.citation.length]??'')):-1
    const visible=element.textContent??'',head=visible.match(/^\s*\S*?\d+[:.]\d+/)?.[0]
    if(leading>=0&&head){const anchor=document.createElement('a');anchor.href='#';anchor.dataset.lsjReference=String(leading);anchor.title=title!;anchor.textContent=head;parent.append(anchor,document.createTextNode(visible.slice(head.length)));return}
    if(title){const details=document.createElement('details'),summary=document.createElement('summary');summary.append(...element.childNodes);details.append(summary);const evidence=document.createElement('span');evidence.className='lsj-citation-evidence';appendText(evidence,title);details.append(evidence);details.className='lsj-source-reference';parent.append(details)}else parent.append(element)
  }
  for(const node of template.content.childNodes)visit(node,safe)
  for(const heading of [...safe.querySelectorAll('.lsj-level')]){
    while(heading.nextSibling&&!(heading.nextSibling instanceof Element&&heading.nextSibling.classList.contains('lsj-level')))heading.append(heading.nextSibling)
  }
  return safe.innerHTML
}
export function GreekArticle({article,onNavigate,onOpenInSplit}:{article:GreekLexiconArticle;onNavigate:(location:DocumentLocation)=>void;onOpenInSplit?:(location:DocumentLocation)=>void}){
  const sections=useMemo(()=>article.sections.map(section=>({...section,safe:formatGreekArticle(section.html,article.references)})),[article])
  return <article className="lsj-article">{sections.map(section=><section key={section.lexicon} aria-label={section.lexicon}><h3>{section.lexicon}</h3>{section.lexicon==='TBESG'&&<><strong>{section.headword??article.headword}</strong><p>{[section.transliteration,section.morphology,section.gloss].filter(Boolean).join(' · ')}</p></>}{section.status==='empty_in_source'?<p>No article in source.</p>:<div onClick={event=>{const link=(event.target as Element).closest<HTMLAnchorElement>('a[data-lsj-reference]');if(!link)return;event.preventDefault();const reference=article.references[Number(link.dataset.lsjReference)];if(reference)(event.metaKey||event.ctrlKey?onOpenInSplit??onNavigate:onNavigate)(reference.location)}} dangerouslySetInnerHTML={{__html:section.safe}}/>}</section>)}{!sections.some(section=>section.lexicon==='LSJ')&&<section><h3>LSJ</h3><p>No LSJ article in source.</p></section>}</article>
}
