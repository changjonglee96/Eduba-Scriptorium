import type { ChatSession, CorpusSearchResult, CorpusId, QueryResult, CorpusContext, SearchCondition } from './types'
import { corpusById } from './corpusRegistry'
import { presentResearchResult } from './resultPresentation'

export const presentExportResult=(corpusId:CorpusId,result:QueryResult):ReturnType<typeof presentResearchResult>=>{
  const view=presentResearchResult(corpusId,result),hasContext=result.rows.some(row=>row.context)
  if(!hasContext)return view
  const contextColumns=[{key:'contextPrimary',label:corpusId==='oracc'?'Line Transliteration':'Context',role:'context' as const}]
  if(result.rows.some(row=>(row.context as CorpusContext|undefined)?.secondaryText))contextColumns.push({key:'contextSecondary',label:corpusId==='oracc'?'Line Transcription':'Secondary Context',role:'context' as const})
  if(result.rows.some(row=>(row.context as CorpusContext|undefined)?.translation))contextColumns.push({key:'contextTranslation',label:'Translation',role:'context' as const})
  return {columns:[...view.columns.filter(column=>column.key!=='context'),...contextColumns],rows:view.rows.map(row=>{const context=row.raw.context as CorpusContext|undefined;return{...row,values:{...row.values,contextPrimary:context?.primaryText??'—',contextSecondary:context?.secondaryText??'—',contextTranslation:context?.translation??'—'} as Record<string,unknown>}})}
}

const htmlEscape=(value:unknown)=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const csvCell = (value: unknown) => `"${String(value ?? '').replaceAll('"', '""')}"`

export function resultsToCsv(results: CorpusSearchResult[]): string {
  const views=results.filter(item=>item.result).map(item=>({item,view:presentExportResult(item.corpusId,item.result!)}))
  const labels=[...new Set(views.flatMap(({view})=>view.columns.map(column=>column.label)))]
  const header=['Corpus','Export scope','Total matches',...labels]
  const rows=views.flatMap(({item,view})=>view.rows.map(row=>{
    const values=new Map(view.columns.map(column=>[column.label,row.values[column.key]]))
    return [item.corpusId,'Loaded page only',item.total,...labels.map(label=>values.get(label)??'')]
  }))
  return [header,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')
}
export function buildSearchExport(kind:'csv'|'markdown'|'pdf',results:CorpusSearchResult[],conditions:SearchCondition[],selected:CorpusId[],version:string,includeSql:boolean,researchLabel:(value:string)=>string=value=>value) {
    const reverseSearch=conditions.some(condition=>condition.field==='meaning')
    const method = `## Search Method\n\nSearch type: ${reverseSearch?'Meaning reverse lexical search':'Corpus token search'}\n\nCorpora: ${selected.map(id=>corpusById(id)?.label).join(', ')}\n\n${conditions.map(c=>`- ${researchLabel(c.field)} ${c.operator} ${c.value}`).join('\n')}\n\nResult unit: ${reverseSearch?'Grouped lexical entries':'Corpus tokens / analysis rows as reported'}\n\n${results.map(r=>`- ${corpusById(r.corpusId)?.label}: ${r.total} results`).join('\n')}`
    const appendix = includeSql ? `\n\n## SQL Appendix\n\n${results.flatMap(r=>r.result?[`### ${corpusById(r.corpusId)?.label}\n\n\`\`\`sql\n${r.result.sql}\n\`\`\`\n\nParameters: \`${JSON.stringify(r.result.params)}\``]:[]).join('\n\n')}` : ''
    const content = kind === 'csv' ? resultsToCsv(results) : `# Eduba Scriptorium Search Report\n\nGenerator: Eduba Scriptorium ${version}\n\n${method}\n\n${results.map(r => {const view=r.result?presentExportResult(r.corpusId,r.result):null;return `## ${r.corpusId}\n\nResults: ${r.total}\n\n${view ? `| ${view.columns.map(c=>c.label).join(' | ')} |\n| ${view.columns.map(()=>'---').join(' | ')} |\n${view.rows.map(row=>`| ${view.columns.map(c=>String(row.values[c.key]??'').replaceAll('|','\\|').replace(/\r?\n/g,'<br>')).join(' | ')} |`).join('\n')}` : r.error ?? 'No rows.'}`}).join('\n\n')}${appendix}`
    const htmlAppendix = includeSql ? `<h2>SQL Appendix</h2>${results.flatMap(r=>r.result?[`<h3>${htmlEscape(corpusById(r.corpusId)?.label)}</h3><pre>${htmlEscape(r.result.sql)}</pre><p>Parameters: ${htmlEscape(JSON.stringify(r.result.params))}</p>`]:[]).join('')}` : ''
    const html = `<h1>Eduba Scriptorium Search Report</h1><p>${new Date().toLocaleString()} · Version ${htmlEscape(version)}</p><h2>Search Method</h2><p>Corpora: ${htmlEscape(selected.map(id=>corpusById(id)?.label).join(', '))}</p><ul>${conditions.map(c=>`<li>${htmlEscape(researchLabel(c.field))} ${htmlEscape(c.operator)} ${htmlEscape(c.value)}</li>`).join('')}</ul>${results.map(r=>{const view=r.result?presentExportResult(r.corpusId,r.result):null;return `<h2>${htmlEscape(corpusById(r.corpusId)?.label)}</h2><p>Results: ${r.total}</p>${view ? `<table><thead><tr>${view.columns.map(c=>`<th>${htmlEscape(c.label)}</th>`).join('')}</tr></thead><tbody>${view.rows.map(row=>`<tr>${view.columns.map(c=>`<td>${htmlEscape(row.values[c.key])}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<p>${htmlEscape(r.error ?? 'No rows.')}</p>`}`}).join('')}${htmlAppendix}`

    return {content,html:kind==='pdf'?html:undefined}
}

export function resultsToMarkdown(results:CorpusSearchResult[],conditions:SearchCondition[]):string {
  return buildSearchExport('markdown',results,conditions,results.map(item=>item.corpusId),'',false).content
}

export function sessionToMarkdown(session: ChatSession, includeEvidence = true): string {
  const out = ['# Eduba Scriptorium Research Session', '', `Date: ${new Date().toISOString()}`, `Selected Corpora: ${session.selectedCorpora.join(', ')}`, 'Mode: Codex', '']
  for (const message of session.messages) {
    out.push(`## ${message.role === 'assistant' ? 'AI' : message.role === 'user' ? 'User' : 'System'}`, '', message.content, '')
  }
  out.push('## Research Metadata', '', '### Corpora', '', session.selectedCorpora.join(', ') || 'None')
  if (includeEvidence) {
    out.push('', '### Queries', '')
    for (const message of session.messages) for (const evidence of message.queriesExecuted ?? []) {
      out.push(`#### ${evidence.corpusId}`, '', '```sql', evidence.sql, '```', '', `Rows: ${evidence.rowCount}; ${evidence.durationMs} ms; truncated: ${evidence.truncated}`, '')
    }
  }
  return out.join('\n')
}

export const unicodeFixture = 'עברית · Ἑλληνικά · 𐎀𐎗𐎕 · šarru · 𒀭 · 𓂀'
