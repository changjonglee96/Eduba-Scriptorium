import { bibleBookCitationAbbreviation,biblicalBookNameFromCode,resolveBibleBookName } from './biblicalBooks'
import type { DocumentLocation,UiLanguage } from './types'

export function verseCitation(unitId:string|number,title:string,unitLabel:string,language:UiLanguage,location?:Pick<DocumentLocation,'book'|'chapter'>):string{
  const identity=/^(.+?):(\d+):(\d+[a-z]?)$/i.exec(String(unitId))
  if(identity){
    const book=resolveBibleBookName(identity[1])??biblicalBookNameFromCode(identity[1])??identity[1]
    return `${bibleBookCitationAbbreviation(book,language)} ${identity[2]}:${identity[3]}`
  }
  // NT/LXX unit ids are numeric verse ids; their chapter lives in the Reader location,
  // while the unit label identifies this verse (not the verse the Reader was opened at).
  if(location?.book&&location.chapter!==undefined){
    const book=resolveBibleBookName(location.book)??biblicalBookNameFromCode(location.book)??location.book
    const reference=unitLabel.includes(':')?unitLabel:`${location.chapter}:${unitLabel}`
    return `${bibleBookCitationAbbreviation(book,language)} ${reference}`
  }
  const titled=/^(.*)\s+(\d+)$/.exec(title)
  if(titled){const book=resolveBibleBookName(titled[1])??titled[1];return `${bibleBookCitationAbbreviation(book,language)} ${titled[2]}:${unitLabel}`}
  return `${title} ${unitLabel}`.trim()
}
export function copiedVerseText(lines:string[],citation:string):string{
  const visible=lines.map(line=>line.trim()).filter(Boolean)
  // Keep plain logical order; forcing LTR makes a trailing label appear at
  // the beginning (right edge) of an RTL Hebrew line in paste destinations.
  return `"${visible.join('\n')}" (${citation})`
}
