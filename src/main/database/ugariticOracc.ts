import {memoForFile,openPooledReadonly} from './readonlyPool'
import type {DocumentLocation} from '../../shared/types'

// Ugaritic-language texts in ORACC (aemw/ugarit) are named "KTU3 2.15" (KTU, 3rd edition); the Ugarit (CUC) DB names the same
// tablet "KTU 2.15". KTU numbers are stable across editions, so the number pairs a tablet in both corpora. Texts without a KTU
// number (seals, Ras Ibn Hani, RS 1957.702) are listed separately.
export interface OraccUgaritic {textId:number;oraccId:string;designation:string;ktu?:string}
const KTU=/KTU\s*3?\s*(\d+\.\d+[a-z]?)/i

export const oraccUgariticTexts=(oraccPath:string):OraccUgaritic[]=>memoForFile(oraccPath,'oracc-ugaritic-texts-v1',()=>{
  const rows=openPooledReadonly(oraccPath).prepare(`SELECT t.id,t.oracc_id,t.designation FROM texts t
    WHERE t.language='Ugaritic' AND EXISTS(SELECT 1 FROM words w INDEXED BY idx_words_text_id WHERE w.text_id=t.id) ORDER BY t.id`).all() as Array<{id:number;oracc_id:string;designation:string|null}>
  const seen=new Set<string>()
  return rows.filter(row=>!seen.has(row.oracc_id)&&seen.add(row.oracc_id)).map(row=>{
    const designation=String(row.designation??row.oracc_id),match=designation.match(KTU)
    return {textId:row.id,oraccId:row.oracc_id,designation,...(match?{ktu:`KTU ${match[1]}`}:{})}
  })
})

/** KTU numbers present as tablets in the Ugarit DB. */
export const ugaritTablets=(ugariticPath:string):Set<string>=>memoForFile(ugariticPath,'ugarit-tablet-ktu-v1',()=>
  new Set((openPooledReadonly(ugariticPath).prepare('SELECT ktu FROM tablets').all() as Array<{ktu:string}>).map(row=>row.ktu)))

/** ORACC Ugaritic texts that the Ugarit DB lacks: listed in the Ugarit catalog and searched with Ugarit, not with Akkadian/Sumerian. */
export const oraccTextsInUgaritCatalog=(ugariticPath:string,oraccPath:string):OraccUgaritic[]=>{
  const present=ugaritTablets(ugariticPath)
  return oraccUgariticTexts(oraccPath).filter(item=>!item.ktu||!present.has(item.ktu))
}

/** The first word of an ORACC text, as a Reader location. */
export function oraccTextLocation(oraccPath:string,textId:number):DocumentLocation|undefined{
  const row=openPooledReadonly(oraccPath).prepare(`SELECT w.line_id context_id,w.id token_id,w.line_token_order token_position FROM words w INDEXED BY idx_words_text_id
    JOIN lines l ON l.id=w.line_id WHERE w.text_id=? ORDER BY l.line_order,w.line_token_order,w.id LIMIT 1`).get(textId) as {context_id:number;token_id:number;token_position:number}|undefined
  return row?{corpusId:'oracc',documentId:textId,contextUnitId:row.context_id,tokenId:row.token_id,tokenPosition:row.token_position||1}:undefined
}

/** The first word of a Ugarit tablet, as a Reader location. */
export function ugaritTabletLocation(ugariticPath:string,ktu:string):DocumentLocation|undefined{
  const row=openPooledReadonly(ugariticPath).prepare(`SELECT t.id document_id,t.ktu,l.id context_id,w.id token_id,w.word_position token_position FROM tablets t
    JOIN lines l ON l.tablet_id=t.id JOIN words w ON w.line_id=l.id WHERE t.ktu=? ORDER BY l.position,w.word_position,w.id LIMIT 1`).get(ktu) as {document_id:number;ktu:string;context_id:number;token_id:number;token_position:number}|undefined
  return row?{corpusId:'ugaritic',documentId:row.document_id,tablet:row.ktu,contextUnitId:row.context_id,tokenId:row.token_id,tokenPosition:row.token_position||1}:undefined
}

