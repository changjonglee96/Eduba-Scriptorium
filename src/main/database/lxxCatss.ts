import { stat } from 'node:fs/promises'
import type { CorpusSearchResult, LxxCorrespondenceOccurrence, LxxGreekProfile, LxxHebrewProfile, LxxProfileEntry, LxxProfileFilters, QueryResult, SearchCondition } from '../../shared/types'
import { hebrewLemmaSearchKey } from '../../shared/hebrew'
import { runReadonlyQuery } from './readonlyExecutor'
import type { CatssNote } from '../../shared/catssNotes'

/** Runtime contract written by build_lxx_catss_sqlite.py. */
export const LXX_CATSS_RUNTIME_CONTRACT = 'sqlite-only; read-only; fileMustExist; PRAGMA query_only=ON'
export const LXX_CATSS_SCHEMA_VERSION = '2'
const REQUIRED_TABLES = [
  'words', 'books', 'chapters', 'verses',
  'catss_build_metadata', 'catss_editions', 'catss_source_files', 'catss_source_lines',
  'catss_verse_blocks', 'catss_greek_units', 'catss_hebrew_units', 'catss_greek_morphology',
  'alignment_groups', 'alignment_members', 'alignment_relations', 'alignment_notes',
  'canonical_lxx_token_mappings', 'bhs_token_mappings'
] as const

const compatibilityCache = new Map<string, Promise<void>>()
// The CATSS database is read-only, so a BHS chapter's correspondence rows never change: keep the last chapters in memory.
const chapterRowsCache = new Map<string, Array<Record<string, unknown>>>()
async function cachedChapterRows(kind: string, path: string, ids: Array<string | number>, load: () => Promise<Array<Record<string, unknown>>>) {
  const key = `${kind}\u0000${path}\u0000${ids.length}\u0000${ids[0]}\u0000${ids.at(-1)}\u0000${ids.join(',')}`
  const cached = chapterRowsCache.get(key)
  if (cached) return cached
  const rows = await load()
  chapterRowsCache.set(key, rows)
  while (chapterRowsCache.size > 48) chapterRowsCache.delete(chapterRowsCache.keys().next().value as string)
  return rows
}
const text = (value: unknown) => value === null || value === undefined ? '' : String(value)
const number = (value: unknown) => Number(value ?? 0)
const placeholders = (values: unknown[]) => values.map(() => '?').join(',')
const confident = ['exact', 'grouped_exact', 'context_confirmed'] as const
// CATSS groups are visualization identities.  A member is a direct lexical
// candidate only when both sides have the same cardinality and source order,
// including the ordinary 1:1 case.  Unequal-cardinality groups remain intact
// for Reader highlighting but are not fabricated into member-level pairs.
const directLexicalMember = `
  AND hm.member_order=gm.member_order
  AND (SELECT COUNT(*) FROM alignment_members hx WHERE hx.alignment_group_id=ag.id AND hx.side_role='MT_A')
      =(SELECT COUNT(*) FROM alignment_members gx WHERE gx.alignment_group_id=ag.id AND gx.side_role='LXX')`

export function correspondencePredicate(value: string, operator: SearchCondition['operator']) {
  const escaped = value.replace(/[\\%_]/g, char => '\\' + char)
  if (operator === 'equals') return { sql: '=', value }
  const pattern = operator === 'startsWith' ? escaped + '%' : operator === 'endsWith' ? '%' + escaped : '%' + escaped + '%'
  return { sql: "LIKE ? ESCAPE '\\'", value: pattern }
}

async function pagedBhsWordIds(bhsDatabasePath: string, field: 'lexeme'|'surface_search', value: string, book?: string, operator: SearchCondition['operator'] = 'equals') {
  const ids: number[] = []
  const predicate = correspondencePredicate(value, operator)
  let after = 0
  for (;;) {
    const page = await runReadonlyQuery(bhsDatabasePath, {
      corpusId: 'bhs',
      sql: `SELECT id FROM words WHERE ${field} ${predicate.sql === '=' ? '= ?' : predicate.sql} AND id>?${book ? ' AND book=?' : ''} ORDER BY id LIMIT 5000`,
      params: [predicate.value, after, ...(book ? [book] : [])], maxRows: 5000, timeoutMs: 45_000
    }, {inProcess:operator==='equals' && !book})
    ids.push(...page.rows.map(row => number(row.id)))
    if (page.rows.length < 5000) return ids
    after = ids[ids.length - 1]
  }
}

export async function requireLxxCatssDatabase(dbPath: string): Promise<void> {
  const info = await stat(dbPath)
  const key = `${dbPath}:${info.ino}:${info.size}:${info.mtimeMs}`
  const cached = compatibilityCache.get(key)
  if (cached) return cached
  const pending = (async () => {
    const names = await runReadonlyQuery(dbPath, { corpusId: 'lxx', sql: "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'", maxRows: 500 }, { inProcess: true })
    const present = new Set(names.rows.map(row => text(row.name)))
    const missing = REQUIRED_TABLES.filter(name => !present.has(name))
    if (missing.length) throw new Error(`Incompatible LXX SQLite database: lxx_catss.sqlite is missing required tables (${missing.join(', ')}).`)
    const metadata = await runReadonlyQuery(dbPath, { corpusId: 'lxx', sql: "SELECT key,value FROM catss_build_metadata WHERE key IN ('schema_version','runtime_contract')", maxRows: 10 }, { inProcess: true })
    const values = new Map(metadata.rows.map(row => [text(row.key), text(row.value)]))
    if (values.get('schema_version') !== LXX_CATSS_SCHEMA_VERSION) throw new Error(`Incompatible LXX SQLite database: CATSS schema version ${values.get('schema_version') ?? 'missing'} is not supported.`)
    if (values.get('runtime_contract') !== LXX_CATSS_RUNTIME_CONTRACT) throw new Error('Incompatible LXX SQLite database: the SQLite-only runtime contract is missing.')
    const count = await runReadonlyQuery(dbPath, { corpusId: 'lxx', sql: 'SELECT COUNT(*) AS count FROM words', maxRows: 1 })
    if (number(count.rows[0]?.count) !== 623693) throw new Error(`Incompatible LXX SQLite database: canonical words count ${number(count.rows[0]?.count)} does not match the expected 623693.`)
  })()
  compatibilityCache.clear()
  compatibilityCache.set(key, pending)
  try { await pending } catch (error) { compatibilityCache.delete(key); throw error }
}

type CorrespondenceOptions = { bhsDatabasePath?: string; bookScope?: string }

