import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {Children,cloneElement,isValidElement,type ReactNode} from 'react'

function highlighted(children:ReactNode,renderText:(text:string)=>ReactNode):ReactNode{
  return Children.map(children,child=>typeof child==='string'?renderText(child):isValidElement<{children?:ReactNode}>(child)?cloneElement(child,{children:highlighted(child.props.children,renderText)}):child)
}

/** Source lexicon definitions contain Markdown; never execute source HTML. */
export function DssMeaning({text,renderText}:{text?:string|null;renderText?:(text:string)=>ReactNode}){
  return <div className="dss-meaning"><ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={renderText?{p:({children})=><p>{highlighted(children,renderText)}</p>,li:({children})=><li>{highlighted(children,renderText)}</li>}:undefined}>{text??'—'}</ReactMarkdown></div>
}
