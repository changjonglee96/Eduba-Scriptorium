import { randomUUID } from 'node:crypto'
import { Codex, type CommandExecutionItem, type ThreadEvent } from '@openai/codex-sdk'
import { corpusById } from '../../shared/corpusRegistry'
import type { CodexRequest, CodexResponse, CorpusId, QueryEvidence, ResearchActivityStep, ResearchProgressEvent } from '../../shared/types'
import { codexModelOptions } from './models'
import { requireCodexBinaryPath } from './executable'

export interface DirectResearchServices {
  researchRoot:string|null
  preferences?:import('../../shared/types').CodexPreferences
  resourcesPath:string
  databasePath(id:CorpusId):string
  sourceRoots(id:CorpusId):Array<{path:string;available:boolean}>
}
type ProgressReporter=(event:ResearchProgressEvent)=>void
const active=new Map<string,AbortController>()
export function cancelDirectResearch(operationId:string){const controller=active.get(operationId);if(!controller)return false;controller.abort();active.delete(operationId);return true}

function corpusForCommand(command:string,ids:CorpusId[]):CorpusId{
  for(const id of ids){const label=corpusById(id)?.label.toLowerCase()??id;if(command.toLowerCase().includes(id)||command.toLowerCase().includes(label.replaceAll(' ','')))return id}
  return ids[0]??'bhs'
}
function purpose(command:string){
  if(/EXPLAIN QUERY PLAN/i.test(command))return 'Inspecting SQLite query plan'
  if(/sqlite3|\.sqlite/i.test(command))return 'Running a read-only corpus query'
  if(/(?:rg|grep|find|ls)\b/i.test(command))return 'Inspecting SQLite database layout'
  if(/(?:python|node)\b/i.test(command))return 'Running a read-only analysis script'
  return 'Inspecting local research evidence'
}
function commandEvidence(item:CommandExecutionItem,ids:CorpusId[],started:number):QueryEvidence{
  const corpusId=corpusForCommand(item.command,ids),output=item.aggregated_output??''
  return {queryId:item.id||randomUUID(),corpusId,columns:['command_output'],rows:output?[{command_output:output.slice(0,20_000)}]:[],rowCount:output?1:0,truncated:output.length>20_000,durationMs:Math.max(0,Date.now()-started),sql:item.command,params:[],error:item.status==='failed'?`Command exited with code ${item.exit_code??'unknown'}`:undefined,metadata:{purpose:purpose(item.command),countUnit:'Observable command execution',deduplication:'Not applicable',notes:['Executed by the official Codex SDK in a read-only sandbox.','The command and captured output are preserved for reproducibility.']}}
}

function scopeText(request:CodexRequest,services:DirectResearchServices){
  return request.selectedCorpora.map(id=>{
    const options=id==='oracc'?request.corpusOptions?.oracc:id==='hittite'?request.corpusOptions?.hittite:id==='dss'?request.corpusOptions?.dss:undefined
    return `${corpusById(id)?.label??id}\n- SQLite: ${services.databasePath(id)}\n- Scope options: ${JSON.stringify(options??{})}`
  }).join('\n\n')
}

function instructions(request:CodexRequest,services:DirectResearchServices){
  return `You are the read-only local research agent inside Eduba Scriptorium. Work directly in the Research Root using observable shell commands and the local corpus SQLite databases. Inspect, query, compare, and then answer the user's question in ${request.uiLanguage==='ko'?'Korean':'the user’s language'}.

SAFETY — mandatory:
- The sandbox is read-only. Never create, modify, delete, rename, move, or replace any file.
- Open SQLite only read-only. Prefer: sqlite3 -readonly DATABASE. For Python use URI file:PATH?mode=ro and PRAGMA query_only=ON.
- Never issue INSERT, UPDATE, DELETE, CREATE, DROP, ALTER, VACUUM, ATTACH, DETACH, or write-producing pragmas.
- Network and web search are disabled. Use only the selected local corpora.

RESEARCH METHOD:
- Use only the selected SQLite databases. The original corpus source files are unavailable; do not search for them or infer that they have been checked.
- When conflicts, unusual morphology, reconstruction, unresolved mapping, normalization-sensitive conclusions, missing DB details, or publication-level verification require evidence absent from SQLite, state that limitation explicitly.
- Distinguish corpus annotation, database-derived statistics, source-text observations, and linguistic interpretation.
- For exhaustive questions, process the full target set; a preview or LIMIT is not corpus completion.
- Use target-first queries, indexed exact/prefix lookups, aggregate SQL, and EXPLAIN QUERY PLAN when useful. Avoid LOWER/TRIM/COALESCE on indexed lexical columns and broad leading-wildcard scans.
- ORACC lemma is word_analyses.cf; form is words.form/word_analyses.form; normalization is word_analyses.norm. Respect ORACC Project/Subproject/Language/Period scope below.
- DSS proper means corpus_name='DSS TF'. Exclude ExtraBiblical unless its scope explicitly includes it. For DSS lexical frequency count DISTINCT word_id; Abegg is primary and ETCBC-derived is secondary/conflict evidence.
- Stop when evidence is sufficient. Do not repeat a failed equivalent broad query.
- Do not reveal hidden reasoning. The UI will display only commands/tool events.

Research Root: ${services.researchRoot}

Selected corpus configuration:
${scopeText(request,services)}

Question:
${request.prompt}`
}

