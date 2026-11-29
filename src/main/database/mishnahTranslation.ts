import {openPooledReadonly} from './readonlyPool'
import type { DocumentReaderUnit } from '../../shared/types'

/** Only a complete, ordered series certifies spans; grid positions are not verses. */
export function recoverMishnahAnchors(segments:Array<{id:number;text:string}>,count:number):Map<number,number[]> {
  const anchors:Array<{id:number;number:number}>=[]
  const values:Record<string,number>={א:1,ב:2,ג:3,ד:4,ה:5,ו:6,ז:7,ח:8,ט:9,י:10,כ:20,ל:30,מ:40,נ:50,ס:60,ע:70,פ:80,צ:90,ק:100,ר:200,ש:300,ת:400}
  for(const segment of segments)for(const match of segment.text.matchAll(/(?:^|\n)\s*(?:[A-Z]\s+)?(?:\(([א-ת״׳]+)\)|\)([א-ת״׳]+)\()/g)) {
    const number=[...(match[1]??match[2])].reduce((sum,char)=>sum+(values[char]??0),0)
    if(number<=count&&number>0)anchors.push({id:segment.id,number})
  }
  if(anchors.length!==count||anchors.some((anchor,index)=>anchor.number!==index+1))return new Map()
  const result=new Map<number,number[]>()
  // Render each translation once at its explicit anchor, not on every grid continuation.
  for(const anchor of anchors)result.set(anchor.id,[...(result.get(anchor.id)??[]),anchor.number])
  return result
}

/** Add Kulp once per canonical mishnah, never equating a grid segment with a verse. */
export function attachMishnahEnglish(path: string, units: DocumentReaderUnit[]): DocumentReaderUnit[] {
  if (!units.length) return units
  const db = openPooledReadonly(path)
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='sefaria_segment_alignment'").get()) return units
  // evidence 'absent_from_source_edition': the mishnah is missing from the chaver.com text; its English is shown before the next one
  // Korean (table mishnah_ko_units; translated from Kulp's English, credited in About): shown before the English, after the Hebrew.
  const korean = db.prepare("SELECT 1 FROM sqlite_master WHERE name='mishnah_ko_units'").get() ? db.prepare('SELECT text FROM mishnah_ko_units WHERE unit_id=?') : undefined
  const statement = db.prepare(`SELECT u.id,u.chapter,u.unit_number,u.plain_text,a.evidence
    FROM sefaria_segment_alignment a JOIN sefaria_reading_units u ON u.id=a.unit_id
    WHERE a.segment_id=? ORDER BY a.start_offset,u.unit_number`)
  const seen = new Set<number>()
  const recovered=new Map<number,Array<{id:number;chapter:number;unit_number:number;plain_text:string}>>()
  const chapters=db.prepare(`SELECT DISTINCT t.id tractate_id,t.name_en,c.chapter_number FROM segments s JOIN chapters c ON c.id=s.chapter_id JOIN tractates t ON t.id=c.tractate_id WHERE s.id=?`)
  const visited=new Set<string>()
  for(const unit of units){const chapter=chapters.get(unit.id) as {tractate_id:number;name_en:string;chapter_number:number}|undefined;if(!chapter)continue;const key=`${chapter.tractate_id}:${chapter.chapter_number}`;if(visited.has(key))continue;visited.add(key)
    const english=db.prepare('SELECT id,chapter,unit_number,plain_text FROM sefaria_reading_units WHERE canonical_name=? AND chapter=? ORDER BY unit_number').all(chapter.name_en==='Taanit'?"Ta'anit":chapter.name_en,chapter.chapter_number) as Array<{id:number;chapter:number;unit_number:number;plain_text:string}>
    const segments=db.prepare('SELECT s.id,s.text FROM segments s JOIN chapters c ON c.id=s.chapter_id WHERE c.tractate_id=? AND c.chapter_number=? ORDER BY c.id,s.row_number,s.column_number,s.id').all(chapter.tractate_id,chapter.chapter_number) as Array<{id:number;text:string}>
    for(const [id,numbers] of recoverMishnahAnchors(segments,english.length))recovered.set(id,english.filter(row=>numbers.includes(row.unit_number)))
  }
  return units.map(unit => {
    const translations: NonNullable<DocumentReaderUnit['sourceTranslations']> = []
    const rows=statement.all(unit.id) as Array<{id:number;chapter:number;unit_number:number;plain_text:string;evidence?:string}>
    for (const row of [...rows,...(recovered.get(Number(unit.id))??[])] as Array<{id:number;chapter:number;unit_number:number;plain_text:string;evidence?:string}>) {
      if (seen.has(row.id)) continue
      seen.add(row.id)
      const ko = korean?.get(row.id) as { text: string } | undefined, note = row.evidence === 'absent_from_source_edition'
      if (ko) translations.push({ id: row.id + 10_000_000, languageCode: 'ko', languageLabel: `한국어 · ${row.chapter}:${row.unit_number}${note ? ' · 이 히브리어 판본에는 없음' : ''}`, text: ko.text })
      translations.push({ id: row.id, languageCode: 'en', languageLabel: `English · ${row.chapter}:${row.unit_number} · Joshua Kulp${row.evidence==='absent_from_source_edition'?' · not in this Hebrew edition':''}`, text: row.plain_text })
    }
    return translations.length ? { ...unit, sourceTranslations: [...(unit.sourceTranslations ?? []), ...translations] } : unit
  })
}