/**
 * Search the existing BHS word identity and then traverse the CATSS relational
 * mapping. No surface-string re-search or per-token query is used.
 */
export async function searchLxxHebrewCorrespondences(
  lxxDatabasePath: string,
  condition: SearchCondition,
  page: number,
  pageSize: number,
  options: CorrespondenceOptions = {}
): Promise<CorpusSearchResult> {
  if (!options.bhsDatabasePath) return { corpusId: 'lxx', total: 0, error: 'Hebrew → LXX correspondence search requires the BHS SQLite database.' }
  await requireLxxCatssDatabase(lxxDatabasePath)
  const value = condition.field === 'lemma' ? hebrewLemmaSearchKey(condition.value) : condition.value.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC')
  const field = condition.field === 'lemma' ? 'lexeme' : 'surface_search'
  const bhsIds = await pagedBhsWordIds(options.bhsDatabasePath, field, value, undefined, condition.operator)
  if (!bhsIds.length) return emptyCorrespondenceResult(condition)
  // JSON carries only bounded-source identities, not token/context rows. SQLite
  // counts and pages the Greek result; no silent candidate/result truncation.
  const joins = `FROM json_each(?) wanted
    JOIN bhs_token_mappings bm ON bm.bhs_word_id=wanted.value
    JOIN alignment_members hm ON hm.hebrew_unit_id=bm.catss_hebrew_unit_id AND hm.side_role='MT_A'
    JOIN alignment_groups ag ON ag.id=hm.alignment_group_id
    JOIN alignment_members gm ON gm.alignment_group_id=ag.id AND gm.side_role='LXX'
    JOIN canonical_lxx_token_mappings cm ON cm.catss_greek_unit_id=gm.greek_unit_id
    JOIN words lw ON lw.id=cm.canonical_word_id
    WHERE bm.mapping_status IN ('exact','grouped_exact','context_confirmed')
      AND cm.mapping_status IN ('exact','sequence_confirmed')
      ${options.bookScope?'AND lw.book = ?':''}
      ${directLexicalMember}`
  const params = options.bookScope?[JSON.stringify(bhsIds),options.bookScope]:[JSON.stringify(bhsIds)]
  const count = await runReadonlyQuery(lxxDatabasePath, {corpusId:'lxx', sql:`SELECT COUNT(*) AS total FROM (SELECT lw.id ${joins} GROUP BY lw.id)`, params, maxRows:1})
  const total = number(count.rows[0]?.total)
  const limit = Math.min(5000, Math.max(1, pageSize))
  const offset = Math.max(0, page - 1) * limit
  const result = await runReadonlyQuery(lxxDatabasePath, {
    corpusId:'lxx',
    sql:`WITH matched AS (
      SELECT lw.id,MIN(ag.id) AS group_id,MIN(cm.mapping_status) AS mapping_status
      ${joins} GROUP BY lw.id ORDER BY lw.id LIMIT ? OFFSET ?
    )
    SELECT lw.id AS word_id,lw.book,lw.chapter,lw.verse,lw.word_position,
      lw.surface,lw.normalized,lw.lemma,COALESCE(lw.gloss,lw.bol_gloss) AS meaning,
      m.mapping_status,ag.relation_type,ag.id AS alignment_group_id,
      vb.canonical_lxx_book AS edition_book,ed.code AS edition
    FROM matched m JOIN words lw ON lw.id=m.id
    JOIN alignment_groups ag ON ag.id=m.group_id
    JOIN catss_verse_blocks vb ON vb.id=ag.verse_block_id
    JOIN catss_editions ed ON ed.id=vb.edition_id ORDER BY lw.id`,
    params:[...params,limit,offset], maxRows:limit
  })
  result.rows = result.rows.map(row => ({...row, reference:`${text(row.book)} ${text(row.chapter)}:${text(row.verse)}`, source:'CATSS alignment → canonical LXX'}))
  result.columns = Object.keys(result.rows[0] ?? {word_id:0})
  result.truncated = total > offset + result.rows.length
  return {corpusId:'lxx',result,total,relation:'BHS → CATSS alignment → canonical LXX words',resultUnit:'tokens',searchInterpretation:condition.field==='lemma'?'lxx-hebrew-lemma':'lxx-hebrew-form',searchDescription:`Hebrew ${condition.field === 'lemma' ? 'lemma' : 'form'} → LXX correspondence (confident mappings; all ${bhsIds.length} BHS candidates; count unit: canonical Greek token)`}

}

function emptyCorrespondenceResult(condition: SearchCondition): CorpusSearchResult {
  const queryResult: QueryResult = { queryId: `lxx-catss-empty-${Date.now()}`, corpusId: 'lxx', columns: ['word_id', 'surface', 'lemma', 'meaning', 'reference'], rows: [], rowCount: 0, truncated: false, durationMs: 0, sql: 'CATSS relational correspondence query', params: [] }
  return { corpusId: 'lxx', result: queryResult, total: 0, relation: 'BHS → CATSS alignment → canonical LXX words', resultUnit: 'tokens', searchInterpretation:condition.field==='lemma'?'lxx-hebrew-lemma':'lxx-hebrew-form', searchDescription: `Hebrew ${condition.field === 'lemma' ? 'lemma' : 'form'} → LXX correspondence` }
}

export async function getLxxWordMtCorrespondence(lxxDatabasePath: string, lxxWordId: string | number, bhsDatabasePath?: string) {
  await requireLxxCatssDatabase(lxxDatabasePath)
  const result = await runReadonlyQuery(lxxDatabasePath, {
    corpusId: 'lxx', maxRows: 500,
    sql: `SELECT ag.id AS alignment_group_id,ag.relation_type,ag.is_omission,ag.is_addition,
                 ag.is_transposition,ag.is_continuation,ed.code AS edition,
                 hu.id AS hebrew_unit_id,hu.unicode_surface AS hebrew_surface,bm.bhs_word_id
          FROM canonical_lxx_token_mappings cm
          JOIN catss_greek_units gu ON gu.id=cm.catss_greek_unit_id
          JOIN alignment_members gm ON gm.greek_unit_id=gu.id
          JOIN alignment_groups ag ON ag.id=gm.alignment_group_id
          LEFT JOIN alignment_members hm ON hm.alignment_group_id=ag.id AND hm.side_role='MT_A'
          LEFT JOIN catss_hebrew_units hu ON hu.id=hm.hebrew_unit_id
          JOIN catss_verse_blocks vb ON vb.id=ag.verse_block_id
          JOIN catss_editions ed ON ed.id=vb.edition_id
          LEFT JOIN bhs_token_mappings bm ON bm.catss_hebrew_unit_id=hu.id AND bm.mapping_status IN ('exact','grouped_exact','context_confirmed')
          WHERE cm.canonical_word_id=? ORDER BY ag.id,hm.member_order`,
    params: [lxxWordId]
  })
  if (!bhsDatabasePath || !result.rows.length) return result.rows
  const ids = [...new Set(result.rows.map(row => row.bhs_word_id).filter(value => value !== null && value !== undefined))]
  if (!ids.length) return result.rows
  const bhs = await runReadonlyQuery(bhsDatabasePath, { corpusId: 'bhs', sql: `SELECT id,surface,lexeme,book,chapter,verse,word_number FROM words WHERE id IN (${placeholders(ids)})`, params: ids, maxRows: 500 })
  const byId = new Map(bhs.rows.map(row => [String(row.id), row]))
  return result.rows.map(row => ({ ...row, ...(byId.get(String(row.bhs_word_id)) ?? {}) }))
}

