const MUTATIONS = /\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|VACUUM|REINDEX|ANALYZE|ATTACH|DETACH|BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE)\b/i
const REPLACE_STATEMENT = /\bREPLACE\b(?!\s*\()/i
const SAFE_PRAGMAS = /^(?:(table_info|table_xinfo|index_list|index_info|index_xinfo|foreign_key_list)\s*\(|(database_list|compile_options|query_only)\s*$)/i

function stripCommentsAndStrings(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n\r]*/g, ' ')
    .replace(/'(?:''|[^'])*'/g, "''")
    .replace(/"(?:""|[^"])*"/g, '""')
}

export function assertReadonlySql(sql: string): void {
  const clean = stripCommentsAndStrings(sql).trim()
  if (!clean) throw new Error('SQL query rejected: query is empty')
  const withoutTrailing = clean.replace(/;\s*$/, '')
  if (withoutTrailing.includes(';')) throw new Error('SQL query rejected: only one statement is allowed')
  const first = withoutTrailing.match(/^([A-Za-z]+)/)?.[1]?.toUpperCase()
  if (!first || !['SELECT', 'WITH', 'EXPLAIN', 'PRAGMA'].includes(first)) {
    throw new Error('SQL query rejected: only read-only statements are allowed')
  }
  if (first === 'PRAGMA') {
    const body = withoutTrailing.replace(/^PRAGMA\s+/i, '').replace(/^\w+\./, '')
    if (body.includes('=') || !SAFE_PRAGMAS.test(body)) throw new Error('SQL query rejected: unsafe PRAGMA')
  } else if (MUTATIONS.test(withoutTrailing) || REPLACE_STATEMENT.test(withoutTrailing)) {
    throw new Error('SQL query rejected: mutation keyword detected')
  }
}
