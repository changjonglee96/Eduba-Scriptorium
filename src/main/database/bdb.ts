import Database from 'better-sqlite3';
import { openPooledReadonly } from './readonlyPool';
import type { BdbEntrySummary, BdbScriptureReference, CorpusSearchResult, DocumentLocation, DocumentReaderData, LibraryBrowseRequest, LibraryBrowseResult, QueryResult, SearchCondition } from '../../shared/types';
import { resolveBiblicalBookCode } from '../../shared/biblicalBooks';
import {bdbLemmaKeys,bdbLemmaKey,bdbPosFamily,bdbEntryPos,bdbRedirectTarget,bdbRedirectPlausible,bdbRedirectReplacement,bdbRootHeadingReplacement,isBdbRootHeading,type BdbEntryBrief} from './bdbLookupPolicy';
const open = openPooledReadonly;
const location = (articleId: number, lexicalId?: number): DocumentLocation => ({ corpusId: 'bdb', documentId: articleId, contextUnitId: lexicalId ? `lexical:${lexicalId}` : articleId, tokenId: lexicalId ?? articleId, tokenPosition: 1 });
export const BDB_HEBREW_ALPHABET = [...'אבגדהוזחטיכלמנסעפצקרשת'] as const;
const finalToBase: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }, baseToFinal: Record<string, string> = { כ: 'ך', מ: 'ם', נ: 'ן', פ: 'ף', צ: 'ץ' };
export const bdbAlphabetInitial = (value: string) => { const letter = [...value.normalize('NFD').replace(/\p{M}/gu, '')].find(character => /[א-ת]/u.test(character)); return letter ? finalToBase[letter] ?? letter : undefined; };
export const bdbConsonantalSearchKey = (value: string) => [...value.normalize('NFD')].filter(character => /[א-ת]/u.test(character)).join('');
const bhsPosFamily = (value: unknown) => ({ verb: 'verb', subs: 'noun', nmpr: 'proper noun', adjv: 'adjective', prep:'preposition', conj:'conjunction', advb:'adverb', prps:'personal pronoun', prde:'demonstrative pronoun' }[String(value ?? '').toLowerCase()] ?? String(value ?? '').toLowerCase());
/** Shared exact lexical-key contract for Library headword lookup and BHS lemma fallback. */
export const isBdbLemmaCandidateCompatible = (bhsLexeme: string, bhsPos: unknown, bhsLanguage: string, row: Record<string, unknown>) => {
    if (!bdbLemmaKeys(bhsLexeme,bhsPos,bhsLanguage).includes(bdbLemmaKey(String(row.lexical_search_key ?? '')))) return false;
    const candidateLanguage = String(row.language ?? '').toLowerCase();
    if (candidateLanguage && candidateLanguage !== bhsLanguage.toLowerCase()) return false;
    const wantedPos = bhsPosFamily(bhsPos), candidatePos = bdbPosFamily(bdbEntryPos(row));
    return !wantedPos || !candidatePos || wantedPos === candidatePos;
};
const keyUpperBound = (value: string) => value.slice(0, -1) + String.fromCodePoint(value.codePointAt(value.length - 1)! + 1);
const initialSql = `CASE substr(l.consonantal_search_key,1,1) WHEN 'ך' THEN 'כ' WHEN 'ם' THEN 'מ' WHEN 'ן' THEN 'נ' WHEN 'ף' THEN 'פ' WHEN 'ץ' THEN 'צ' ELSE substr(l.consonantal_search_key,1,1) END`;
const lexicalLocation = (row: Record<string, unknown>) => location(Number(row.entry_id), Number(row.lexical_entry_id));
/** Full BDB article opened at one lexical entry (Word Detail): the article keeps article-level previous/next, the entry is marked and scrolled to. */
export const focusLocation = (articleId: number, lexicalId: number): DocumentLocation => ({ corpusId: 'bdb', documentId: articleId, contextUnitId: `focus:${lexicalId}`, tokenId: lexicalId, tokenPosition: 1 });
const lexicalSelect = 'SELECT l.lexical_entry_id,l.canonical_entry_id entry_id,l.display_headword,l.language,l.part_of_speech,l.short_definition FROM bdb_lexical_entries l JOIN bdb_entries e ON e.entry_id=l.canonical_entry_id';
function entryRows(db: Database.Database, where: string, params: unknown[], pageSize: number, offset: number) { return db.prepare(`${lexicalSelect} ${where} ORDER BY l.consonantal_search_key,CASE l.homonym_label WHEN 'I' THEN 1 WHEN 'II' THEN 2 WHEN 'III' THEN 3 WHEN 'IV' THEN 4 WHEN 'V' THEN 5 ELSE 0 END,e.source_order,l.source_order LIMIT ? OFFSET ?`).all(...params, pageSize, offset) as Array<Record<string, unknown>>; }
type ScriptureReferenceRow = {
    reference_id: number;
    raw_citation: string;
    normalized_book: string | null;
    chapter: number | null;
    verse: number | null;
    subverse: string | null;
    parse_status: string;
    source_reference_value: string | null;
};
export function annotateBdbScriptureAnchors(html: string, references: BdbScriptureReference[]) { const bySource = new Map<string, BdbScriptureReference[]>(); for (const reference of references) {
    if (!reference.sourceReferenceValue)
        continue;
    const items = bySource.get(reference.sourceReferenceValue) ?? [];
    items.push(reference);
    bySource.set(reference.sourceReferenceValue, items);
} return html.replace(/<a\b[^>]*\bhref=(['"])https:\/\/ref\.ly\/([^'"<>]+)\1[^>]*>/gi, tag => { const match = tag.match(/\bhref=(['"])https:\/\/ref\.ly\/([^'"<>]+)\1/i); if (!match)
    return tag; let sourceValue = match[2]; try {
    sourceValue = decodeURIComponent(sourceValue);
}
catch { /* preserve malformed source */ } const reference = bySource.get(sourceValue)?.shift(); return tag.replace(/>$/, ` data-bdb-scripture-link="true"${reference === undefined ? '' : ` data-bdb-scripture-reference-id="${reference.referenceId}" data-bdb-scripture-status="${reference.parseStatus}"${reference.location ? ' data-bdb-scripture-navigable="true"' : ' aria-disabled="true"'}`}>`); }); }
export function searchBdb(path: string, condition: SearchCondition, page: number, pageSize: number): CorpusSearchResult { const db = open(path), started = Date.now(), offset = (page - 1) * pageSize;
    const value = condition.value.normalize('NFC').trim(), ftsTerm = `"${value.replaceAll('"', '""')}"`, field = condition.field, fts = 'l.lexical_entry_id IN (SELECT rowid FROM bdb_lexical_search_fts WHERE bdb_lexical_search_fts MATCH ?)', predicate = field === 'meaning' || field === 'fullText' ? fts : field === 'general' ? `l.normalized_headword=? OR l.consonantal_search_key=? OR l.display_headword=? OR ${fts}` : 'l.normalized_headword=? OR l.consonantal_search_key=? OR l.display_headword=?', params = field === 'meaning' || field === 'fullText' ? [ftsTerm] : field === 'general' ? [value, value, value, ftsTerm] : [value, value, value], total = Number((db.prepare(`SELECT COUNT(*) total FROM bdb_lexical_entries l WHERE ${predicate}`).get(...params) as {
        total: number;
    }).total), rows = (db.prepare(`SELECT l.lexical_entry_id,l.canonical_entry_id entry_id,e.canonical_source_entry_id,l.display_headword headword,l.language,l.part_of_speech,l.short_definition FROM bdb_lexical_entries l JOIN bdb_entries e ON e.entry_id=l.canonical_entry_id WHERE ${predicate} ORDER BY e.source_order,l.source_order LIMIT ? OFFSET ?`).all(...params, pageSize, offset) as Record<string, unknown>[]).map(row => { const target = lexicalLocation(row); return { ...row, location: target, context: { type: 'passage', primaryText: String(row.short_definition ?? ''), primaryLabel: 'BDB short definition', reference: String(row.headword), contextUnitId: target.contextUnitId, source: 'BibleAquifer / OpenScriptures', targetTokenId: Number(row.lexical_entry_id), targetTokenPosition: 1, tokens: [], location: target } }; }), result: QueryResult = { queryId: `bdb-${started}`, corpusId: 'bdb', columns: ['headword', 'language', 'part_of_speech', 'short_definition'], rows, rowCount: rows.length, truncated: false, durationMs: Date.now() - started, sql: 'BDB indexed reference search', params };
    return { corpusId: 'bdb', result, total, relation: 'bdb_lexical_entries', fieldMap: { surface: 'display_headword', normalizedSurface: 'normalized_headword', meaning: 'short_definition', fullText: 'focused_plain_text' }, resultUnit: 'lexical_entries', searchDescription: 'BDB headword and dictionary article search' };
}
export function browseBdb(path: string, request: LibraryBrowseRequest): LibraryBrowseResult { const db = open(path), started = Date.now(), page = request.page ?? 1, pageSize = Math.min(request.pageSize ?? 50, 100), offset = (page - 1) * pageSize, q = request.query?.normalize('NFC').trim(), level = request.level ?? 'root';
    if (q) {
        const consonantal = bdbConsonantalSearchKey(q);
        const where = 'WHERE l.normalized_headword=? OR l.consonantal_search_key=? OR l.display_headword=? OR l.lexical_entry_id IN (SELECT rowid FROM bdb_lexical_search_fts WHERE bdb_lexical_search_fts MATCH ?)';
        const hebrewOnly=/^[\p{Script=Hebrew}\p{M}\s]+$/u.test(q);
        const params = [q, consonantal, q, hebrewOnly?`hebrew_search_text:"${consonantal.replaceAll('"', '""')}"`:`"${q.replaceAll('"','""')}"`];
        const total = Number((db.prepare(`SELECT COUNT(*) total FROM bdb_lexical_entries l ${where}`).get(...params) as {
            total: number;
        }).total), rows = db.prepare(`${lexicalSelect} ${where} ORDER BY CASE WHEN l.display_headword=? OR l.normalized_headword=? OR l.consonantal_search_key=? THEN 0 ELSE 1 END,l.consonantal_search_key,e.source_order,l.source_order LIMIT ? OFFSET ?`).all(...params, q, q, consonantal, pageSize, offset) as Array<Record<string, unknown>>;
        return { entries: rows.map(row => ({ key: String(row.lexical_entry_id), label: String(row.display_headword), subtitle: [row.part_of_speech, row.short_definition, row.language].filter(Boolean).join(' · '), kind: 'document', location: lexicalLocation(row) })), total, page, pageSize, hierarchy: ['letter', 'entry'], queryMs: Date.now() - started };
    }
    if (level === 'root') {
        const counts = db.prepare(`SELECT ${initialSql} initial,COUNT(*) total FROM bdb_lexical_entries l GROUP BY 1`).all() as Array<{
            initial: string | null;
            total: number;
        }>, byInitial = new Map<string, number>();
        for (const row of counts) {
            const initial = bdbAlphabetInitial(row.initial ?? '') ?? 'Other';
            byInitial.set(initial, (byInitial.get(initial) ?? 0) + Number(row.total));
        }
        const entries = BDB_HEBREW_ALPHABET.filter(initial => byInitial.has(initial)).map(initial => ({ key: initial, label: initial, subtitle: `${byInitial.get(initial)} entries`, kind: 'group' as const, child: { corpusId: 'bdb' as const, level: 'entries', parent: { initial }, page: 1, pageSize: request.pageSize ?? 50 } })), otherCount = byInitial.get('Other') ?? 0;
        if (otherCount)
            entries.push({ key: 'Other', label: 'Other', subtitle: `${otherCount} entries`, kind: 'group', child: { corpusId: 'bdb', level: 'entries', parent: { initial: 'Other' }, page: 1, pageSize: request.pageSize ?? 50 } });
        return { entries, total: entries.length, page: 1, pageSize: entries.length, hierarchy: ['letter', 'entry'], queryMs: Date.now() - started };
    }
    const initial = String(request.parent?.initial ?? ''), variants = initial === 'Other' ? [] : [initial, ...(baseToFinal[initial] ? [baseToFinal[initial]] : [])], where = initial === 'Other' ? `WHERE ${initialSql} NOT IN (${BDB_HEBREW_ALPHABET.map(() => '?').join(',')}) OR NULLIF(l.consonantal_search_key,'') IS NULL` : `WHERE ${variants.map(() => '(l.consonantal_search_key>=? AND l.consonantal_search_key<?)').join(' OR ')}`, params = initial === 'Other' ? [...BDB_HEBREW_ALPHABET] : variants.flatMap(value => [value, keyUpperBound(value)]);
    if ((initial !== 'Other' && !BDB_HEBREW_ALPHABET.includes(initial as typeof BDB_HEBREW_ALPHABET[number])) || level !== 'entries')
        return { entries: [], total: 0, page, pageSize, hierarchy: ['letter', 'entry'], queryMs: Date.now() - started };
    const total = Number((db.prepare(`SELECT COUNT(*) total FROM bdb_lexical_entries l ${where}`).get(...params) as {
        total: number;
    }).total), rows = entryRows(db, where, params, pageSize, offset);
    return { entries: rows.map(row => ({ key: String(row.lexical_entry_id), label: String(row.display_headword), subtitle: [row.part_of_speech, row.short_definition, row.language].filter(Boolean).join(' · '), kind: 'document', location: lexicalLocation(row) })), total, page, pageSize, hierarchy: ['letter', 'entry'], queryMs: Date.now() - started };
}
export function loadBdbEntry(path: string, entryId: number, bhsPath?: string, lexicalEntryId?: number, focusLexicalEntryId?: number): DocumentReaderData { const db = open(path);
    const row = db.prepare('SELECT * FROM bdb_entries WHERE entry_id=?').get(entryId) as Record<string, unknown> | undefined;
    if (!row)
        throw new Error('BDB entry not found');
    const lexical = lexicalEntryId ? db.prepare('SELECT * FROM bdb_lexical_entries WHERE lexical_entry_id=? AND canonical_entry_id=?').get(lexicalEntryId, entryId) as Record<string, unknown> | undefined : undefined, refs = db.prepare('SELECT reference_id,raw_citation,normalized_book,chapter,verse,subverse,parse_status,source_reference_value FROM bdb_scripture_references WHERE entry_id=? ORDER BY reference_id').all(entryId) as ScriptureReferenceRow[], scriptureReferences: BdbScriptureReference[] = refs.map(ref => ({ referenceId: ref.reference_id, rawCitation: ref.raw_citation, sourceReferenceValue: ref.source_reference_value ?? undefined, parseStatus: ref.parse_status }));
    if (bhsPath) {
        const bhs = open(bhsPath);
        const sourceHtml=String(lexical?.focused_safe_html??row.safe_html);
        const visibleSources=new Set([...sourceHtml.matchAll(/https:\/\/ref\.ly\/([^'"<>]+)/gi)].map(match=>{try{return decodeURIComponent(match[1])}catch{return match[1]}}));
        const targets=new Map<string,{book:string;chapter:number;verse:number}>();
        for(const ref of refs){
            if(ref.parse_status!=='validated'||!ref.normalized_book||ref.chapter===null||ref.verse===null||!ref.source_reference_value||!visibleSources.has(ref.source_reference_value))continue;
            const book=resolveBiblicalBookCode('bhs',ref.normalized_book);
            if(book)targets.set(`${book}:${ref.chapter}:${ref.verse}`,{book,chapter:ref.chapter,verse:ref.verse});
        }
        const rows=bhs.prepare(`SELECT json_extract(r.value,'$.key') target_key,w.id,w.word_number
            FROM json_each(?) r JOIN words w ON w.id=(SELECT id FROM words
            WHERE book=json_extract(r.value,'$.book') AND chapter=json_extract(r.value,'$.chapter') AND verse=json_extract(r.value,'$.verse')
            ORDER BY word_number LIMIT 1)`).all(JSON.stringify([...targets].map(([key,target])=>({key,...target})))) as Array<{target_key:string;id:number;word_number:number}>;
        const cache=new Map(rows.map(item=>[item.target_key,item]));
        for (const [index, ref] of refs.entries()) {
            if (ref.parse_status !== 'validated' || !ref.normalized_book || ref.chapter === null || ref.verse === null)
                continue;
            const book = resolveBiblicalBookCode('bhs', ref.normalized_book);
            if (!book)
                continue;
            const key = `${book}:${ref.chapter}:${ref.verse}`;
            const target = cache.get(key);
            if (target)
                scriptureReferences[index].location = { corpusId: 'bhs', book, chapter: ref.chapter, verse: ref.verse, contextUnitId: key, tokenId: target.id, tokenPosition: target.word_number };
        }
    }
    // Focused full article: wrap the lexical entry's own HTML (an exact, unique substring of every article) so the Reader can mark and scroll to it.
    const focus = !lexical && focusLexicalEntryId ? db.prepare('SELECT focused_safe_html FROM bdb_lexical_entries WHERE lexical_entry_id=? AND canonical_entry_id=?').get(focusLexicalEntryId, entryId) as { focused_safe_html?: string } | undefined : undefined;
    let articleHtml = String(lexical?.focused_safe_html ?? row.safe_html);
    const focusAt = focus?.focused_safe_html ? articleHtml.indexOf(focus.focused_safe_html) : -1;
    if (focus?.focused_safe_html && focusAt >= 0) articleHtml = articleHtml.slice(0, focusAt) + `<div class="bdb-focus-target" data-bdb-focus="${focusLexicalEntryId}">` + focus.focused_safe_html + '</div>' + articleHtml.slice(focusAt + focus.focused_safe_html.length);
    const safeHtml = annotateBdbScriptureAnchors(articleHtml, scriptureReferences), title = String(lexical?.display_headword ?? row.display_headword), subtitle = lexical?.short_definition ? String(lexical.short_definition) : undefined;
    let previous:DocumentLocation|undefined,next:DocumentLocation|undefined;
    if(lexical){
        const order=db.prepare('SELECT e.source_order entry_order,l.source_order lexical_order,l.lexical_entry_id FROM bdb_lexical_entries l JOIN bdb_entries e ON e.entry_id=l.canonical_entry_id WHERE l.lexical_entry_id=?').get(lexicalEntryId) as {entry_order:number;lexical_order:number;lexical_entry_id:number}|undefined;
        if(order){
            const adjacent=(direction:'previous'|'next')=>{
                const operator=direction==='previous'?'<':'>',sorting=direction==='previous'?'DESC':'ASC';
                const found=db.prepare(`SELECT l.lexical_entry_id,l.canonical_entry_id FROM bdb_lexical_entries l JOIN bdb_entries e ON e.entry_id=l.canonical_entry_id WHERE (e.source_order,l.source_order,l.lexical_entry_id) ${operator} (?,?,?) ORDER BY e.source_order ${sorting},l.source_order ${sorting},l.lexical_entry_id ${sorting} LIMIT 1`).get(order.entry_order,order.lexical_order,order.lexical_entry_id) as {lexical_entry_id:number;canonical_entry_id:number}|undefined;
                return found?location(found.canonical_entry_id,found.lexical_entry_id):undefined;
            };
            previous=adjacent('previous');next=adjacent('next');
        }
    }else{
        // Full article: previous/next move between full articles in BDB source order.
        const adjacent=(direction:'previous'|'next')=>{
            const found=db.prepare(`SELECT entry_id FROM bdb_entries WHERE source_order ${direction==='previous'?'<':'>'} (SELECT source_order FROM bdb_entries WHERE entry_id=?) ORDER BY source_order ${direction==='previous'?'DESC':'ASC'} LIMIT 1`).get(entryId) as {entry_id:number}|undefined;
            return found?location(found.entry_id):undefined;
        };
        previous=adjacent('previous');next=adjacent('next');
    }
    return { corpusId: 'bdb', title, subtitle, source: 'BibleAquifer BDBHebrewLexicon; OpenScriptures supplementary metadata', metadata: { language: lexical?.language ?? row.language, partOfSpeech: lexical?.part_of_speech ?? row.part_of_speech, shortDefinition: subtitle, canonicalId: row.canonical_source_entry_id, focusedLexicalEntryId: lexicalEntryId, articleFocusLexicalEntryId: focusAt >= 0 ? focusLexicalEntryId : undefined, parentArticleHeadword: row.display_headword }, units: [{ id: lexicalEntryId ?? entryId, label: lexical ? 'Focused BDB entry' : 'Full BDB article', primaryText: String(lexical?.focused_plain_text ?? row.plain_search_text), safeHtml, tokens: [] }], location: focus && focusAt >= 0 ? focusLocation(entryId, focusLexicalEntryId!) : location(entryId, lexicalEntryId), previous, next, scriptureReferences };
}
// Source-checked articles for BHS analyses whose imported candidates include
// homographs or fragments. The three Aramaic particles are explicitly
// mentioned in the corresponding BDB articles.
const auditedBhsBdbEntries = new Map<string, readonly [number, string]>([
    ['hebrew:prep:אל', [471, 'אֶל']],
    ['aramaic:verb:שׁבח', [9631, 'שָׁבַח']],
    ['hebrew:prps:הנה', [2445, 'הֵ֫נָּה']],
    ['hebrew:subs:אשׁד', [887, 'אֶ֫שֶׁד']],
    ['hebrew:subs:נגב', [5868, 'נֶ֫גֶב']],
    ['hebrew:prde:זה', [2542, 'זֶה']],
    ['hebrew:adjv:זר', [2583, 'זוּר']],
    ['hebrew:verb:יבשׁ', [3763, 'יָבֵשׁ']],
    ['hebrew:adjv:אנושׁ', [672, 'אָנַשׁ']],
    ['hebrew:subs:חוה', [2874, 'חַוָּה']],
    ['aramaic:nega:לא', [4730, 'לאֹ']],
    ['aramaic:inrg:ה', [2243, 'הֲ']],
    ['hebrew:conj:ו', [2499, 'וְ']],
    ['hebrew:art:ה', [2242, 'הַ']],
    ['hebrew:inrg:ה', [2243, 'הֲ']],
    ['hebrew:prep:ב', [973, 'בְּ']],
    ['hebrew:prep:ל', [4728, 'לְ']],
    ['hebrew:prep:כ', [4304, 'כְּ']],
    ['hebrew:conj:שׁ', [9573, 'שֶׁ']],
    ['hebrew:prep:מן', [5393, 'מִ־ן']],
    ['hebrew:advb:כן', [4524, 'כֵּן']],
    ['hebrew:prps:הם', [2426, 'הֵ֫מָּה']],
    ['hebrew:subs:שׁמים', [10060, 'שָׁמַי']],
    ['aramaic:conj:ו', [2499, 'וְ']],
    ['aramaic:prep:ב', [973, 'בְּ']],
    ['aramaic:prep:ל', [4728, 'לְ']],
]);

const auditedBhsOccurrenceEntries = new Map<string, readonly [number, string]>([
    ['ברית:subs:covenant:NA', [1446, 'בְּרִית']],
    ['עון:subs:sin:NA', [6863, 'עָוֺן']],
    ['קשׁת:subs:bow:NA', [8798, 'קֶ֫שֶׁת']],
    ['קשׁת:subs:bowman:NA', [8799, 'קַשָּׁת']],
    ['שׁופר:subs:horn:NA', [10289, 'שֹׁפָר']],
    ['אשׁר:subs:happiness:NA', [928, 'אֶ֫שֶׁר']],
    ['עז:subs:protection:NA', [6946, 'עֹז']],
    ['עז:adjv:strong:NA', [6945, 'עַז']],
    ['צרה:subs:distress:NA', [8365, 'צָרָה']],
    ['צרה:subs:rival wife:NA', [8371, 'צָרָה']],
    ['חוה:verb:bow down:hsht', [9829, 'שָׁחָה']],
    ['שׁלה:nmpr:Shiloh:NA', [9967, 'שִׁלוֺ']],
    ['שׁלה:nmpr:Shelah:NA', [9961, 'שֵׁלָה']],
    ['צר:subs:pebble:NA', [8375, 'צֹר']],
    ['צר:subs:adversary:NA', [8370, 'צַר']],
    ['רע:subs:fellow:NA', [9177, 'רֵעַ']],
    ['רע:subs:will:NA', [9189, 'רֵעַ']],
    ['רע:subs:wickedness:NA', [9212, 'רַע']],
]);

export function getBdbEntriesForBhsWords(path: string, wordIds: Array<string | number>, bhsPath?: string): Map<string, {
    state: 'exact' | 'ambiguous' | 'unmatched';
    entries: BdbEntrySummary[];
}> { const result = new Map<string, {
    state: 'exact' | 'ambiguous' | 'unmatched';
    entries: BdbEntrySummary[];
}>(); if (!wordIds.length)
    return result; const db = open(path);
    // A chapter repeats the same lexical entries on many words: one shared summary per entry and mapping
    // keeps the Reader payload (and its IPC copy, which preserves shared references) small. Read-only downstream.
    const summaries = new Map<string, BdbEntrySummary>();
    const summary = (row: Record<string, unknown>, mappingStatus: string, isPreferred: boolean): BdbEntrySummary => {
        const key = `${row.lexical_entry_id}\u0000${mappingStatus}\u0000${isPreferred}\u0000${row.part_of_speech ?? ''}`;
        let found = summaries.get(key);
        if (!found) {
            found = { entryId: Number(row.lexical_entry_id), parentEntryId: Number(row.entry_id), headword: String(row.display_headword), shortDefinition: row.short_definition ? String(row.short_definition) : undefined, partOfSpeech: row.part_of_speech ? String(row.part_of_speech) : undefined, language: row.language ? String(row.language) : undefined, mappingStatus, isPreferred, location: focusLocation(Number(row.entry_id), Number(row.lexical_entry_id)) };
            summaries.set(key, found);
        }
        return found;
    };
    const wordInfo=new Map<string,{lexeme:string;pos:unknown;language:string}>();
    for(const row of db.prepare('SELECT w.bhs_word_id,w.bhs_lexeme,w.bhs_pos,w.bhs_language FROM json_each(?) ids JOIN bhs_word_lexemes w ON w.bhs_word_id=ids.value').all(JSON.stringify(wordIds)) as Array<Record<string,unknown>>)wordInfo.set(String(row.bhs_word_id),{lexeme:String(row.bhs_lexeme),pos:row.bhs_pos,language:String(row.bhs_language)});
    // Never expose, or regenerate by lemma fallback, BDB links for Biblical Aramaic.
    // The stored word language is authoritative; leave Hebrew handling untouched.
    wordIds=wordIds.filter(id=>wordInfo.get(String(id))?.language!=='aramaic');
    if(!wordIds.length)return result;
    for(const [id,info] of wordInfo)if(info.language==='aramaic')wordInfo.delete(id);
    // These homographs need the occurrence analysis from the BHS database.
    const homographIds = [...wordInfo].filter(([, info]) => info.language === 'hebrew' &&
        (['חוה:verb','שׁלה:nmpr','צר:subs','רע:subs','נשׁא:verb','ברית:subs','עון:subs','קשׁת:subs','שׁופר:subs','אשׁר:subs','עז:subs','עז:adjv','צרה:subs'].includes(`${info.lexeme}:${info.pos}`)))
        .map(([id]) => id);
    const occurrences = new Map<string, {gloss: string; verbal_stem: string}>();
    if (bhsPath && homographIds.length) {
        const rows = open(bhsPath).prepare('SELECT w.id,w.gloss,w.verbal_stem FROM json_each(?) ids JOIN words w ON w.id=CAST(ids.value AS INTEGER)').all(JSON.stringify(homographIds)) as Array<{id: number; gloss: string; verbal_stem: string}>;
        for (const row of rows) occurrences.set(String(row.id), row);
    }
    const auditedRows = new Map<number, Record<string, unknown> | undefined>();
    const auditedEntry = db.prepare('SELECT lexical_entry_id,canonical_entry_id entry_id,display_headword,language,part_of_speech,short_definition FROM bdb_lexical_entries WHERE lexical_entry_id=? AND display_headword=?');
    for (const [id, info] of wordInfo) {
        let target = auditedBhsBdbEntries.get(`${info.language}:${info.pos}:${info.lexeme}`);
        const occurrence = occurrences.get(id);
        if (occurrence) {
            target = auditedBhsOccurrenceEntries.get(`${info.lexeme}:${info.pos}:${occurrence.gloss}:${occurrence.verbal_stem}`) ?? target;
            if (info.lexeme === 'נשׁא' && occurrence.gloss === 'beguile' && ['nif','hif'].includes(occurrence.verbal_stem)) target = [6354, 'נָשָׁא'];
        }
        if (!target) continue;
        const [entryId, headword] = target;
        if (!auditedRows.has(entryId))
            auditedRows.set(entryId, auditedEntry.get(entryId, headword) as Record<string, unknown> | undefined);
        const row = auditedRows.get(entryId);
        if (row) result.set(id, { state: 'exact', entries: [summary(row, 'lemma_fallback', true)] });
    }
    const auditedIds = new Set(result.keys());
    const remaining=wordIds.filter(id=>!result.has(String(id)));
    if(!remaining.length)return result;
    const marks = remaining.map(() => '?').join(','), rows = db.prepare(`SELECT m.bhs_word_id,w.bhs_lexeme,w.bhs_pos,w.bhs_language,m.mapping_status,m.is_preferred,l.lexical_entry_id,l.canonical_entry_id entry_id,l.display_headword,l.language,l.part_of_speech,l.short_definition FROM bhs_bdb_mappings m JOIN bhs_word_lexemes w ON w.bhs_word_id=m.bhs_word_id LEFT JOIN bdb_lexical_entries l ON l.lexical_entry_id=m.lexical_entry_id WHERE m.bhs_word_id IN (${marks}) ORDER BY m.bhs_word_id,m.is_preferred DESC,m.confidence DESC,l.lexical_entry_id`).all(...remaining) as Array<Record<string, unknown>>;
    // The source separates Str5975 (verb, 7148) from Str5977 (noun, 7149).
    const standVerb=rows.some(r=>r.bhs_lexeme==='עמד'&&r.bhs_pos==='verb'&&r.bhs_language==='hebrew'&&Number(r.lexical_entry_id)===7149)?db.prepare("SELECT lexical_entry_id,canonical_entry_id entry_id,display_headword,language,short_definition FROM bdb_lexical_entries WHERE lexical_entry_id=7148 AND display_headword='עָמַד'").get() as Record<string,unknown>|undefined:undefined;
    for (let row of rows) {
        if(standVerb&&row.bhs_lexeme==='עמד'&&row.bhs_pos==='verb'&&row.bhs_language==='hebrew'&&Number(row.lexical_entry_id)===7149)row={...row,...standVerb,part_of_speech:'verb'};
        const key = String(row.bhs_word_id), item = result.get(key) ?? { state: 'unmatched' as const, entries: [] }, status = String(row.mapping_status);
        if (status === 'ambiguous')
            item.state = 'ambiguous';
        else if (row.lexical_entry_id && item.state !== 'ambiguous')
            item.state = 'exact';
        if (row.lexical_entry_id && !item.entries.some(entry => entry.entryId === Number(row.lexical_entry_id)))
            item.entries.push(summary(row, status, Boolean(row.is_preferred)));
        result.set(key, item);
    }
    // An occurrence-level `unmatched` override records failed WLC sequence
    // evidence; it must not hide an otherwise safe canonical-lemma match.
    // Candidate discovery uses the same indexed lexical_search_key as the BDB
    // Library. POS/language can reject candidates, but no fuzzy root is added.
    const unresolved = wordIds.filter(id => !(result.get(String(id))?.entries.length));
    if (unresolved.length) {
        const lexemes=db.prepare('SELECT w.* FROM json_each(?) ids JOIN bhs_word_lexemes w ON w.bhs_word_id=ids.value').all(JSON.stringify(unresolved)) as Array<Record<string,unknown>>;
        const keys=lexemes.flatMap(w=>bdbLemmaKeys(String(w.bhs_lexeme),w.bhs_pos,String(w.bhs_language)).map(search_key=>({...w,search_key,consonantal_key:bdbConsonantalSearchKey(search_key)})));
        const fallbackRows = db.prepare(`SELECT json_extract(w.value,'$.bhs_word_id') bhs_word_id,json_extract(w.value,'$.bhs_lexeme') bhs_lexeme,json_extract(w.value,'$.bhs_pos') bhs_pos,json_extract(w.value,'$.bhs_language') bhs_language,l.lexical_entry_id,l.canonical_entry_id entry_id,l.display_headword,l.lexical_search_key,l.language,l.part_of_speech,l.short_definition,substr(l.focused_safe_html,1,1500) focused_safe_html
          FROM json_each(?) w
          JOIN bdb_lexical_entries l INDEXED BY idx_lexical_key ON l.consonantal_search_key=json_extract(w.value,'$.consonantal_key') AND l.lexical_search_key=json_extract(w.value,'$.search_key')
          ORDER BY bhs_word_id,l.canonical_entry_id,l.source_order`).all(JSON.stringify(keys)) as Array<Record<string, unknown>>;
        const candidates = new Map<string, Array<Record<string, unknown>>>();
        for (const row of fallbackRows) {
            if (!isBdbLemmaCandidateCompatible(String(row.bhs_lexeme), row.bhs_pos, String(row.bhs_language), row)) continue;
            const key = String(row.bhs_word_id), items = candidates.get(key) ?? [];
            if(!items.some(item=>item.lexical_entry_id===row.lexical_entry_id))items.push({...row,part_of_speech:bdbEntryPos(row)}); candidates.set(key, items);
        }
        for (const id of unresolved) {
            const key = String(id), compatible = candidates.get(key) ?? [], typed = compatible.filter(row => Boolean(row.part_of_speech)), selected = typed.length ? typed : compatible;
            if (!selected.length) continue;
            const ambiguous = selected.length > 1;
            result.set(key, { state: ambiguous ? 'ambiguous' : 'exact', entries: selected.map(row => summary(row, ambiguous ? 'ambiguous' : 'lemma_fallback', !ambiguous)) });
        }
    }
    // A root heading ("מלך (√ of foll.; …)") or a "v. X" redirect is not the lemma the reader means: prefer the one pointed,
    // substantive entry of the same article (or of the redirect target) when it is unambiguous. Otherwise the link stays as is.
    const briefSql='SELECT lexical_entry_id lexicalEntryId,canonical_entry_id canonicalEntryId,display_headword displayHeadword,part_of_speech partOfSpeech,language,length(focused_plain_text) textLength FROM bdb_lexical_entries';
    const brief=db.prepare(`${briefSql} WHERE lexical_entry_id=?`),siblingsOf=db.prepare(`${briefSql} WHERE canonical_entry_id=?`),byKey=db.prepare(`${briefSql} WHERE consonantal_search_key=?`),headOf=db.prepare('SELECT substr(focused_plain_text,1,260) head FROM bdb_lexical_entries WHERE lexical_entry_id=?');
    const replacements=new Map<string,number|null>();
    const replacementFor=(entryId:number,lexeme:string,pos:unknown)=>{
        const cacheKey=`${entryId}\u0000${pos}\u0000${lexeme}`;
        if(replacements.has(cacheKey))return replacements.get(cacheKey)!;
        let found:number|undefined;
        const current=brief.get(entryId) as BdbEntryBrief|undefined;
        if(current){
            const wanted=bhsPosFamily(pos);
            if(isBdbRootHeading(current))found=bdbRootHeadingReplacement(current,siblingsOf.all(current.canonicalEntryId) as BdbEntryBrief[],wanted,bdbConsonantalSearchKey);
            else{
                const target=bdbRedirectTarget(String((headOf.get(entryId) as {head?:string}|undefined)?.head??''));
                if(target&&bdbRedirectPlausible(bdbConsonantalSearchKey(current.displayHeadword),bdbConsonantalSearchKey(target)))found=bdbRedirectReplacement(current,(byKey.all(bdbConsonantalSearchKey(target)) as BdbEntryBrief[]).filter(item=>bdbRedirectTarget(String((headOf.get(item.lexicalEntryId) as {head?:string}|undefined)?.head??''))===undefined),wanted);
            }
        }
        replacements.set(cacheKey,found??null);return found??null;
    };
    for(const [id,item] of result){
        const info=wordInfo.get(id);
        if(!info||auditedIds.has(id)||item.state!=='exact'||item.entries.length!==1||!item.entries[0].isPreferred)continue;
        const target=replacementFor(item.entries[0].entryId,info.lexeme,info.pos);
        if(!target)continue;
        const row=db.prepare('SELECT l.lexical_entry_id,l.canonical_entry_id entry_id,l.display_headword,l.language,l.part_of_speech,l.short_definition FROM bdb_lexical_entries l WHERE l.lexical_entry_id=?').get(target) as Record<string,unknown>|undefined;
        if(row)item.entries=[summary(row,item.entries[0].mappingStatus,true)];
    }
    return result;
}
