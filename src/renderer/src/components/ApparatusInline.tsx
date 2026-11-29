import {splitApparatusSigla,type ApparatusSiglum} from '../../../shared/aleppoSigla'

/** Keep translation syntax LTR, isolating embedded Hebrew without altering source text. */
export function ApparatusInline({text,sigla,onMeaning}:{text:string;sigla:ReadonlyArray<ApparatusSiglum>;onMeaning(meaning:string):void}){
  // Display the user's preferred original siglum even where approved translations expanded it.
  text=text.replace(/Min(?:ḥ|h\u0323|h)at\s+(?:Shai|Sinai)/giu,'מ"ש')
  return <>{splitApparatusSigla(text,sigla).map((part,index)=>part.siglum
    ?<bdi key={index} dir="auto" lang={/[א-ת]/u.test(part.text)?'he':undefined}><button type="button" className="aleppo-siglum" onClick={event=>{event.stopPropagation();onMeaning(part.meaning!)}}>{part.text}</button></bdi>
    :<span key={index}>{part.text.split(/([\u0590-\u05ff]+(?:["'״׳][\u0590-\u05ff]+)*)/u).map((run,i)=>/[\u0590-\u05ff]/u.test(run)?<bdi key={i} dir="rtl" lang="he">{run}</bdi>:run)}</span>)}</>
}