export async function getBhsWordsLxxCorrespondence(lxxDatabasePath: string, bhsWordIds: Array<string | number>) {
  if (!bhsWordIds.length) return [] as Array<Record<string, unknown>>
  await requireLxxCatssDatabase(lxxDatabasePath)
  return cachedChapterRows('getBhsWordsLxxCorrespondence', lxxDatabasePath, bhsWordIds, async () => (await runReadonlyQuery(lxxDatabasePath, {
    corpusId: 'lxx', maxRows: 5000,
    sql: `SELECT DISTINCT bm.bhs_word_id,lw.id AS word_id,lw.surface,lw.lemma,lw.part_of_speech,lw.morphology_raw AS morphology,
                 COALESCE(lw.gloss,lw.bol_gloss) AS meaning,lw.book,lw.chapter,lw.verse,
                 ag.id AS alignment_group_id,ag.relation_type,ag.is_omission,ag.is_addition,
                 ag.is_transposition,ag.is_continuation,ag.has_retroversion,cm.mapping_status,ed.code AS edition
          FROM bhs_token_mappings bm
          JOIN catss_hebrew_units hu ON hu.id=bm.catss_hebrew_unit_id
          JOIN alignment_members hm ON hm.hebrew_unit_id=hu.id AND hm.side_role='MT_A'
          JOIN alignment_groups ag ON ag.id=hm.alignment_group_id
          JOIN catss_verse_blocks vb ON vb.id=ag.verse_block_id
          JOIN catss_editions ed ON ed.id=vb.edition_id
          JOIN alignment_members gm ON gm.alignment_group_id=ag.id AND gm.side_role='LXX'
          JOIN canonical_lxx_token_mappings cm ON cm.catss_greek_unit_id=gm.greek_unit_id
          JOIN words lw ON lw.id=cm.canonical_word_id
          WHERE bm.bhs_word_id IN (${placeholders(bhsWordIds)})
            AND bm.mapping_status IN ('exact','grouped_exact','context_confirmed')
            AND cm.mapping_status IN ('exact','sequence_confirmed')
            AND (ed.code='2Esdr' AND vb.raw_book IN ('Ezr','Neh') OR ed.id=(SELECT MIN(default_ed.id) FROM catss_editions default_ed WHERE default_ed.bhs_book=ed.bhs_book))
          ORDER BY bm.bhs_word_id,lw.id`, params: bhsWordIds
  }, { inProcess: true })).rows)
}

/**
 * Return every CATSS Greek member linked to the supplied BHS word IDs,
 * including members that have no canonical LXX mapping.  This is used by the
 * parallel Reader so highlighting follows alignment-group identity rather
 * than a surface-string lookup.
 */
export async function getBhsWordsCatssMembers(lxxDatabasePath: string, bhsWordIds: Array<string | number>) {
  if (!bhsWordIds.length) return [] as Array<Record<string, unknown>>
  await requireLxxCatssDatabase(lxxDatabasePath)
  return cachedChapterRows('getBhsWordsCatssMembers', lxxDatabasePath, bhsWordIds, async () => (await runReadonlyQuery(lxxDatabasePath, {
    corpusId: 'lxx', maxRows: 20_000,
    sql: `SELECT DISTINCT bm.bhs_word_id,ag.id AS alignment_group_id,ag.relation_type,
                 ag.is_omission,ag.is_addition,ag.is_transposition,ag.is_continuation,
                 ag.has_retroversion,ag.source_line_id,ag.verse_block_id,gm.id AS member_id,gm.member_order,
                 gu.id AS greek_unit_id,gu.source_order,gu.unicode_surface,gu.raw_beta,ed.code AS edition,
                 cm.canonical_word_id,lw.surface AS canonical_surface,lw.lemma AS canonical_lemma,
                 lw.part_of_speech AS canonical_part_of_speech,lw.morphology_raw AS canonical_morphology,
                 COALESCE(lw.gloss,lw.bol_gloss) AS canonical_meaning,cm.mapping_status
          FROM bhs_token_mappings bm
          JOIN catss_hebrew_units hu ON hu.id=bm.catss_hebrew_unit_id
          JOIN alignment_members hm ON hm.hebrew_unit_id=hu.id AND hm.side_role='MT_A'
          JOIN alignment_groups ag ON ag.id=hm.alignment_group_id
          JOIN catss_verse_blocks vb ON vb.id=ag.verse_block_id
          JOIN catss_editions ed ON ed.id=vb.edition_id
          LEFT JOIN alignment_members gm ON gm.alignment_group_id=ag.id AND gm.side_role='LXX'
          LEFT JOIN catss_greek_units gu ON gu.id=gm.greek_unit_id
          LEFT JOIN canonical_lxx_token_mappings cm ON cm.catss_greek_unit_id=gu.id
          LEFT JOIN words lw ON lw.id=cm.canonical_word_id
          WHERE bm.bhs_word_id IN (${placeholders(bhsWordIds)})
            AND bm.mapping_status IN ('exact','grouped_exact','context_confirmed')
            AND (ed.code='2Esdr' AND vb.raw_book IN ('Ezr','Neh') OR ed.id=(SELECT MIN(default_ed.id) FROM catss_editions default_ed WHERE default_ed.bhs_book=ed.bhs_book))
          ORDER BY gu.source_order,ag.id,gm.member_order`, params: bhsWordIds
  }, { inProcess: true })).rows)
}

/** CATSS parallel-block headers use MT coordinates; bracketed Greek labels
 * retain the original LXX coordinates. Read this bounded chapter independently
 * of word mappings so an entirely unlinked block can still be displayed. */
