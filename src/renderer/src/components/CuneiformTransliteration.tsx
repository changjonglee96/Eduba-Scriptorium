import {Fragment} from 'react'

/** ATF determinatives and sign indices. The original text nodes are retained so
 * saved annotation offsets and copied scholarly transliteration stay valid. */
export function CuneiformTransliteration({text}:{text:string}){
  const runs:Array<{text:string;kind:'plain'|'sup'|'sub'}>=[]
  const pattern=/\{[^{}\s]+\}|(?<=[\p{L}\p{M}])(?:[0-9]+|[₀-₉ₓ]+)/gu
  let start=0
  for(const match of text.matchAll(pattern)){
    const at=match.index!
    if(at>start)runs.push({text:text.slice(start,at),kind:'plain'})
    runs.push({text:match[0],kind:match[0][0]==='{'?'sup':'sub'});start=at+match[0].length
  }
  if(start<text.length)runs.push({text:text.slice(start),kind:'plain'})
  return <span className="cuneiform-transliteration">{runs.map((run,index)=>run.kind==='sup'?<sup key={index}><span className="atf-hidden-brace" aria-hidden="true">{'{'}</span>{run.text.slice(1,-1)}<span className="atf-hidden-brace" aria-hidden="true">{'}'}</span></sup>:run.kind==='sub'?<sub key={index} className={/^[₀-₉ₓ]+$/.test(run.text)?'atf-native-subscript':undefined}>{run.text}</sub>:<Fragment key={index}>{run.text}</Fragment>)}</span>
}
