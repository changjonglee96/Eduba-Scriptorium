export type TranslationCreditData={attribution?:string;license?:string;sourceUrl?:string}

/** One attribution per distinct edition, rather than one per translated line. */
export function TranslationCredits({credits,className=''}:{credits:TranslationCreditData[];className?:string}){
  const unique=[...new Map(credits.filter(c=>c.attribution||c.license||c.sourceUrl).map(c=>[JSON.stringify([c.attribution||'',c.license||'',c.sourceUrl||'']),c])).values()]
  if(!unique.length)return null
  return <footer className={`translation-credits ${className}`}>{unique.map((c,index)=>{
    const license=c.license&&!c.attribution?.toLowerCase().includes(c.license.toLowerCase())?c.license:undefined
    return <small className="translation-credit" key={index}>{c.attribution&&<>Attribution: {c.attribution}</>}{license&&<>{c.attribution?' · ':''}{license}</>}{c.sourceUrl&&<>{c.attribution||license?' · ':''}<a href={c.sourceUrl} target="_blank" rel="noreferrer">Oracc source</a></>}</small>
  })}</footer>
}