export async function getCatssBhsChapterBlocks(lxxDatabasePath: string, bhsBook: string, chapter: number) {
  await requireLxxCatssDatabase(lxxDatabasePath)
  // CATSS records Ezra and Nehemiah as separate MT headers under 2 Esdras.
  // Their parallel blocks carry MT chapter and verse coordinates directly.
  if (bhsBook === 'Esra' || bhsBook === 'Nehemia') {
    return cachedChapterRows('getCatssBhsChapterBlocks', lxxDatabasePath, [bhsBook, chapter], async () => (await runReadonlyQuery(lxxDatabasePath, {
      corpusId: 'lxx', maxRows: 500,
      sql: `SELECT vb.id, vb.verse, vb.verse_end
            FROM catss_verse_blocks vb JOIN catss_editions ed ON ed.id=vb.edition_id
            WHERE ed.code='2Esdr' AND vb.raw_book=? AND vb.chapter=? AND vb.block_kind='parallel'
            ORDER BY vb.block_ordinal`, params: [bhsBook === 'Esra' ? 'Ezr' : 'Neh', chapter]
    }, { inProcess: true })).rows)
  }
  return cachedChapterRows('getCatssBhsChapterBlocks', lxxDatabasePath, [bhsBook, chapter], async () => (await runReadonlyQuery(lxxDatabasePath, {
    corpusId: 'lxx', maxRows: 500,
    sql: `SELECT vb.id, vb.verse, vb.verse_end
          FROM catss_editions ed JOIN catss_verse_blocks vb ON vb.edition_id=ed.id
          WHERE ed.id=(SELECT MIN(id) FROM catss_editions WHERE bhs_book=?)
            AND vb.canonical_lxx_book=ed.canonical_lxx_book
            AND vb.canonical_chapter=? AND vb.block_kind='parallel'
          ORDER BY vb.block_ordinal`, params: [bhsBook, chapter]
  }, { inProcess: true })).rows)
}

/** Greek members of every CATSS group in the given verse blocks. The BHS layer reaches groups only through mapped MT words, so
 *  LXX pluses (no MT column, or only a column-b retroversion) are fetched here by their verse block and placed in source order. */
export async function getCatssGroupsInVerseBlocks(lxxDatabasePath: string, verseBlockIds: number[]) {
  if (!verseBlockIds.length) return [] as Array<Record<string, unknown>>
  await requireLxxCatssDatabase(lxxDatabasePath)
  return (await runReadonlyQuery(lxxDatabasePath, {
    corpusId: 'lxx', maxRows: 20_000,
    sql: `SELECT ag.id AS alignment_group_id,ag.relation_type,ag.is_omission,ag.is_addition,ag.is_transposition,ag.is_continuation,
                 ag.has_retroversion,ag.source_line_id,ag.verse_block_id,gm.id AS member_id,gm.member_order,
                 ed.code AS edition,vb.canonical_chapter,vb.verse,vb.verse_end,
                 gu.id AS greek_unit_id,gu.source_order,gu.unicode_surface,gu.raw_beta,
                 cm.canonical_word_id,lw.lemma AS canonical_lemma,lw.part_of_speech AS canonical_part_of_speech,
                 lw.morphology_raw AS canonical_morphology,COALESCE(lw.gloss,lw.bol_gloss) AS canonical_meaning,cm.mapping_status
          FROM alignment_groups ag
          JOIN catss_verse_blocks vb ON vb.id=ag.verse_block_id
          JOIN catss_editions ed ON ed.id=vb.edition_id
          JOIN alignment_members gm ON gm.alignment_group_id=ag.id AND gm.side_role='LXX'
          JOIN catss_greek_units gu ON gu.id=gm.greek_unit_id
          LEFT JOIN canonical_lxx_token_mappings cm ON cm.catss_greek_unit_id=gu.id
          LEFT JOIN words lw ON lw.id=cm.canonical_word_id
          WHERE ag.verse_block_id IN (${placeholders(verseBlockIds)})
          ORDER BY ag.source_line_id,gm.member_order`, params: verseBlockIds
  }, { inProcess: true })).rows
}

export async function getLxxWordsMtCorrespondence(lxxDatabasePath: string, lxxWordIds: Array<string | number>, bhsDatabasePath?: string) {
  if (!lxxWordIds.length) return [] as Array<Record<string, unknown>>
  await requireLxxCatssDatabase(lxxDatabasePath)
  const rows = (await runReadonlyQuery(lxxDatabasePath, {
    corpusId: 'lxx', maxRows: 5000,
    sql: `SELECT DISTINCT cm.canonical_word_id AS word_id,ag.id AS alignment_group_id,
                 ag.relation_type,ag.is_omission,ag.is_addition,ag.is_transposition,
                 ag.is_continuation,ed.code AS edition,bm.bhs_word_id
          FROM canonical_lxx_token_mappings cm
          JOIN catss_greek_units gu ON gu.id=cm.catss_greek_unit_id
          JOIN alignment_members gm ON gm.greek_unit_id=gu.id
          JOIN alignment_groups ag ON ag.id=gm.alignment_group_id
          LEFT JOIN alignment_members hm ON hm.alignment_group_id=ag.id AND hm.side_role='MT_A'
          LEFT JOIN catss_hebrew_units hu ON hu.id=hm.hebrew_unit_id
          JOIN catss_verse_blocks vb ON vb.id=ag.verse_block_id
          JOIN catss_editions ed ON ed.id=vb.edition_id
          LEFT JOIN bhs_token_mappings bm ON bm.catss_hebrew_unit_id=hu.id AND bm.mapping_status IN ('exact','grouped_exact','context_confirmed')
          WHERE cm.canonical_word_id IN (${placeholders(lxxWordIds)})
          ORDER BY cm.canonical_word_id,ag.id`, params: lxxWordIds
  })).rows
  if (!bhsDatabasePath) return rows
  const ids = [...new Set(rows.map(row => row.bhs_word_id).filter(value => value !== null && value !== undefined))]
  if (!ids.length) return rows
  const bhs = await runReadonlyQuery(bhsDatabasePath, { corpusId: 'bhs', sql: `SELECT id,surface,lexeme,book,chapter,verse,word_number FROM words WHERE id IN (${placeholders(ids)})`, params: ids, maxRows: 5000 })
  const byId = new Map(bhs.rows.map(row => [String(row.id), row]))
  return rows.map(row => ({ ...row, ...(byId.get(String(row.bhs_word_id)) ?? {}) }))
}

