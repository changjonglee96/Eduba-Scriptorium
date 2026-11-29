import {Fragment,type ReactNode} from 'react'
import type {DocumentReaderData,DocumentReaderUnit,UiLanguage} from '../../../shared/types'
import {TranslationCredits} from './TranslationCredits'
import {translationColumnRuns,type TranslationColumnPlan} from './readerTranslationColumns'

export function ReaderTranslationLayout({data,plan,language,children}:{data:DocumentReaderData;plan:TranslationColumnPlan;language:UiLanguage;children(unit:DocumentReaderUnit,index:number):ReactNode}){
  if(!plan.groups.length)return <>{data.units.map(children)}</>
  return <>{translationColumnRuns(data.units,plan).map(run=>{
    const originals=data.units.slice(run.start,run.end+1).map((unit,i)=>plan.standaloneIds.has(String(unit.id))?null:children(unit,run.start+i))
    if(!run.group)return <Fragment key={`inline:${run.start}`}>{originals}</Fragment>
    const languages=new Map<string,typeof run.group.translations>()
    for(const t of run.group.translations){const list=languages.get(t.code)??[];list.push(t);languages.set(t.code,list)}
    return <div className="reader-translation-block" key={`columns:${data.units[run.start].id}`}>
      <div className="reader-original-column">{originals}</div>
      <aside className="reader-translation-column" aria-label={language==='ko'?'번역':'Translation'}>
        {[...new Set(run.group.translations.map(t=>t.ownerUnitId))].filter(id=>plan.standaloneIds.has(id)).map(id=><span key={id} id={`reader-unit-${id}`} className="reader-unit reader-translation-anchor"/>)}
        {[...languages].sort(([a],[b])=>(a==='en'?-1:b==='en'?1:a==='ko'?-1:b==='ko'?1:a.localeCompare(b))).map(([code,items])=>{
          const key=`${data.units[run.start].id}:${code}`,label=code==='ko'?'한국어':code==='en'?'English':code
          return <section key={code} className="reader-translation-language" lang={code}>
            <div className="reader-translation-language-label">{label}</div>
            <div id={`translation-${key}`}>{items.map(t=><div className="reader-column-passage" key={t.key} data-translation-unit={t.ownerUnitId}>
              <p className="reader-translation" dir="auto">{t.text}</p>
              {!['oracc','cdli'].includes(data.corpusId)&&<TranslationCredits credits={[t]}/>}
            </div>)}</div>
          </section>
        })}
      </aside>
    </div>
  })}</>
}
