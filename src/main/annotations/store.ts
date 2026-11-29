import Database from 'better-sqlite3'
import { existsSync,mkdirSync,renameSync } from 'node:fs'
import path from 'node:path'
import { corpusById } from '../../shared/corpusRegistry'
import { HIGHLIGHT_STYLES,type AnnotationContext,type AnnotationTarget,type HighlightStyle,type UserAnnotation } from '../../shared/annotations'

// User highlights and notes live in one visible file at the top of the Research DB Root (user decision, 2026-10-01).
export const ANNOTATION_FILE_NAME='Memo and Highlight.sqlite'
export const annotationDatabasePath=(researchRoot:string)=>path.join(researchRoot,ANNOTATION_FILE_NAME)
// Before 0.8.2 the file was <root>/.ancient-corpus-library/annotations.sqlite; it is moved (never copied) on first open.
export const legacyAnnotationDatabasePath=(researchRoot:string)=>path.join(researchRoot,'.ancient-corpus-library','annotations.sqlite')
function moveLegacy(researchRoot:string,file:string){
  const legacy=legacyAnnotationDatabasePath(researchRoot)
  if(existsSync(file)||!existsSync(legacy))return
  for(const suffix of ['','-wal','-shm'])if(existsSync(legacy+suffix))renameSync(legacy+suffix,file+suffix)
}

/** Opens (and migrates) the notes & highlights file; also used by cloud sync to apply remote changes. */
export function openAnnotationDatabase(researchRoot:string){return open(researchRoot)}
function open(researchRoot:string){
  const file=annotationDatabasePath(researchRoot)
  mkdirSync(researchRoot,{recursive:true})
  moveLegacy(researchRoot,file)
  const db=new Database(file)
  try{
    const version=Number(db.pragma('user_version',{simple:true}))
    if(version>3)throw new Error('Annotation database schema is newer than this app supports.')
    if(version===0){db.exec(`CREATE TABLE IF NOT EXISTS annotations(
      corpus_id TEXT NOT NULL,target_type TEXT NOT NULL CHECK(target_type IN ('passage','token')),
      target_key TEXT NOT NULL,highlight INTEGER NOT NULL DEFAULT 0 CHECK(highlight IN (0,1)),
      note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
      PRIMARY KEY(corpus_id,target_type,target_key)
    ) WITHOUT ROWID; PRAGMA user_version=1`)}
    if(Number(db.pragma('user_version',{simple:true}))===1)db.transaction(()=>{
      db.exec(`CREATE TABLE annotations_v2(
        corpus_id TEXT NOT NULL,target_type TEXT NOT NULL CHECK(target_type IN ('passage','token','range')),
        target_key TEXT NOT NULL,highlight INTEGER NOT NULL DEFAULT 0 CHECK(highlight IN (0,1)),
        note TEXT NOT NULL DEFAULT '',created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
        highlight_style TEXT NOT NULL DEFAULT 'blue',range_json TEXT,
        PRIMARY KEY(corpus_id,target_type,target_key)
      ) WITHOUT ROWID;
      INSERT INTO annotations_v2(corpus_id,target_type,target_key,highlight,note,created_at,updated_at)
        SELECT corpus_id,target_type,target_key,highlight,note,created_at,updated_at FROM annotations;
      DROP TABLE annotations;
      ALTER TABLE annotations_v2 RENAME TO annotations;
      PRAGMA user_version=2`)
    })()
    // v3: readable context (label, excerpt, reader location) for the notes & highlights collection; filled when an annotation is saved
    if(Number(db.pragma('user_version',{simple:true}))===2)db.transaction(()=>{
      db.exec(`ALTER TABLE annotations ADD COLUMN label TEXT;ALTER TABLE annotations ADD COLUMN excerpt TEXT;ALTER TABLE annotations ADD COLUMN location_json TEXT;PRAGMA user_version=3`)
    })()
    return db
  }catch(error){db.close();throw error}
}