export async function askCodexDirect(request:CodexRequest,services:DirectResearchServices,report?:ProgressReporter):Promise<CodexResponse>{
  if(!services.researchRoot)throw new Error('Research Root is not configured')
  const operationId=request.operationId??randomUUID(),controller=new AbortController(),startedAt=Date.now(),steps=new Map<string,ResearchActivityStep>(),commandStarts=new Map<string,number>(),evidence:QueryEvidence[]=[]
  active.set(operationId,controller)
  const emit=(step:ResearchActivityStep)=>report?.({operationId,step,elapsedMs:Date.now()-startedAt})
  const begin=(id:string,label:string,type:ResearchActivityStep['type']='querying',corpusId?:CorpusId)=>{const step:ResearchActivityStep={id,type,label,corpusId,startedAt:new Date().toISOString(),status:'running',phaseId:type==='writing'?'phase-5':type==='querying'?'phase-2':'phase-1'};steps.set(id,step);emit(step)}
  const end=(id:string,status:'completed'|'warning'|'failed',summary?:string,error?:string)=>{const previous=steps.get(id);if(!previous)return;const completedAt=new Date();const step={...previous,status,completedAt:completedAt.toISOString(),durationMs:completedAt.getTime()-new Date(previous.startedAt).getTime(),resultSummary:summary,error};steps.set(id,step);emit(step)}
  try{
    begin('prepare','Preparing read-only Codex research environment','preparing')
    const codex=new Codex({codexPathOverride:requireCodexBinaryPath()})
    const options={...codexModelOptions(services.preferences),sandboxMode:'read-only' as const,workingDirectory:services.researchRoot,skipGitRepoCheck:true,networkAccessEnabled:false,webSearchMode:'disabled' as const,approvalPolicy:'never' as const}
    const thread=request.session.threadId?codex.resumeThread(request.session.threadId,options):codex.startThread(options)
    end('prepare','completed',`${request.selectedCorpora.length} corpus scopes · read-only sandbox`)
    for(const id of request.selectedCorpora){const stepId=`scope-${id}`,optionsForCorpus=id==='oracc'?request.corpusOptions?.oracc:id==='hittite'?request.corpusOptions?.hittite:id==='dss'?request.corpusOptions?.dss:undefined;begin(stepId,`Searching ${corpusById(id)?.label??id}`,'preparing',id);end(stepId,'completed',`Scope: ${JSON.stringify(optionsForCorpus??{})}`)}
    const streamed=await thread.runStreamed(instructions(request,services),{signal:controller.signal})
    let finalResponse=''
    for await(const event of streamed.events as AsyncGenerator<ThreadEvent>){
      if(event.type==='thread.started')continue
      if(event.type==='turn.failed')throw new Error(event.error.message)
      if(event.type==='error')throw new Error(event.message)
      if(event.type==='item.started'||event.type==='item.updated'||event.type==='item.completed'){
        const item=event.item
        if(item.type==='reasoning')continue
        if(item.type==='agent_message'&&event.type==='item.completed'){finalResponse=item.text;continue}
        if(item.type==='todo_list'){
          const label=item.items.find(todo=>!todo.completed)?.text??'Research plan completed'
          const id=`todo-${item.id}`;if(!steps.has(id))begin(id,label,'planning');if(event.type==='item.completed')end(id,'completed',`${item.items.filter(todo=>todo.completed).length}/${item.items.length} tasks completed`);continue
        }
        if(item.type==='command_execution'){
          const id=`command-${item.id}`,corpusId=corpusForCommand(item.command,request.selectedCorpora)
          if(!steps.has(id)){commandStarts.set(item.id,Date.now());begin(id,purpose(item.command),'querying',corpusId)}
          if(event.type==='item.completed'){
            const status=item.status==='completed'?'completed':'failed';const record=commandEvidence(item,request.selectedCorpora,commandStarts.get(item.id)??Date.now());evidence.push(record);end(id,status,item.status==='completed'?`${record.rowCount} captured output block${record.truncated?' · truncated':''}`:undefined,record.error)
          }
          continue
        }
        if(item.type==='mcp_tool_call'){
          const id=`tool-${item.id}`;if(!steps.has(id))begin(id,`Using ${item.server}: ${item.tool}`,'querying');if(event.type==='item.completed')end(id,item.status==='completed'?'completed':'failed',item.status==='completed'?'Tool completed':undefined,item.error?.message);continue
        }
        if(item.type==='file_change'){
          const id=`write-${item.id}`;if(!steps.has(id))begin(id,'Blocked file-change attempt','validating');if(event.type==='item.completed')end(id,'warning','Read-only sandbox prevented persistent corpus mutation');continue
        }
      }
    }
    if(!finalResponse)throw new Error('Codex completed without a final response')
    return {content:finalResponse,threadId:thread.id??undefined,evidence,sourceVerificationRecommended:false,sourceVerification:{state:'database_evidence_sufficient',required:false,corpora:[]}}
  }finally{active.delete(operationId)}
}
