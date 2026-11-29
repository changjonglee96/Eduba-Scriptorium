import {morphologyParts} from '../../../shared/morphologyPresentation'
/** Plain, non-interactive spans: native hover text without a visual affordance. */
export function MorphologyText({value}:{value:unknown}){
 const parts=morphologyParts(value)
 return <span className="morphology-text">{parts.map((part,index)=><span key={index}>{index>0?(part.text==='/'||part.text==='+'||parts[index-1].text==='/'||parts[index-1].text==='+'?' ':' · '):''}<span title={part.title}>{part.text}</span></span>)}</span>
}
