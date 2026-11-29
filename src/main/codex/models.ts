import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import type { ThreadOptions } from '@openai/codex-sdk'
import type { CodexModel, CodexPreferences } from '../../shared/types'

// Metadata discovery only: no thread/turn and therefore no inference request.
export function discoverCodexModels(binary:string,cwd:string):Promise<CodexModel[]>{
  return new Promise((resolve,reject)=>{
    const child=spawn(binary,['app-server'],{cwd,stdio:['pipe','pipe','pipe']})
    const lines=createInterface({input:child.stdout}),models:CodexModel[]=[]
    let settled=false,sequence=2
    const finish=(error?:Error)=>{if(settled)return;settled=true;clearTimeout(timer);lines.close();child.stdin.end();child.kill('SIGTERM');error?reject(error):resolve(models)}
    const timer=setTimeout(()=>finish(new Error('Codex model discovery timed out')),15_000)
    const send=(message:unknown)=>child.stdin.write(JSON.stringify(message)+'\n')
    child.stderr.resume()
    child.stdin.on('error',error=>finish(error))
    child.once('error',error=>finish(error))
    child.once('exit',()=>finish(new Error('Codex model discovery exited before completion')))
    lines.on('line',line=>{
      let message:any
      try{message=JSON.parse(line)}catch{return}
      if(message.id==null)return
      if(message.error)return finish(new Error(message.error.message??'Codex model discovery failed'))
      if(message.id===1){send({method:'initialized'});send({id:sequence,method:'model/list',params:{limit:100,includeHidden:false}});return}
      if(message.id!==sequence)return
      if(!Array.isArray(message.result?.data))return finish(new Error('Invalid Codex model list'))
      for(const item of message.result.data){
        if(item.hidden||typeof item.model!=='string'||models.some(model=>model.model===item.model))continue
        models.push({model:item.model,displayName:item.displayName??item.model,supportedReasoningEfforts:(item.supportedReasoningEfforts??[]).map((effort:any)=>effort.reasoningEffort).filter((effort:unknown)=>typeof effort==='string')})
      }
      if(message.result.nextCursor){if(++sequence>100)return finish(new Error('Codex model list exceeded page limit'));send({id:sequence,method:'model/list',params:{limit:100,includeHidden:false,cursor:message.result.nextCursor}})}else finish()
    })
    send({id:1,method:'initialize',params:{clientInfo:{name:'ancient_corpus_library',version:'0.5.13'},capabilities:{experimentalApi:false}}})
  })
}

export function validateCodexPreferences(preferences:CodexPreferences,models:CodexModel[]):CodexPreferences{
  if(!preferences.model)return {}
  const model=models.find(item=>item.model===preferences.model)
  if(!model)throw new Error('Selected Codex model is not available. Choose Default or refresh the model list.')
  if(preferences.reasoningEffort&&!model.supportedReasoningEfforts.includes(preferences.reasoningEffort))throw new Error('Reasoning effort is not supported by the selected model.')
  return {model:model.model,...(preferences.reasoningEffort?{reasoningEffort:preferences.reasoningEffort}:{})}
}

export function codexModelOptions(preferences:CodexPreferences={}):Pick<ThreadOptions,'model'|'modelReasoningEffort'>{
  return preferences.model?{model:preferences.model,...(preferences.reasoningEffort?{modelReasoningEffort:preferences.reasoningEffort as ThreadOptions['modelReasoningEffort']}:{})}:{}
}
