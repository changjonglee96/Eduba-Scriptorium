import type {CorpusId,DocumentLocation} from '../../shared/types'
import type {GreekLexiconArticle} from '../../shared/greekLexicon'
import {resolveBiblicalBookCode} from '../../shared/biblicalBooks'
import {openGreekLexicon} from './greekLexicon'

// Explicit bibliographical identities, never approximate author/title matching.
const classicalWorks:Array<{pattern:RegExp;urn:string}>=[
  {pattern:/Homerus\s+(?:Epic(?:us)?\s+)?[“"](?:Ilias|Iliad|Illiad|Il\.)[”"]\s*(\d+\.\d+)/g,urn:'urn:cts:greekLit:tlg0012.tlg001'},
  {pattern:/Homerus\s+(?:Epic(?:us)?\s+)?[“"](?:Odyssea|Odyssey|Od\.)[”"]\s*(\d+\.\d+)/g,urn:'urn:cts:greekLit:tlg0012.tlg002'},
  {pattern:/Plato\s+Philosophus\s+[“"](?:Phaedo|Phd\.)[”"]\s*(\d+[a-e])/g,urn:'urn:cts:greekLit:tlg0059.tlg004'},
  {pattern:/Xenophon\s+(?:Historicus\s+)?[“"](?:Memorabilia|Mem\.)[”"]\s*(\d+\.\d+\.\d+)/g,urn:'urn:cts:greekLit:tlg0032.tlg002'},
  {pattern:/Herodotus\s+Historicus\s+(?:[“"]Histori(?:ae|es)[”"]\s*)?(\d+\.\d+)/g,urn:'urn:cts:greekLit:tlg0016.tlg001'},
  {pattern:/Aristoteles\s+Philosophus\s+[“"]Ethica Nicomachea[”"]\s*(\d+[ab]\d+)/g,urn:'urn:cts:greekLit:tlg0086.tlg010'}
]
export function resolveGreekReferences(html:string,paths:Partial<Record<CorpusId,string>>):GreekLexiconArticle['references']{
  const connections=new Map<CorpusId,ReturnType<typeof openGreekLexicon>>(),references=new Map<string,DocumentLocation>()
  const db=(id:CorpusId)=>{if(!connections.has(id)&&paths[id])connections.set(id,openGreekLexicon(paths[id]!));return connections.get(id)}
  // Explicit qualified citations only; shorthand "prev. work" is deliberately not guessed.
  const qualified=[...html.matchAll(/\b(LXX|NT)\.([1-4]?[A-Za-z]+)\.(\d+)\.(\d+)(?!\d)/g)].map(match=>({citation:match[0],corpus:match[1]==='LXX'?'lxx' as const:'nt' as const,book:match[2],chapter:match[3],verse:match[4]}))
  // TBESG's explicit <ref> attributes omit the NT prefix. Never infer a book from surrounding prose.
  for(const ref of html.matchAll(/<ref=(['"])(.*?)\1>/gi))for(const match of ref[2].matchAll(/\b([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)/g))qualified.push({citation:match[0],corpus:'nt',book:match[1],chapter:match[2],verse:match[3]})
  const sourceAliases:Record<string,string>={Mat:'Matthew',Mrk:'Mark',Luk:'Luke',Act:'Acts',Psa:'Psalms'}
  for(const item of qualified){
    const {citation,corpus}=item,book=resolveBiblicalBookCode(corpus,sourceAliases[item.book]??item.book),connection=db(corpus)
    if(!book||!connection||references.has(citation))continue
    const row=connection.prepare('SELECT id,verse_id,word_position FROM words WHERE book=? AND chapter=? AND verse=? ORDER BY word_position,id LIMIT 1').get(book,item.chapter,item.verse) as {id:number;verse_id:number;word_position:number}|undefined
    if(row)references.set(citation,{corpusId:corpus,book,chapter:item.chapter,verse:item.verse,contextUnitId:row.verse_id,tokenId:row.id,tokenPosition:row.word_position})
  }
  for(const rule of classicalWorks)for(const match of html.matchAll(rule.pattern)){
    const connection=db('classical_greek');if(!connection)continue
    const rows=connection.prepare(`SELECT p.id,e.id edition_id,e.work_id FROM works w JOIN editions e ON e.work_id=w.id JOIN passages p ON p.edition_id=e.id WHERE w.cts_work_urn=? AND e.language IN ('grc','greek') AND p.citation=? ORDER BY e.urn,e.id`).all(rule.urn,match[1]) as Array<{id:number;edition_id:number;work_id:number}>
    // Retain a concrete edition identity; do not merge witnesses or approximate sections.
    const row=rows[0];if(row)references.set(match[0],{corpusId:'classical_greek',editionId:row.edition_id,workId:row.work_id,contextUnitId:row.id,tokenId:row.id,tokenPosition:1})
  }
  return [...references].map(([citation,location])=>({citation,location}))
}