/** JoshB verses whose CATSS additions have no Hebrew-token anchor (shown as edition readings, not in the aligned stream). */
export const JOSHB_UNMAPPED_ADDENDUMS = new Set([
  '15:59','19:47','19:48','21:42','21:43','21:44','21:45',
  '22:21','22:23','22:25','22:26','22:28','22:29','22:32','22:33',
  '24:31','24:33','24:34'
])

/** Edition-specific Joshua B readings, keyed by the verse printed in CATSS.
 * These are not merged into the canonical LXX stream: Library readers may
 * reveal them as a separate reading just like the BHS CATSS layer does. */
export async function getJoshBEditionReadingsForLxxWords(
  lxxDatabasePath:string,
  words:Array<{book:string;chapter:string|number}>
):Promise<Map<string,string>>{
  const chapters=new Set(words.filter(word=>word.book==='Josh').map(word=>String(word.chapter)))
  const refs=[...JOSHB_UNMAPPED_ADDENDUMS].filter(ref=>chapters.has(ref.split(':')[0])).sort()
  if(!refs.length)return new Map()
  await requireLxxCatssDatabase(lxxDatabasePath)
  const rows=await cachedChapterRows('getJoshBEditionReadingsForLxxWords',lxxDatabasePath,refs,async()=>(await runReadonlyQuery(lxxDatabasePath,{
    corpusId:'lxx',maxRows:5000,
    sql:`SELECT vb.canonical_chapter,vb.verse,ag.id AS group_id,ag.group_order,
                gu.source_order,gm.member_order,gu.unicode_surface,gu.raw_beta
         FROM catss_editions ed JOIN catss_verse_blocks vb ON vb.edition_id=ed.id
         JOIN alignment_groups ag ON ag.verse_block_id=vb.id AND ag.is_addition=1
         JOIN alignment_members gm ON gm.alignment_group_id=ag.id AND gm.side_role='LXX'
         JOIN catss_greek_units gu ON gu.id=gm.greek_unit_id
         WHERE ed.code='JoshB' AND vb.block_kind='parallel' AND vb.canonical_lxx_book='Josh'
           AND (vb.canonical_chapter||':'||vb.verse) IN (SELECT value FROM json_each(?))
         ORDER BY vb.canonical_chapter,vb.verse,vb.block_ordinal,ag.group_order,gm.member_order`,
    params:[JSON.stringify(refs)]
  },{inProcess:true})).rows)
  const grouped=new Map<string,Map<number,string[]>>()
  for(const row of rows){
    const ref=`${number(row.canonical_chapter)}:${number(row.verse)}`,groups=grouped.get(ref)??new Map<number,string[]>(),groupId=number(row.group_id),parts=groups.get(groupId)??[],surface=text(row.unicode_surface)||text(row.raw_beta)
    if(surface)parts.push(surface)
    groups.set(groupId,parts);grouped.set(ref,groups)
  }
  return new Map([...grouped].map(([ref,groups])=>[ref,[...groups.values()].map(parts=>parts.join(' ').trim()).filter(Boolean).join(' · ')] as [string,string]).filter(([,reading])=>Boolean(reading)))
}

/** CATSS has several Joshua B blocks without a Hebrew-token anchor. Keep those
 * edition readings out of the BHS-aligned Greek stream and expose them as a
 * verse-level note on the current LXX text. The note is anchored to the first
 * Greek word at the same reference; for JoshB 24:34, absent from the current
 * LXX edition, it is attached to the final word of 24:33 and says so. */
export async function getJoshBEditionNotesForLxxWords(
  lxxDatabasePath:string,
  words:Array<{id:string|number;book:string;chapter:string|number;verse:string|number}>
):Promise<Map<string,CatssNote[]>>{
  const result=new Map<string,CatssNote[]>()
  const joshWords=words.filter(word=>word.book==='Josh')
  const chapters=new Set(joshWords.map(word=>String(word.chapter)))
  const refs=[...JOSHB_UNMAPPED_ADDENDUMS].filter(ref=>chapters.has(ref.split(':')[0])).sort()
  if(!refs.length)return result
  const byVerse=await getJoshBEditionReadingsForLxxWords(lxxDatabasePath,joshWords)
  const firstByRef=new Map<string,string>()
  for(const word of joshWords){const ref=`${word.chapter}:${word.verse}`;if(!firstByRef.has(ref))firstByRef.set(ref,String(word.id))}
  for(const [ref,reading] of byVerse){
    const [chapterText,verseText]=ref.split(':'),chapter=Number(chapterText),verse=Number(verseText)
    let anchor=firstByRef.get(ref),anchorRef=ref
    if(!anchor){
      const precedingVerse=Math.max(-1,...joshWords.filter(word=>Number(word.chapter)===chapter&&Number(word.verse)<verse).map(word=>Number(word.verse)))
      if(precedingVerse>=0){
        const precedingWords=joshWords.filter(word=>Number(word.chapter)===chapter&&Number(word.verse)===precedingVerse)
        const preceding=precedingWords.at(-1)
        if(preceding){anchor=String(preceding.id);anchorRef=`${preceding.chapter}:${preceding.verse}`}
      }
    }
    if(!anchor)continue
    const note:CatssNote={raw:`JoshB ${chapter}:${verse}`,symbol:'B',description:`JoshB edition note at ${chapter}:${verse}${anchorRef!==ref?` (after ${anchorRef})`:''}: CATSS marks this Greek material as an addition relative to its Hebrew alignment: ${reading}`,side:'greek',undocumented:false,uncertain:false}
    result.set(anchor,[...(result.get(anchor)??[]),note])
  }
  return result
}

const profileBookFilter = (filters: LxxProfileFilters | undefined, alias: string, params: unknown[]) => {
  if (!filters?.book) return ''
  params.push(filters.book)
  return ` AND ${alias}.book=?`
}

const profileEditionFilter = (filters: LxxProfileFilters | undefined, params: unknown[]) => {
  if (!filters?.edition) return ''
  params.push(filters.edition)
  return ' AND ed.code=?'
}

// A Hebrew unit can map both the prefixed waw and the word it introduces.
// Keep the lexical member for other Greek renderings, including compound prepositions.
const wawCandidate = `CASE WHEN lw.lemma='καί' AND lw.part_of_speech='conjunction'
  THEN (SELECT prefix.bhs_word_id FROM bhs_token_mappings prefix
    WHERE prefix.catss_hebrew_unit_id=bm.catss_hebrew_unit_id AND prefix.bhs_member_order=1
      AND prefix.mapping_status IN ('exact','grouped_exact','context_confirmed') LIMIT 1)
  END AS prefix_id`