/** For a Reader document, the same tablet in the other corpus (ORACC ↔ Ugarit), when both have it. */
export function ugariticOraccCounterpart(corpusId:string,location:DocumentLocation,title:string,paths:{oracc?:string;ugaritic?:string}):DocumentLocation|undefined{
  try{
    if(corpusId==='ugaritic'&&paths.oracc){
      const ktu=title.startsWith('KTU ')?title:String(location.tablet??''),text=oraccUgariticTexts(paths.oracc).find(item=>item.ktu===ktu)
      return text?oraccTextLocation(paths.oracc,text.textId):undefined
    }
    if(corpusId==='oracc'&&paths.ugaritic){
      const text=oraccUgariticTexts(paths.oracc??'').find(item=>item.textId===Number(location.documentId))
      return text?.ktu&&ugaritTablets(paths.ugaritic).has(text.ktu)?ugaritTabletLocation(paths.ugaritic,text.ktu):undefined
    }
  }catch(error){console.error('Ugarit/ORACC counterpart unavailable',error)}
  return undefined
}

const ktuParts=(ktu:string)=>{const [group,number]=ktu.replace(/^KTU\s*/,'').split('.');return [Number(group),parseFloat(number??'0')] as const}
/** Library order of the Ugarit catalog: KTU group, then the number after the dot (2.2 before 2.10), then the label; the ORACC texts
 *  without a KTU number come last ("Other" folder, by designation). */
export function compareUgariticCatalog(a:{ktu?:string;label:string},b:{ktu?:string;label:string}){
  if(!a.ktu||!b.ktu)return (a.ktu?0:1)-(b.ktu?0:1)||a.label.localeCompare(b.label)
  const x=ktuParts(a.ktu),y=ktuParts(b.ktu);return x[0]-y[0]||x[1]-y[1]||a.ktu.localeCompare(b.ktu)
}
type CatalogItem={ktu?:string;label:string;tabletId?:number;textId?:number}
/** Every document of the Ugarit catalog (its own tablets and the ORACC-only Ugaritic texts) in Library order. */
export const ugariticCatalogSequence=(ugariticPath:string,oraccPath:string):CatalogItem[]=>memoForFile(ugariticPath,`ugaritic-catalog-sequence-v1:${oraccPath}`,()=>{
  const tablets=(openPooledReadonly(ugariticPath).prepare('SELECT id,ktu FROM tablets').all() as Array<{id:number;ktu:string}>).map(row=>({ktu:row.ktu,label:row.ktu,tabletId:row.id}))
  const present=new Set(tablets.map(item=>item.ktu))
  const oracc=oraccUgariticTexts(oraccPath).filter(item=>!item.ktu||!present.has(item.ktu)).map(item=>({...(item.ktu?{ktu:item.ktu}:{}),label:item.ktu??item.designation,textId:item.textId}))
  return [...tablets,...oracc].sort(compareUgariticCatalog)
})

/** Previous/next documents in the Ugarit catalog for a Ugarit tablet, or for an ORACC text opened from that catalog. ORACC texts
 *  keep the catalog mark so their own previous/next and the Library button stay in the Ugarit catalog. */
export function ugariticCatalogNeighbours(corpusId:string,location:DocumentLocation,paths:{ugaritic:string;oracc:string}):{previous?:DocumentLocation;next?:DocumentLocation}|undefined{
  try{
    const sequence=ugariticCatalogSequence(paths.ugaritic,paths.oracc)
    const index=corpusId==='oracc'?sequence.findIndex(item=>item.textId===Number(location.documentId)):sequence.findIndex(item=>item.tabletId===Number(location.documentId)||(!!location.tablet&&item.ktu===location.tablet&&item.tabletId!==undefined))
    if(index<0)return undefined
    const at=(item:CatalogItem|undefined):DocumentLocation|undefined=>{
      if(!item)return undefined
      if(item.tabletId!==undefined)return item.ktu?ugaritTabletLocation(paths.ugaritic,item.ktu):undefined
      const target=oraccTextLocation(paths.oracc,item.textId!);return target?{...target,catalogCorpus:'ugaritic'}:undefined
    }
    return {previous:at(sequence[index-1]),next:at(sequence[index+1])}
  }catch(error){console.error('Ugarit catalog order unavailable',error);return undefined}
}
