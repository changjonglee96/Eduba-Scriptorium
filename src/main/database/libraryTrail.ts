import {oraccUgariticTexts} from './ugariticOracc'
import {collectionGenreLabel,collectionCatalogLanguageLabel} from '../../shared/collectionCatalog'
import {oraccProjectLabel,oraccPackageLabel} from '../../shared/oraccProjectNames'
import {openPooledReadonly} from './readonlyPool'
import {corpusById} from '../../shared/corpusRegistry'
import {biblicalBookDisplayName,resolveBibleBookName} from '../../shared/biblicalBooks'
import {pgpFolderName,collectionFolderName,isDssSectarianDuplicate} from '../../shared/collectionPresentation'
import {dssFolderSequence,dssNonbiblicalTopic} from './libraryBrowser'
import type {DocumentLocation,LibraryBrowseRequest} from '../../shared/types'

/** One level of the Library catalog on the way to a document: the request that lists it and its breadcrumb label. */
export interface LibraryTrailFrame{request:LibraryBrowseRequest;label:string}
type Row=Record<string,unknown>

const request=(corpusId:LibraryBrowseRequest['corpusId'],level:string,parent?:Record<string,string|number>):LibraryBrowseRequest=>({corpusId,level,...(parent?{parent}:{}),page:1,pageSize:50})

/**
 * Catalog path of a document, so opening it from the finder / quick navigation shows the same breadcrumb as browsing there
 * (Library / DSS / Sectarian / Legal and Halakhic Texts / 4Q398). Frames are the request that lists each level; the last one is the
 * folder holding the document. Corpora whose catalog is flat (or unknown) get the corpus root only.
 */