const wawContentParts = new Set(['subs','verb','nmpr','adjv','prps','prde','nega'])
function hasConjunctionPrefix(row: Record<string, unknown>, word: Record<string, unknown>, byId: Map<string, Record<string, unknown>>) {
  if (row.prefix_id == null || !wawContentParts.has(text(word.part_of_speech))) return false
  const prefix = byId.get(text(row.prefix_id))
  return prefix?.part_of_speech === 'conj' && prefix.lexeme === 'ו'
}

function compatibleParts(greek: unknown, hebrew: unknown) {
  const parts = text(greek).toLowerCase().split(/[, ]+/)
  if (parts.includes('article') || hebrew === 'art') return parts.includes('article') && hebrew === 'art'
  if (hebrew === 'prep') return parts.includes('prep') || parts.includes('preposition')
  if (hebrew === 'conj') return parts.includes('conj') || parts.includes('conjunction')
  return true
}

async function queryForwardProfile(lxxDatabasePath: string, bhsDatabasePath: string, lemma: string, filters?: LxxProfileFilters) {
  await requireLxxCatssDatabase(lxxDatabasePath)
  const value = filters?.surface ? lemma.normalize('NFD').replace(/\p{M}/gu, '') : hebrewLemmaSearchKey(lemma)
  const ids = await pagedBhsWordIds(bhsDatabasePath,filters?.surface ? 'surface_search' : 'lexeme',value,filters?.book)
  const confidentIds = new Set<string>(), ambiguousIds = new Set<string>(), omissionIds = new Set<string>()
  const occurrences: LxxCorrespondenceOccurrence[] = []
  const entries = new Map<string, { greekLemma: string; ids: Set<string>; greekCount: Set<string>; refs: Set<string>; meaning?: string }>()
  for (let offset = 0; offset < ids.length; offset += 1200) {
    if (offset) await new Promise<void>(resolve => setImmediate(resolve))
    const batch = ids.slice(offset, offset + 1200), params: unknown[] = [...batch], edition = profileEditionFilter(filters, params)
    const status = await runReadonlyQuery(lxxDatabasePath,{corpusId:'lxx',maxRows:5000,timeoutMs:45_000,params,sql:`SELECT bm.bhs_word_id,bm.mapping_status,MAX(COALESCE(ag.is_omission,0)) is_omission
      FROM bhs_token_mappings bm
      LEFT JOIN catss_hebrew_units hu ON hu.id=bm.catss_hebrew_unit_id
      LEFT JOIN alignment_members hm ON hm.hebrew_unit_id=hu.id AND hm.side_role='MT_A'
      LEFT JOIN alignment_groups ag ON ag.id=hm.alignment_group_id
      LEFT JOIN catss_verse_blocks vb ON vb.id=ag.verse_block_id
      LEFT JOIN catss_editions ed ON ed.id=vb.edition_id
      WHERE bm.bhs_word_id IN (${placeholders(batch)})${edition ? ' AND ed.code=?' : ''}
      GROUP BY bm.bhs_word_id,bm.mapping_status`},{inProcess:true})
    for(const row of status.rows){const id=text(row.bhs_word_id),mapping=text(row.mapping_status);if(confident.includes(mapping as typeof confident[number]))confidentIds.add(id);else if(mapping==='ambiguous')ambiguousIds.add(id);if(Boolean(row.is_omission))omissionIds.add(id)}
    const result = await runReadonlyQuery(lxxDatabasePath, { corpusId: 'lxx', maxRows: 5000, timeoutMs: 45_000, params, sql: `SELECT ${wawCandidate},bm.bhs_word_id,lw.surface,lw.verse_id,lw.word_position,lw.part_of_speech,ed.code edition,ag.id group_id,ag.relation_type,bm.mapping_status,lw.id word_id,lw.lemma greek_lemma,COALESCE(lw.gloss,lw.bol_gloss) meaning,lw.book,lw.chapter,lw.verse
      FROM bhs_token_mappings bm
      JOIN catss_hebrew_units hu ON hu.id=bm.catss_hebrew_unit_id
      JOIN alignment_members hm ON hm.hebrew_unit_id=hu.id AND hm.side_role='MT_A'
      JOIN alignment_groups ag ON ag.id=hm.alignment_group_id
      JOIN alignment_members gm ON gm.alignment_group_id=ag.id AND gm.side_role='LXX'
      JOIN catss_greek_units gu ON gu.id=gm.greek_unit_id
      JOIN canonical_lxx_token_mappings cm ON cm.catss_greek_unit_id=gu.id AND cm.mapping_status IN ('exact','sequence_confirmed')
      JOIN words lw ON lw.id=cm.canonical_word_id
      JOIN catss_verse_blocks vb ON vb.id=ag.verse_block_id
      JOIN catss_editions ed ON ed.id=vb.edition_id
      WHERE bm.bhs_word_id IN (${placeholders(batch)}) AND bm.mapping_status IN ('exact','grouped_exact','context_confirmed')${edition ? ' AND ed.code=?' : ''}
      ${directLexicalMember}
      ORDER BY bm.bhs_word_id,ag.id,gm.member_order` },{inProcess:true})
    if (result.truncated || status.truncated) throw new Error('Too many LXX correspondences in one batch')
    const sourceIds = new Set(batch)
    for (const row of result.rows) if (row.prefix_id != null) sourceIds.add(number(row.prefix_id))
    const source = await runReadonlyQuery(bhsDatabasePath, {
      corpusId:'bhs', maxRows:sourceIds.size, params:[...sourceIds],
      sql:`SELECT id,surface,lexeme,part_of_speech,book,chapter,verse,word_number FROM words WHERE id IN (${placeholders([...sourceIds])})`
    },{inProcess:true})
    const byId = new Map(source.rows.map(row => [text(row.id), row]))
    for (const row of result.rows) {
      const bhsKey=text(row.bhs_word_id)
      const h = byId.get(bhsKey)
      const key = text(row.greek_lemma)
      if (!h || !key || !compatibleParts(row.part_of_speech,h.part_of_speech) || hasConjunctionPrefix(row,h,byId)) continue
      const entry = entries.get(key) ?? { greekLemma:key, ids:new Set<string>(), greekCount:new Set<string>(), refs:new Set<string>(), meaning:text(row.meaning) }
      entry.greekCount.add(text(row.word_id))
      if (entry.ids.has(bhsKey)) continue
      occurrences.push({
        reference:`${row.book} ${row.chapter}:${row.verse}`, mtReference:`${h.book} ${h.chapter}:${h.verse}`,
        greekForm:text(row.surface), greekLemma:key, hebrewForm:text(h.surface), hebrewLemma:text(h.lexeme),
        meaning:text(row.meaning), edition:text(row.edition), relationType:text(row.relation_type),
        mappingStatus:text(row.mapping_status), alignmentGroupId:number(row.group_id),
        greekLocation:{corpusId:'lxx',book:text(row.book),chapter:text(row.chapter),verse:text(row.verse),contextUnitId:number(row.verse_id),tokenId:number(row.word_id),tokenPosition:number(row.word_position),selectToken:true},
        hebrewLocation:{corpusId:'bhs',book:text(h.book),chapter:text(h.chapter),verse:text(h.verse),contextUnitId:`${h.book}:${h.chapter}:${h.verse}`,tokenId:number(h.id),tokenPosition:number(h.word_number),selectToken:true}
      })
      entry.ids.add(bhsKey); entry.refs.add(`${text(row.book)} ${text(row.chapter)}:${text(row.verse)}`); entries.set(key, entry)
    }
  }
  const ambiguousCount=[...ambiguousIds].filter(id=>!confidentIds.has(id)).length, denominator=confidentIds.size, unmatchedCount=Math.max(0,ids.length-denominator-ambiguousCount)
  const profileEntries: LxxProfileEntry[] = [...entries.values()].map(entry => ({ greekLemma: entry.greekLemma, meaning: entry.meaning, alignedBhsOccurrenceCount: entry.ids.size, greekOccurrenceCount: entry.greekCount.size, percentage: denominator ? Number((entry.ids.size * 100 / denominator).toFixed(2)) : 0, references: [...entry.refs].slice(0, 8) })).sort((a, b) => b.alignedBhsOccurrenceCount - a.alignedBhsOccurrenceCount || a.greekLemma.localeCompare(b.greekLemma))
  const profile: LxxHebrewProfile = { direction: 'hebrew-to-greek', hebrewLemma: lemma, totalBhsOccurrences: ids.length, confidentlyMappedOccurrences: denominator, omissionCount: omissionIds.size, ambiguousCount, unmatchedCount, entries: profileEntries, book: filters?.book, edition: filters?.edition }
  return {profile,occurrences}
}

