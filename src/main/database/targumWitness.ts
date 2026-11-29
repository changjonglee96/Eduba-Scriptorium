import {openPooledReadonly} from './readonlyPool'
import type {DocumentReaderData,DocumentReaderUnit} from '../../shared/types'
import {biblicalBookDisplayName} from '../../shared/biblicalBooks'
import {sefariaTokens} from './sefariaTargum'

/** Source coordinates are Hebrew versification except the three audited Onkelos cases. */
export function targumCanonicalVerses(book:string,chapter:number,verse:number):Array<[number,number]>{
  if(book==='Exodus'&&chapter===20){if(verse===13)return [13,14,15,16].map(v=>[20,v]);if(verse>13)return [[20,verse+3]]}
  if(book==='Deuteronomy'&&chapter===5){if(verse===17)return [17,18,19,20].map(v=>[5,v]);if(verse>17)return [[5,verse+3]]}
  // Onkelos 26:1 includes "after the plague", BHS splits this into 25:19 + 26:1.
  if(book==='Numbers'&&chapter===26&&verse===1)return [[25,19],[26,1]]
  return [[chapter,verse]]
}
export function attachTargumWitness(data:DocumentReaderData,file?:string):DocumentReaderData{
  if(data.corpusId!=='bhs'||!file)return data
  // As the other BHS layers: an unreadable Targum file leaves the BHS Reader without the Targum line.
  try{return withTargumWitness(data,file)}catch(error){console.error('Targum witness layer unavailable',error);return data}
}
function withTargumWitness(data:DocumentReaderData,file:string):DocumentReaderData{
  const db=openPooledReadonly(file)
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='sefaria_documents'").get())return data
  const book=biblicalBookDisplayName('bhs',String(data.location.book)),chapter=Number(data.location.chapter)
  const rows=db.prepare(`SELECT * FROM sefaria_reading_units WHERE canonical_name=? AND (chapter=? OR (?='Numbers' AND ?=25 AND chapter=26 AND unit_number=1)) ORDER BY document_id,unit_number`).all(book,chapter,book,chapter) as Array<{id:number;stable_id:string;canonical_name:string;chapter:number;unit_number:number;plain_text:string;collection:string;version_title:string}>
  const map=new Map<number,NonNullable<DocumentReaderUnit['targumVersions']>>()
  for(const row of rows){
    const targets=targumCanonicalVerses(book,row.chapter,row.unit_number)
    for(const [c,v] of targets){if(c!==chapter)continue
      const edition=`${row.collection} · ${row.version_title}`,sourceReference=`${book} ${row.chapter}:${row.unit_number}${targets.length>1?` (BHS ${targets.map(([c,v])=>`${c}:${v}`).join(', ')})`:''}`
      map.set(v,[...(map.get(v)??[]),{edition,sourceReference,text:row.plain_text,tokens:sefariaTokens(db,row)}])
    }
  }
  return {...data,targumAvailable:rows.length>0,units:data.units.map(u=>({...u,targumVersions:map.get(Number(u.label))}))}
}