export function libraryTrail(databasePath:string|undefined,location:DocumentLocation,dssExtraPath?:string):LibraryTrailFrame[]{
  const corpusId=location.corpusId,root:LibraryTrailFrame={request:request(corpusId,'root'),label:corpusById(corpusId)?.label??corpusId}
  if(!databasePath)return [root]
  // An ORACC Ugaritic text opened from the Ugarit catalog sits in that catalog's KTU folder (or "Other" without a KTU number).
  if(corpusId==='oracc'&&location.catalogCorpus==='ugaritic'){
    try{
      const ktu=oraccUgariticTexts(databasePath).find(item=>item.textId===Number(location.documentId))?.ktu,group=ktu?ktu.replace(/^KTU\s*/,'').split('.')[0]:'other'
      return [{request:request('ugaritic','root'),label:corpusById('ugaritic')?.label??'ugaritic'},{request:request('ugaritic','tablets',{group}),label:ktu?`KTU ${group}`:'Other (no KTU number)'}]
    }catch{return [{request:request('ugaritic','root'),label:corpusById('ugaritic')?.label??'ugaritic'}]}
  }
  try{
    const db=openPooledReadonly(databasePath),get=(sql:string,...params:unknown[])=>db.prepare(sql).get(...params) as Row|undefined
    if(location.collectionCatalogView==='genre'&&['cairo_geniza','extra_biblical','dss_extrabiblical'].includes(corpusId)){
      const catalog=corpusId==='cairo_geniza'?'cairo_geniza':'extra_biblical',source=location.collectionSource??(catalog==='cairo_geniza'?'pgp':'iip'),language=location.collectionLanguage,parent={catalogView:'genre',...(catalog==='cairo_geniza'?{source}:{}),...(language?{language}:{})}
      const frames:LibraryTrailFrame[]=[{request:request(catalog,'root',{catalogView:'genre'}),label:corpusById(catalog)?.label??catalog}]
      if(language)frames.push({request:request(catalog,'genres',{catalogView:'genre',language}),label:collectionCatalogLanguageLabel(language)})
      if(location.collectionGenre)frames.push({request:request(catalog,'genre-documents',{...parent,genre:location.collectionGenre}),label:collectionGenreLabel(source,location.collectionGenre)})
      return frames
    }
    if(corpusId==='bhs'||corpusId==='lxx'||corpusId==='nt'){
      const code=String(location.book??'');if(!code)return [root]
      const name=corpusId==='nt'?get('SELECT name FROM books WHERE code=?',code)?.name:corpusId==='lxx'?get('SELECT name FROM books WHERE code=?',code)?.name:undefined
      const label=biblicalBookDisplayName(corpusId,code,name?String(name):undefined)
      return [root,{request:request(corpusId,'chapters',{book:code,bookLabel:label}),label}]
    }
    if(corpusId==='dss'){
      const occurrence=Number(location.documentOccurrenceId),doc=get('SELECT d.canonical_designation name,d.biblical_status status FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE o.id=?',occurrence)
      if(!doc)return [root]
      if(doc.status==='nonbiblical'){
        const topic=dssNonbiblicalTopic(String(doc.name))
        return [root,{request:request('dss','nonbiblical-topics',{scope:'nonbiblical'}),label:'Sectarian'},{request:request('dss','documents',{scope:'nonbiblical',topic}),label:topic}]
      }
      const placed=dssFolderSequence(databasePath).find(item=>item.id===occurrence)
      const book=placed?.folder??'__unassigned__',label=book==='__unassigned__'?'Unassigned / Multi-book Fragments':resolveBibleBookName(book)??biblicalBookDisplayName('bhs',book)
      return [root,{request:request('dss','biblical-books',{scope:'biblical'}),label:'Biblical Corpus'},{request:request('dss','documents',{scope:'biblical',bookCode:book}),label}]
    }
    if(corpusId==='dss_extrabiblical'){
      const doc=get('SELECT d.canonical_designation name FROM document_occurrences o JOIN documents d ON d.id=o.document_id WHERE o.id=?',location.documentOccurrenceId)
      if(doc&&!isDssSectarianDuplicate(String(doc.name))){
        const catalog='extra_biblical',group=collectionFolderName(String(doc.name))
        return [{request:request(catalog,'root'),label:corpusById(catalog)?.label??catalog},{request:request(catalog,'collections',{language:'he'}),label:'Hebrew'},{request:request(catalog,'documents',{language:'he',group}),label:group}]
      }
    }
    if(corpusId==='mishnah'){
      const chapter=get('SELECT c.id chapter_id,t.id tractate_id,t.name_en tractate,s.id seder_id,s.name_en seder FROM chapters c JOIN tractates t ON t.id=c.tractate_id JOIN sedarim s ON s.id=t.seder_id WHERE c.id=?',location.documentId)
      if(!chapter)return [root]
      return [root,{request:request('mishnah','tractates',{sederId:Number(chapter.seder_id),seder:String(chapter.seder)}),label:String(chapter.seder)},{request:request('mishnah','chapters',{tractateId:Number(chapter.tractate_id),tractate:String(chapter.tractate)}),label:String(chapter.tractate)}]
    }
    if(corpusId==='ugaritic'){
      const tablet=get('SELECT ktu FROM tablets WHERE id=? OR ktu=?',location.documentId??-1,location.tablet??'')
      const ktu=String(tablet?.ktu??'').replace(/^KTU\s*/,''),group=ktu.split('.')[0]
      return group?[root,{request:request('ugaritic','tablets',{group}),label:`KTU ${group}`}]:[root]
    }
    if(corpusId==='targum'||corpusId==='sp'||corpusId==='syriac'||corpusId==='aleppo'){
      if(String(location.documentId).startsWith('sefaria:'))return [root]
      const doc=get("SELECT id,name,book,json_extract(source_metadata_json,'$.witness') witness FROM documents WHERE id=?",location.documentId)
      if(!doc)return [root]
      const chapters={request:request(corpusId,'chapters',{documentId:Number(doc.id),book:String(doc.book??''),document:String(doc.name??''),...(doc.witness?{witness:String(doc.witness)}:{})}),label:String(doc.book??doc.name)}
      return corpusId==='targum'&&doc.witness?[root,{request:request('targum','books',{witness:String(doc.witness)}),label:String(doc.witness)},chapters]:[root,chapters]
    }
    if(corpusId==='cairo_geniza'||corpusId==='extra_biblical'){
      const language=location.collectionLanguage,group=location.collectionGroup
      if(language&&group)return [root,{request:request(corpusId,'collections',{language}),label:language==='he'?'Hebrew':language==='arc'?'Aramaic':'Greek'},{request:request(corpusId,'documents',{language,group}),label:group}]
      if(corpusId==='cairo_geniza'){
        const doc=get('SELECT shelfmark,languages_primary primary_languages FROM documents WHERE pgpid=?',location.documentId)
        if(!doc)return [root]
        const lang=/aramaic/i.test(String(doc.primary_languages))?'arc':'he',folder=pgpFolderName(String(doc.shelfmark??''))
        return [root,{request:request(corpusId,'collections',{language:lang}),label:lang==='he'?'Hebrew':'Aramaic'},{request:request(corpusId,'documents',{language:lang,group:folder}),label:folder}]
      }
      return [root]
    }
    if(corpusId==='cdli')return [{request:request('oracc','root'),label:corpusById('oracc')!.label},{request:request('oracc','cdli-documents',{project:'cdli'}),label:oraccProjectLabel('cdli')}]
    if(corpusId==='oracc'){
      const text=get('SELECT p.id,p.project,p.subproject,p.project_name FROM texts t JOIN projects p ON p.id=t.project_id WHERE t.id=?',location.documentId)
      if(!text)return [root]
      const project=String(text.project??''),subproject=String(text.subproject??'')
      if(project==='cdli')return [root,{request:request('oracc','cdli-documents',{project}),label:oraccProjectLabel(project)}]
      if(Number(get('SELECT COUNT(*) total FROM projects WHERE project=?',project)?.total)===1)return [root,{request:request('oracc','documents',{project,subproject,projectId:Number(text.id)}),label:oraccProjectLabel(project)}]
      return [root,{request:request('oracc','packages',{project}),label:oraccProjectLabel(project)},{request:request('oracc','documents',{project,subproject,projectId:Number(text.id)}),label:oraccPackageLabel(project,subproject,text.project_name)}]
    }
  }catch{/* an unknown catalog shape is not an error: show the corpus root */}
  void dssExtraPath
  return [root]
}