const forwardCache = new Map<string, ReturnType<typeof queryForwardProfile>>()
async function loadForwardProfile(lxx:string,bhs:string,lemma:string,filters?:LxxProfileFilters) {
  const files = await Promise.all([stat(lxx),stat(bhs)])
  const key = JSON.stringify([lxx,bhs,files.map(f=>[f.ino,f.size,f.mtimeMs]),lemma,filters?.book,filters?.edition,!!filters?.surface])
  const cached = forwardCache.get(key)
  if (cached) return cached
  const request = queryForwardProfile(lxx,bhs,lemma,filters)
  forwardCache.set(key,request)
  if (forwardCache.size > 4) forwardCache.delete(forwardCache.keys().next().value!)
  try {
    const result = await request
    if (result.occurrences.length > 10000 && forwardCache.get(key) === request) forwardCache.delete(key)
    return result
  } catch (error) {
    if (forwardCache.get(key) === request) forwardCache.delete(key)
    throw error
  }
}

export async function getLxxHebrewProfile(lxx:string,bhs:string,lemma:string,filters?:LxxProfileFilters) {
  return (await loadForwardProfile(lxx,bhs,lemma,filters)).profile
}

export async function getLxxHebrewOccurrences(lxx:string,bhs:string,lemma:string,filters?:LxxProfileFilters,page=1,pageSize=50) {
  const {occurrences} = await loadForwardProfile(lxx,bhs,lemma,filters)
  const rows = filters?.correspondenceLemma ? occurrences.filter(row=>row.greekLemma===filters.correspondenceLemma) : occurrences
  const start = Math.max(0,page-1)*pageSize
  return {rows:rows.slice(start,start+pageSize),total:rows.length}
}

type ReverseOccurrence = LxxCorrespondenceOccurrence & { greekWordId: string }
const reverseProfileSizes = new Map<string, number>()
const reverseProfileCache = new Map<string, Promise<{profile: LxxGreekProfile; occurrences: Map<string, ReverseOccurrence[]>}>>()

async function loadReverseProfile(lxxDatabasePath: string, lemma: string, filters?: LxxProfileFilters, bhsDatabasePath?: string) {
  const files = await Promise.all([lxxDatabasePath, bhsDatabasePath].map(path => path ? stat(path) : undefined))
  const key = JSON.stringify([lxxDatabasePath,bhsDatabasePath,files.map(file => file && [file.ino,file.size,file.mtimeMs]),lemma,filters?.book,filters?.edition])
  const cached = reverseProfileCache.get(key)
  if (cached) return cached
  const request = queryReverseProfile(lxxDatabasePath, lemma, filters, bhsDatabasePath)
  reverseProfileCache.set(key, request)
  function evictOldest() {
    const oldest = reverseProfileCache.keys().next().value!
    reverseProfileCache.delete(oldest)
    reverseProfileSizes.delete(oldest)
  }
  if (reverseProfileCache.size > 16) evictOldest()
  const discard = () => {
    if (reverseProfileCache.get(key) === request) reverseProfileCache.delete(key)
  }
  void request.then(({profile}) => {
    if (reverseProfileCache.get(key) !== request) return
    reverseProfileSizes.set(key,profile.entries.reduce((sum,entry)=>sum+entry.alignedOccurrenceCount,0))
    // Bound retained occurrences while keeping even a large single profile available for paging.
    while (reverseProfileCache.size > 1 && [...reverseProfileSizes.values()].reduce((a,b)=>a+b,0) > 60000) evictOldest()
  }, discard)
  return request
}

