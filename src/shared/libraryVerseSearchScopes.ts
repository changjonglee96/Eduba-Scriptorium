import {COLLECTION_SOURCE_LABELS,collectionGenreLabel,collectionCatalogLabel,collectionCatalogLanguageLabel} from './collectionCatalog'
import {oraccProjectLabel,oraccPackageLabel} from './oraccProjectNames'
import {localizeBibleLabel} from './biblicalBooks'
import type {LibraryBrowseRequest,UiLanguage} from './types'
import type {VerseSearchCorpus,VerseSearchRequest} from './verseSearch'

const EGYPTIAN_ERA_LABELS:Record<string,string>={early:'Predynastic & Early Dynastic','old-kingdom':'Old Kingdom & First Intermediate Period','middle-kingdom':'Middle Kingdom & Second Intermediate Period','new-kingdom':'New Kingdom','third-intermediate':'Third Intermediate Period','late-period':'Late Period',ptolemaic:'Ptolemaic Period',roman:'Roman Period',undated:'Undated / uncertain'}
const EGYPTIAN_GENRE_LABELS:Record<string,string>={funerary:'Funerary & mortuary texts',inscriptions:'Inscriptions & monuments',administrative:'Administrative & archival texts',letters:'Letters & correspondence',literary:'Literature & instruction',medical:'Medical texts',temple:'Temple & ritual texts',other:'Other / source collection'}
export interface CatalogVerseSearchScope{key:string;label:string;request:Partial<VerseSearchRequest>}
/** Scope follows the visible catalog, never its result rows or the last Reader. */
export function catalogVerseSearchScopes(corpus:VerseSearchCorpus,parent:LibraryBrowseRequest['parent'],language:UiLanguage):CatalogVerseSearchScope[]{
  if(!parent)return []
  if(corpus==='oracc'&&parent.project){const project=String(parent.project),sub=String(parent.subproject??'');return [...(sub?[{key:'package',label:oraccPackageLabel(project,sub),request:{oraccProject:project,oraccSubproject:sub}}]:[]),{key:'project',label:oraccProjectLabel(project),request:{oraccProject:project}}]}
  if(corpus==='ugaritic'&&parent.group!==undefined){
    const group=String(parent.group)
    return /^\d+$/.test(group)?[{key:'ktu-group',label:`KTU ${group}`,request:{ktuGroup:Number(group)}}]:[]
  }
  if(corpus==='extra_biblical'){
    if(parent.catalogView==='genre'){
      const lang=parent.language?String(parent.language):undefined,genre=parent.genre?String(parent.genre):undefined,source=parent.source==='iip'||parent.source==='etcbc'?parent.source:undefined
      const base={collectionCatalogView:'genre' as const,...(lang?{collectionLanguage:lang}:{})},scopes:CatalogVerseSearchScope[]=[]
      if(source&&genre)scopes.push({key:'genre',label:collectionCatalogLabel(collectionGenreLabel(source,genre),language),request:{...base,collectionSource:source,collectionGenre:genre}})
      if(source)scopes.push({key:'source',label:collectionCatalogLabel(COLLECTION_SOURCE_LABELS[source],language),request:{...base,collectionSource:source}})
      if(lang)scopes.push({key:'language',label:collectionCatalogLabel(collectionCatalogLanguageLabel(lang),language),request:base})
      return scopes
    }
    const lang=String(parent.language??'')
    if(parent.group)return [{key:'collection',label:String(parent.group),request:{collectionGroup:String(parent.group),...(lang?{collectionLanguage:lang}:{})}}]
    if(lang)return [{key:'language',label:({he:'Hebrew',arc:'Aramaic',grc:'Greek'} as Record<string,string>)[lang]??lang,request:{collectionLanguage:lang}}]
    return []
  }
  if((corpus==='bhs'||corpus==='nt')&&parent.book){const book=String(parent.book);return [{key:'book',label:localizeBibleLabel(String(parent.bookLabel??book),language),request:{book}}]}
  // Egyptian: period → genre (keys from the main-process catalogue; labels mirror its English labels)
  if(corpus==='egyptian'&&parent.era){
    const era=String(parent.era),genre=parent.genre?String(parent.genre):undefined
    return [...(genre?[{key:'genre',label:`${EGYPTIAN_ERA_LABELS[era]??era} · ${EGYPTIAN_GENRE_LABELS[genre]??genre}`,request:{egyptianEra:era,egyptianGenre:genre}}]:[]),{key:'era',label:EGYPTIAN_ERA_LABELS[era]??era,request:{egyptianEra:era}}]
  }
  // Classical Greek: work, author, then (period view) genre and period
  if(corpus==='classical_greek'){
    const scopes:CatalogVerseSearchScope[]=[]
    if(parent.workId!==undefined)scopes.push({key:'work',label:String(parent.work??parent.workId),request:{classicalWorkId:Number(parent.workId)}})
    if(parent.authorId!==undefined)scopes.push({key:'author',label:String(parent.author??parent.authorId),request:{classicalAuthorId:Number(parent.authorId)}})
    if(parent.era&&parent.genre)scopes.push({key:'genre',label:String(parent.genre),request:{classicalEra:String(parent.era),classicalGenre:String(parent.genre)}})
    if(parent.era)scopes.push({key:'era',label:String(parent.eraLabel??parent.era),request:{classicalEra:String(parent.era)}})
    return scopes
  }
  if(corpus==='mishnah'&&parent.tractateId!==undefined)return [{key:'tractate',label:String(parent.tractate??parent.tractateId),request:{tractateId:Number(parent.tractateId)}}]
  return []
}
