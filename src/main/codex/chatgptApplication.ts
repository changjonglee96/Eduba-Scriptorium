import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import path from 'node:path'
import {chatGptCodexPath} from './executable'
const run=promisify(execFile)

/** Selection is user-driven. Verify the bundle identity before executing anything inside it. */
export async function validateChatGptApplication(appPath:string,deps={
  bundleId:async(file:string)=>(await run('/usr/bin/plutil',['-extract','CFBundleIdentifier','raw','-o','-',path.join(file,'Contents/Info.plist')],{timeout:5000})).stdout.trim(),
  binary:chatGptCodexPath,
  version:async(file:string)=>(await run(file,['--version'],{timeout:10000,maxBuffer:32768})).stdout.trim()
}):Promise<string>{
  if(path.extname(appPath).toLowerCase()!=='.app'||!['com.openai.chat','com.openai.codex'].includes(await deps.bundleId(appPath)))throw new Error('CHATGPT_APP_INVALID')
  const binary=deps.binary(appPath)
  if(!binary)throw new Error('CHATGPT_CODEX_MISSING')
  const version=await deps.version(binary)
  if(!/codex(?:-cli)?\s+\d/i.test(version))throw new Error('CHATGPT_CODEX_INVALID')
  return binary
}

export async function validateCodexExecutable(file:string){
  const version=(await run(file,['--version'],{timeout:10000,maxBuffer:32768})).stdout.trim()
  if(!/codex(?:-cli)?\s+\d/i.test(version))throw new Error('CHATGPT_CODEX_INVALID')
}