async function queryReverseProfile(lxxDatabasePath: string, lemma: string, filters?: LxxProfileFilters, bhsDatabasePath?: string) {
  await requireLxxCatssDatabase(lxxDatabasePath)
  const params: unknown[] = [lemma]
  const book = profileBookFilter(filters,'lw',params), edition = profileEditionFilter(filters,params)
  const editionJoin = edition ? 'JOIN catss_verse_blocks vb ON vb.id=ag.verse_block_id JOIN catss_editions ed ON ed.id=vb.edition_id' : ''
  // Start with the bounded canonical token IDs. An unconstrained join order
  // can walk the same common lemma's alignment tables again for each batch.
  const core = `FROM words lw
    CROSS JOIN canonical_lxx_token_mappings cm ON cm.canonical_word_id=lw.id AND cm.mapping_status IN ('exact','sequence_confirmed')
    CROSS JOIN alignment_members gm ON gm.greek_unit_id=cm.catss_greek_unit_id AND gm.side_role='LXX'
    CROSS JOIN alignment_groups ag ON ag.id=gm.alignment_group_id
    CROSS JOIN alignment_members hm ON hm.alignment_group_id=ag.id AND hm.side_role='MT_A'
    CROSS JOIN bhs_token_mappings bm ON bm.catss_hebrew_unit_id=hm.hebrew_unit_id AND bm.mapping_status IN ('exact','grouped_exact','context_confirmed')
    ${editionJoin} WHERE lw.lemma=?${book}${edition}`
  const occurrences = new Map<string, ReverseOccurrence[]>()
  const mappedGreek = new Set<string>()
  const totalParams: unknown[] = [lemma]
  const totalBook = profileBookFilter(filters,'lw',totalParams)
  const totalQuery = runReadonlyQuery(lxxDatabasePath,{corpusId:'lxx',maxRows:1,
    sql:filters?.edition ? `SELECT COUNT(DISTINCT lw.id) total ${core}` : `SELECT COUNT(*) total FROM words lw WHERE lw.lemma=?${totalBook}`,
    params:filters?.edition ? params : totalParams},{inProcess:!filters?.edition})
  const lookup = async () => {
    if (!bhsDatabasePath) return
    let after = 0
    for (;;) {
      // Page canonical tokens first so a high-frequency lemma does not repeat
      // the alignment join or sort previously visited tokens.
      const page = await runReadonlyQuery(lxxDatabasePath,{corpusId:'lxx',maxRows:1500,
        sql:`SELECT lw.id FROM words lw WHERE lw.lemma=?${totalBook} AND lw.id>? ORDER BY lw.id LIMIT 1500`,
        params:[...totalParams,after]}, {inProcess:true})
      if (!page.rows.length) break
      const ids = page.rows.map(row => row.id)
      const found = await runReadonlyQuery(lxxDatabasePath,{corpusId:'lxx',maxRows:5000,timeoutMs:45000,
        sql:`SELECT DISTINCT lw.id word_id,lw.book,lw.chapter,lw.verse,lw.verse_id,lw.word_position,lw.surface,lw.part_of_speech greek_pos,${wawCandidate},bm.bhs_word_id ${core}
          AND lw.id IN (${placeholders(ids)}) ${directLexicalMember} ORDER BY lw.id,bm.bhs_word_id`,
        params:[...params,...ids]}, {inProcess:ids.length<=256 && !filters?.edition})
      if (found.truncated) throw new Error('Too many MT correspondences in one batch')
      const bhsIds = [...new Set(found.rows.map(row => row.bhs_word_id))]
      const byId = new Map<string,Record<string,unknown>>()
      for (let offset = 0; offset < bhsIds.length; offset += 1500) {
        const batch = bhsIds.slice(offset,offset+1500)
        const result = await runReadonlyQuery(bhsDatabasePath,{corpusId:'bhs',maxRows:1500,
          sql:`SELECT id,book,chapter,verse,word_number,surface,lexeme,part_of_speech FROM words WHERE id IN (${placeholders(batch)})`,params:batch},{inProcess:true})
        for (const row of result.rows) byId.set(text(row.id),row)
      }
      for (const row of found.rows) {
        const bhs = byId.get(text(row.bhs_word_id))
        if (!bhs?.lexeme) continue
        if (!compatibleParts(row.greek_pos,bhs.part_of_speech) || hasConjunctionPrefix(row,bhs,byId)) continue
        const hebrewLemma = text(bhs.lexeme), greekWordId = text(row.word_id)
        const entries = occurrences.get(hebrewLemma) ?? []
        if (entries.at(-1)?.greekWordId === greekWordId) continue
        const reference = `${row.book} ${row.chapter}:${row.verse}`
        const mtReference = `${bhs.book} ${bhs.chapter}:${bhs.verse}`
        entries.push({reference,mtReference,hebrewLemma,greekLemma:lemma,greekWordId,
          greekForm:text(row.surface),hebrewForm:text(bhs.surface),
          greekLocation:{corpusId:'lxx',book:text(row.book),chapter:text(row.chapter),verse:text(row.verse),contextUnitId:number(row.verse_id),tokenId:number(row.word_id),tokenPosition:number(row.word_position),selectToken:true},
          hebrewLocation:{corpusId:'bhs',book:text(bhs.book),chapter:text(bhs.chapter),verse:text(bhs.verse),contextUnitId:`${bhs.book}:${bhs.chapter}:${bhs.verse}`,tokenId:number(bhs.id),tokenPosition:number(bhs.word_number),selectToken:true}})
        occurrences.set(hebrewLemma,entries)
        mappedGreek.add(greekWordId)
      }
      after = number(ids.at(-1))
      if (ids.length < 1500) break
    }
  }
  const [totalRows] = await Promise.all([totalQuery,lookup()])
  const entries = [...occurrences].map(([hebrewLemma, rows]) => ({hebrewLemma,alignedOccurrenceCount:rows.length,
    percentage:Number((rows.length * 100 / mappedGreek.size).toFixed(2)),references:[...new Set(rows.map(row => row.reference))].slice(0,8)}))
    .sort((a,b) => b.alignedOccurrenceCount-a.alignedOccurrenceCount || a.hebrewLemma.localeCompare(b.hebrewLemma))
  const profile: LxxGreekProfile = {direction:'greek-to-hebrew',greekLemma:lemma,totalGreekOccurrences:number(totalRows.rows[0]?.total),
    confidentlyMappedOccurrences:mappedGreek.size,entries,book:filters?.book,edition:filters?.edition}
  return {profile,occurrences}
}

export async function getLxxGreekProfile(path: string, lemma: string, filters?: LxxProfileFilters, bhsPath?: string) {
  return (await loadReverseProfile(path,lemma,filters,bhsPath)).profile
}

export async function getLxxGreekOccurrences(path: string, lemma: string, filters?: LxxProfileFilters, page = 1, pageSize = 50, bhsPath?: string) {
  const {occurrences} = await loadReverseProfile(path,lemma,filters,bhsPath)
  const rows = filters?.correspondenceLemma ? occurrences.get(filters.correspondenceLemma) ?? []
    : [...occurrences.values()].flat().sort((a,b) => Number(a.greekWordId)-Number(b.greekWordId))
  const start = Math.max(0,page-1)*pageSize
  return {rows:rows.slice(start,start+pageSize),total:rows.length}
}
