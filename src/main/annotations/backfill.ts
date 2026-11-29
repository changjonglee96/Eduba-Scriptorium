import Database from 'better-sqlite3'
import { bibleBookCitationAbbreviation,biblicalBookNameFromCode,resolveBibleBookName } from '../../shared/biblicalBooks'
import type { AnnotationContext,UserAnnotation } from '../../shared/annotations'
import type { CorpusId,UiLanguage } from '../../shared/types'
import { setAnnotationContext } from './store'

// Annotations saved before schema v3 have no readable context. For BHS and the Greek NT the target keys are enough to look the place up
// in the (read-only) corpus DB; other corpora get their context the next time the reader opens that text.
type Row={id:number;book:string;chapter:number;verse:number;surface:string;position:number;verseId?:number}
const citation=(book:string,chapter:number,verse:number,language:UiLanguage)=>`${bibleBookCitationAbbreviation(resolveBibleBookName(book)??biblicalBookNameFromCode(book)??book,language)} ${chapter}:${verse}`

export function backfillAnnotationContexts(root:string,items:UserAnnotation[],paths:{get(id:CorpusId):string|undefined},language:UiLanguage):number{
  let filled=0
  const pending=items.filter(item=>!item.context&&(item.corpusId==='bhs'||item.corpusId==='nt')&&Boolean(paths.get(item.corpusId)))
  for(const corpusId of ['bhs','nt'] as const){
    const mine=pending.filter(item=>item.corpusId===corpusId);if(!mine.length)continue
    const db=new Database(paths.get(corpusId)!,{readonly:true,fileMustExist:true})
    try{
      const word=corpusId==='bhs'?db.prepare('SELECT id,book,chapter,verse,surface,word_number position FROM words WHERE id=?'):db.prepare('SELECT id,book,chapter,verse,surface,word_position position,verse_id verseId FROM words WHERE id=?')
      const verseWords=(book:string,chapter:number,verse:number)=>db.prepare('SELECT id,surface,trailer,word_number position FROM words WHERE book=? AND chapter=? AND verse=? ORDER BY id').all(book,chapter,verse) as Array<{id:number;surface:string;trailer:string|null;position:number}>
      for(const item of mine){
        let context:AnnotationContext|undefined
        if(item.targetType==='token'){
          const row=word.get(Number(item.targetKey)) as Row|undefined
          if(row)context={label:citation(row.book,row.chapter,row.verse,language),excerpt:row.surface,location:{corpusId,book:row.book,chapter:row.chapter,verse:row.verse,contextUnitId:corpusId==='bhs'?`${row.book}:${row.chapter}:${row.verse}`:row.verseId??row.id,tokenId:row.id,tokenPosition:row.position}}
        }else if(corpusId==='bhs'){
          // passage keys end with the unit id, range keys carry it in the range; BHS unit ids are "Book:chapter:verse"
          const unit=item.targetType==='range'?item.range?.start.unitId:(()=>{try{return (JSON.parse(item.targetKey) as unknown[])[2]}catch{return undefined}})(),match=/^(.+):(\d+):(\d+)$/.exec(String(unit??''))
          const words=match?verseWords(match[1],Number(match[2]),Number(match[3])):[]
          if(match&&words.length){const [,book,chapter,verse]=match,text=words.map(row=>row.surface+(row.trailer??'')).join(''),range=item.range
            const excerpt=range&&range.layer==='source'&&range.start.unitId===range.end.unitId?text.slice(range.start.offset,range.end.offset):text
            context={label:citation(book,Number(chapter),Number(verse),language),excerpt:excerpt.trim().slice(0,300),location:{corpusId,book,chapter:Number(chapter),verse:Number(verse),contextUnitId:`${book}:${chapter}:${verse}`,tokenId:words[0].id,tokenPosition:words[0].position}}}
        }
        if(context&&setAnnotationContext(root,item,context)){item.context=context;filled++}
      }
    }finally{db.close()}
  }
  return filled
}
