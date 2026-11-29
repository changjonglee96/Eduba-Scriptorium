import type {DocumentReaderRequest} from '../../shared/types'
import {readerContextTranslations,type ContextTranslation} from '../../shared/contextTranslations'
import {openPooledReadonly} from './readonlyPool'
import {loadParallelTranslations,translationDatabasePath} from './translationLayer'
import {loadDocumentReader} from './contextReader'
import {dssTranslationDatabasePath} from './dssTranslation'
import {oraccTranslationDatabasePath} from './oraccTranslation'
import {egyptianTranslationDatabasePath} from './egyptianTranslation'
import {classicalGreekTranslationDatabasePath} from './classicalGreekTranslation'
import {ugariticTranslationDatabasePaths} from './ugariticTranslation'
import {extraBiblicalTranslationDatabasePath} from './extraBiblicalTranslation'
import {cairoTranslationDatabasePath} from './cairoTranslation'
import {findResearchFile} from './researchFile'
/** Context translation lookup has no navigation, witness, BDB or renderer side effects.
 * Bible queries bypass Reader entirely: one word PK and its chapter translation map.
 * Other corpora retain the existing bounded passage alignment/sidecar validation. */
export async function loadSearchContextTranslations(file:string,request:DocumentReaderRequest,root:string|null|undefined):Promise<ContextTranslation[]>{
 const corpus=request.corpusId
 const bible=translationDatabasePath(root)
 if(corpus==='bhs'||corpus==='nt'){
  const word=openPooledReadonly(file).prepare('SELECT book,chapter,verse FROM words WHERE id=?').get(request.location.tokenId) as {book:string;chapter:number;verse:number}|undefined
  if(word){
   const hit=loadParallelTranslations(bible,corpus,word.book,word.chapter).byVerse.get(String(word.verse))
   return [{language:'ko',text:hit?.KRV??''},{language:'en',text:hit?.WEB??''}].filter(item=>item.text.trim())
  }
  return []
 }
 const data=await loadDocumentReader(file,{...request,passageOnly:true},bible,{
  dssTranslation:corpus==='dss'?dssTranslationDatabasePath(root):undefined,
  oraccTranslations:corpus==='oracc'||corpus==='cdli'?oraccTranslationDatabasePath(root):undefined,
  egyptianTranslations:corpus==='egyptian'?egyptianTranslationDatabasePath(root):undefined,
  classicalGreekTranslations:corpus==='classical_greek'?classicalGreekTranslationDatabasePath(root):undefined,
  ugariticTranslations:corpus==='ugaritic'?ugariticTranslationDatabasePaths(root):undefined,
  extraTranslations:corpus==='extra_biblical'||corpus==='dss_extrabiblical'?extraBiblicalTranslationDatabasePath(root):undefined,
  cairoTranslations:corpus==='cairo_geniza'?cairoTranslationDatabasePath(root):undefined,
  parallels:findResearchFile(root,'Parallels.sqlite',[['Parallels','Parallels.sqlite']])
 })
 return readerContextTranslations(data,{contextUnitId:request.location.contextUnitId})
}
