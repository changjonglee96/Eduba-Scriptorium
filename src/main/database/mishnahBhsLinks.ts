import {openPooledReadonly} from './readonlyPool'
import Database from 'better-sqlite3'
import type {BhsReferencesForMishnah,MishnahBhsChapter,MishnahBhsPassage} from '../../shared/mishnahBhs'

const validChapter=(value:number)=>Number.isSafeInteger(value)&&value>0
const open=(file:string|undefined)=>file?openPooledReadonly(file):undefined
function hasLinks(db:Database.Database){return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mishnah_bhs_links'").get())}
function hasEvidence(db:Database.Database){return Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='mishnah_bhs_link_evidence'").get())}
function curatedKind(value:string|undefined):'direct'|'indirect'|'topic'{return value==='indirect'||value==='curated_indirect'?'indirect':value==='topic'||value==='curated_topic'?'topic':'direct'}

/** Indexed BHS verse → native Mishnah segment query; never scans the link table. */
export function loadMishnahLinksForBhsChapter(file:string|undefined,book:string,chapter:number):MishnahBhsChapter{
  if(!book||!validChapter(chapter))throw new Error('Invalid BHS chapter')
  const db=open(file);if(!db)return {available:false,byVerse:{}}
  if(!hasLinks(db))return {available:false,byVerse:{}}
  const evidence=hasEvidence(db)
  const kind=(db.prepare("SELECT name FROM pragma_table_info('mishnah_bhs_links')").all() as Array<{name:string}>).some(column=>column.name==='evidence_type')?'l.evidence_type':"''"
  const rows=db.prepare('SELECT l.bhs_verse AS verse,l.segment_id AS segmentId,l.unit_id AS unitId,'+
    't.name_en AS tractate,c.chapter_number AS chapter,l.mishnah_number AS mishnah,l.display_order AS displayOrder,'+
    (evidence?`COALESCE(e.raw_category,CASE WHEN ${kind}='curated_indirect' THEN 'indirect' WHEN ${kind}='curated_topic' THEN 'topic' ELSE 'direct' END)`:`CASE WHEN ${kind}='curated_indirect' THEN 'indirect' WHEN ${kind}='curated_topic' THEN 'topic' ELSE 'direct' END`)+" AS linkKind,"+(evidence?"COALESCE(e.resolution_note,'')":"''")+' AS evidenceText '+
    'FROM mishnah_bhs_links l JOIN segments s ON s.id=l.segment_id '+(evidence?'LEFT JOIN mishnah_bhs_link_evidence e ON e.id=l.evidence_id ':'')+
    'JOIN chapters c ON c.id=s.chapter_id JOIN tractates t ON t.id=c.tractate_id '+
    'WHERE l.bhs_book=? AND l.bhs_chapter=? ORDER BY l.bhs_verse,l.display_order').all(book,chapter) as Array<{verse:number;segmentId:number;unitId:number|null;tractate:string;chapter:number;mishnah:number;displayOrder:number;linkKind:string;evidenceText:string}>
  const byVerse:MishnahBhsChapter['byVerse']={}
  for(const {verse,linkKind,evidenceText,...reference} of rows){const list=(byVerse[String(verse)]??=[]);if(list.some(item=>item.segmentId===reference.segmentId&&item.mishnah===reference.mishnah))continue;list.push({...reference,kind:curatedKind(linkKind),evidence:evidenceText})}
  return {available:true,byVerse}
}

/** Read the native passage and any Kulp/Korean unit identity linked to it. */
export function loadMishnahBhsPassage(file:string|undefined,segmentId:number):MishnahBhsPassage{
  if(!Number.isSafeInteger(segmentId)||segmentId<1)throw new Error('Invalid Mishnah segment')
  const db=open(file);if(!db)throw new Error('Mishnah database unavailable')
  const row=db.prepare('SELECT s.id segment_id,s.chapter_id,c.chapter_number,t.name_en tractate,s.text,'+
    'l.mishnah_number,COALESCE(l.unit_id,a.unit_id) unit_id,'+
    // alignment offsets often mark only the (א) anchor, so read from that anchor to the end of the segment
    '(SELECT substr(s.text,al.start_offset+1) FROM sefaria_segment_alignment al WHERE al.segment_id=s.id AND al.unit_id=l.unit_id ORDER BY al.start_offset LIMIT 1) aligned_text '+
    'FROM segments s JOIN chapters c ON c.id=s.chapter_id JOIN tractates t ON t.id=c.tractate_id '+
    'LEFT JOIN mishnah_bhs_links l ON l.segment_id=s.id LEFT JOIN sefaria_segment_alignment a ON a.segment_id=s.id '+
    'WHERE s.id=? ORDER BY l.display_order,a.start_offset LIMIT 1').get(segmentId) as {segment_id:number;chapter_id:number;chapter_number:number;tractate:string;text:string;aligned_text:string|null;mishnah_number:number;unit_id:number|null}|undefined
  if(!row)throw new Error('Mishnah segment not found')
  const unitId=row.unit_id
  const english=unitId===null?undefined:db.prepare('SELECT plain_text FROM sefaria_units WHERE id=?').get(unitId) as {plain_text:string}|undefined
  const korean=unitId===null?undefined:db.prepare('SELECT text FROM mishnah_ko_units WHERE unit_id=?').get(unitId) as {text:string}|undefined
  const token=db.prepare('SELECT id,word_position FROM words WHERE segment_id=? ORDER BY word_position,id LIMIT 1').get(segmentId) as {id:number;word_position:number}|undefined
  return {
    text:row.aligned_text??row.text,tractate:row.tractate,chapter:row.chapter_number,mishnah:row.mishnah_number,
    english:english?.plain_text,korean:korean?.text,
    location:{corpusId:'mishnah',documentId:row.chapter_id,contextUnitId:row.segment_id,tokenId:token?.id??row.segment_id,tokenPosition:token?.word_position??1}
  }
}

/** Indexed native Mishnah segment → BHS verse lookup for the reverse Reader toggle. */
export function loadBhsReferencesForMishnahChapter(file:string|undefined,chapterId:number):BhsReferencesForMishnah{
  if(!validChapter(chapterId))throw new Error('Invalid Mishnah chapter')
  const db=open(file);if(!db)return {available:false,bySegment:{}}
  if(!hasLinks(db))return {available:false,bySegment:{}}
  const evidence=hasEvidence(db)
  const kind=(db.prepare("SELECT name FROM pragma_table_info('mishnah_bhs_links')").all() as Array<{name:string}>).some(column=>column.name==='evidence_type')?'l.evidence_type':"''"
  const rows=db.prepare('SELECT l.segment_id AS segmentId,l.bhs_book AS book,l.bhs_chapter AS chapter,'+
    'l.bhs_verse AS verse,l.display_order AS displayOrder,'+
    (evidence?`COALESCE(e.raw_category,CASE WHEN ${kind}='curated_indirect' THEN 'indirect' WHEN ${kind}='curated_topic' THEN 'topic' ELSE 'direct' END)`:`CASE WHEN ${kind}='curated_indirect' THEN 'indirect' WHEN ${kind}='curated_topic' THEN 'topic' ELSE 'direct' END`)+" AS linkKind,"+(evidence?"COALESCE(e.resolution_note,'')":"''")+' AS evidenceText FROM mishnah_bhs_links l '+
    (evidence?'LEFT JOIN mishnah_bhs_link_evidence e ON e.id=l.evidence_id ':'')+
    'JOIN segments s ON s.id=l.segment_id WHERE s.chapter_id=? '+
    'ORDER BY l.segment_id,l.display_order,l.bhs_book,l.bhs_chapter,l.bhs_verse').all(chapterId) as Array<{segmentId:number;book:string;chapter:number;verse:number;displayOrder:number;linkKind:string;evidenceText:string}>
  const bySegment:BhsReferencesForMishnah['bySegment']={}
  for(const {segmentId,linkKind,evidenceText,...reference} of rows)(bySegment[String(segmentId)]??=[]).push({...reference,kind:curatedKind(linkKind),evidence:evidenceText})
  return {available:true,bySegment}
}
