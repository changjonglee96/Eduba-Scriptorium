import type { DatabaseSchema } from '../../shared/types'

export type OraccQueryLevel = 'exact' | 'prefix' | 'restricted' | 'aggregate' | 'broad'

export interface OraccQueryAssessment {
  level: OraccQueryLevel
  timeoutMs: number
  signature: string
  strategySignature: string
  indexedAnchors: string[]
  risks: string[]
  isBroad: boolean
}

const INDEXED_LEXICAL_COLUMNS = ['cf', 'form', 'norm', 'norm0'] as const

function compactSql(sql: string) { return sql.replace(/\s+/g, ' ').trim() }

export function oraccIndexMap(schema: DatabaseSchema) {
  const indexes = schema.indexes.map(index => ({ table:index.table, name:index.name, columns:index.columns }))
  const has = (table:string,column:string) => indexes.some(index => index.table === table && index.columns[0] === column)
  return {
    preferredIndexedSearchFields: [
      ['word_analyses','cf'], ['words','form'], ['word_analyses','form'], ['word_analyses','norm'], ['word_analyses','norm0'],
      ['words','norm'], ['words','language'], ['texts','oracc_id'], ['texts','period'], ['texts','provenience'], ['texts','genre']
    ].filter(([table,column]) => has(table,column)).map(([table,column]) => `${table}.${column}`),
    unavailablePreferredIndexes: ['word_analyses.norm0','words.norm0','word_analyses.language','word_analyses.language_code','word_analyses.dialect'].filter(value => {
      const [table,column]=value.split('.');return !has(table,column)
    }),
    indexes
  }
}

export function assessOraccQuery(sql: string, params: unknown[] = [], schema?: DatabaseSchema): OraccQueryAssessment {
  const normalized = compactSql(sql)
  const lower = normalized.toLowerCase()
  const risks:string[]=[]
  if (/\b(?:lower|upper|trim|ltrim|rtrim|coalesce|replace)\s*\([^)]*\b(?:cf|form|norm|norm0)\b/i.test(normalized)) risks.push('function_on_lexical_column')
  if (/\blike\s+['"]%/i.test(normalized) || params.some(value => typeof value === 'string' && value.startsWith('%'))) risks.push('leading_wildcard')
  if (/\b(?:word_context|lemma_frequency)\b/i.test(normalized)) risks.push('large_view')
  if (/\bcross\s+join\b/i.test(normalized)) risks.push('cross_join')

  const indexed = schema ? oraccIndexMap(schema).preferredIndexedSearchFields : ['word_analyses.cf','words.form','word_analyses.norm','words.norm']
  const indexedAnchors = indexed.filter(value => {
    const [table,column]=value.split('.')
    const alias = table === 'word_analyses' ? '(?:word_analyses|wa|a)' : table === 'words' ? '(?:words|w)' : table === 'texts' ? '(?:texts|tx|t)' : table
    const qualified=new RegExp(`\\b${alias}\\.${column}\\s*(?:=|IN\\s*\\(|>=)`, 'i').test(normalized)
    const singleRelation=new RegExp(`\\bfrom\\s+${table}\\b`, 'i').test(normalized)&&!(/\bjoin\b/i.test(normalized))
    return qualified||(singleRelation&&new RegExp(`\\b${column}\\s*(?:=|IN\\s*\\(|>=)`, 'i').test(normalized))
  })
  const exactLexical = INDEXED_LEXICAL_COLUMNS.some(column => new RegExp(`\\b(?:wa\\.|a\\.|w\\.|word_analyses\\.|words\\.)?${column}\\s*(?:=|IN\\s*\\()`, 'i').test(normalized)) && indexedAnchors.length>0
  const prefix = /\blike\s+\?/i.test(normalized) && params.some(value => typeof value === 'string' && value.endsWith('%') && !value.startsWith('%'))
  const aggregate = /\b(?:count|sum|avg|min|max|group_concat)\s*\(|\bgroup\s+by\b/i.test(normalized)
  const joins = (lower.match(/\bjoin\b/g) ?? []).length
  const unboundedAggregate = aggregate && indexedAnchors.length === 0
  if (unboundedAggregate) risks.push('unbounded_aggregate')
  if (joins >= 2 && indexedAnchors.length === 0) risks.push('join_before_indexed_filter')
  const isBroad = risks.length > 0 || indexedAnchors.length === 0
  const level:OraccQueryLevel = exactLexical && !risks.length ? 'exact' : prefix && !risks.length ? 'prefix' : indexedAnchors.length && joins ? 'restricted' : aggregate && !isBroad ? 'aggregate' : 'broad'
  const timeoutMs = level === 'exact' ? 5_000 : level === 'prefix' ? 10_000 : level === 'restricted' || level === 'aggregate' ? 15_000 : 20_000
  const relationNames=[...normalized.matchAll(/\b(?:from|join)\s+([\w"]+)/ig)].map(match=>match[1].replaceAll('"','')).sort()
  const signature = `${normalized}|${JSON.stringify(params.map(value => typeof value === 'string' ? value.normalize('NFC') : value))}`
  const strategySignature = `${level}|${[...new Set(relationNames)].join(',')}|${risks.sort().join(',')}`
  return { level, timeoutMs, signature, strategySignature, indexedAnchors, risks, isBroad }
}

export function normalizeOraccParams(params: unknown[] = []) { return params.map(value => typeof value === 'string' ? value.normalize('NFC') : value) }