function validate(target:AnnotationTarget){
  if(!corpusById(target.corpusId)||target.corpusId==='bdb'||!['passage','token','range'].includes(target.targetType)||!target.targetKey||target.targetKey.length>512)throw new Error('Invalid annotation target')
  if(target.targetType==='range'){
    const range=target.range
    if(!range||!['source','translation','correspondence'].includes(range.layer)||range.layer!=='source'&&!range.editionId||range.layer==='source'&&range.editionId!==null||!range.start.unitId||!range.end.unitId||!Number.isSafeInteger(range.start.offset)||!Number.isSafeInteger(range.end.offset)||range.start.offset<0||range.end.offset<0||!range.quote||range.quote.length>20_000)throw new Error('Invalid annotation range')
    if(target.targetKey!==JSON.stringify([range.documentId,range.documentOccurrenceId,range.layer,range.editionId,range.start.unitId,range.start.offset,range.end.unitId,range.end.offset]))throw new Error('Invalid annotation range key')
  }
}
type Row={corpus_id:string;target_type:string;target_key:string;highlight:number;highlight_style:string;range_json:string|null;note:string;created_at:string;updated_at:string;label?:string|null;excerpt?:string|null;location_json?:string|null}
const context=(row:Row):Pick<UserAnnotation,'context'>=>{if(!row.label||!row.location_json)return {};try{return {context:{label:row.label,excerpt:row.excerpt??'',location:JSON.parse(row.location_json)}}}catch{return {}}}
// A damaged range_json must not hide every other note: that one row is listed without its range.
const rangeOf=(row:Row):Pick<UserAnnotation,'range'>=>{if(!row.range_json)return {};try{return {range:JSON.parse(row.range_json) as UserAnnotation['range']}}catch{return {}}}
const convert=(row:Row):UserAnnotation=>({...context(row),corpusId:row.corpus_id as UserAnnotation['corpusId'],targetType:row.target_type as UserAnnotation['targetType'],targetKey:row.target_key,highlight:row.highlight===1,highlightStyle:HIGHLIGHT_STYLES.find(style=>style===row.highlight_style)??'blue',...rangeOf(row),note:row.note,createdAt:row.created_at,updatedAt:row.updated_at})

export function listAnnotations(researchRoot:string,corpusId:UserAnnotation['corpusId']):UserAnnotation[]{
  if(!corpusById(corpusId))throw new Error('Invalid corpus')
  const db=open(researchRoot)
  try{return (db.prepare('SELECT * FROM annotations WHERE corpus_id=?').all(corpusId) as Row[]).map(convert)}finally{db.close()}
}

const validContext=(context:AnnotationContext|undefined):AnnotationContext|undefined=>{
  if(!context||typeof context.label!=='string'||!context.label.trim()||typeof context.excerpt!=='string'||!context.location||!corpusById(context.location.corpusId))return undefined
  return {label:context.label.trim().slice(0,200),excerpt:context.excerpt.slice(0,300),location:context.location}
}

/** Every annotation of every corpus (newest first) for the "My notes & highlights" collection. */
export function listAllAnnotations(researchRoot:string):UserAnnotation[]{
  const db=open(researchRoot)
  try{return (db.prepare('SELECT * FROM annotations ORDER BY updated_at DESC').all() as Row[]).map(convert)}finally{db.close()}
}

/** Fills the readable context of an existing annotation (older rows) without touching its content or timestamps. */
export function setAnnotationContext(researchRoot:string,target:AnnotationTarget,context:AnnotationContext):boolean{
  validate(target);const ctx=validContext(context);if(!ctx)return false
  const db=open(researchRoot)
  try{return db.prepare('UPDATE annotations SET label=?,excerpt=?,location_json=? WHERE corpus_id=? AND target_type=? AND target_key=?').run(ctx.label,ctx.excerpt,JSON.stringify(ctx.location),target.corpusId,target.targetType,target.targetKey).changes>0}finally{db.close()}
}

export function saveAnnotation(researchRoot:string,target:AnnotationTarget,highlight:boolean,note:string,style:HighlightStyle='yellow',context?:AnnotationContext):UserAnnotation|null{
  validate(target)
  if(typeof highlight!=='boolean'||typeof note!=='string'||note.length>100_000||!HIGHLIGHT_STYLES.includes(style))throw new Error('Invalid annotation content')
  const ctx=validContext(context)
  const db=open(researchRoot)
  try{
    const clean=note.trim(),now=new Date().toISOString()
    if(!highlight&&!clean){db.prepare('DELETE FROM annotations WHERE corpus_id=? AND target_type=? AND target_key=?').run(target.corpusId,target.targetType,target.targetKey);return null}
    // a save without context (older callers) keeps any context already stored
    db.prepare(`INSERT INTO annotations(corpus_id,target_type,target_key,highlight,note,created_at,updated_at,highlight_style,range_json,label,excerpt,location_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(corpus_id,target_type,target_key) DO UPDATE SET highlight=excluded.highlight,note=excluded.note,updated_at=excluded.updated_at,highlight_style=excluded.highlight_style,range_json=excluded.range_json,
        label=COALESCE(excluded.label,annotations.label),excerpt=COALESCE(excluded.excerpt,annotations.excerpt),location_json=COALESCE(excluded.location_json,annotations.location_json)`).run(target.corpusId,target.targetType,target.targetKey,highlight?1:0,clean,now,now,style,target.range?JSON.stringify(target.range):null,ctx?.label??null,ctx?.excerpt??null,ctx?JSON.stringify(ctx.location):null)
    return convert(db.prepare('SELECT * FROM annotations WHERE corpus_id=? AND target_type=? AND target_key=?').get(target.corpusId,target.targetType,target.targetKey) as Row)
  }finally{db.close()}
}
