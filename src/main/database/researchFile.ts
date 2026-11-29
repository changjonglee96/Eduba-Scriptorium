import {existsSync,readdirSync,type Dirent} from 'node:fs'
import path from 'node:path'

// Locates an external SQLite resource anywhere under the researchRoot, so users can reorganise folders freely.
// Order: preferred relative locations (fast path) → breadth-first search by file name (same skip list as corpus detection).
// Results are remembered per root+file and re-searched as soon as the remembered file no longer exists.
const SKIP=new Set(['node_modules','.git','Library','.Trash']),MAX_DEPTH=6
const located=new Map<string,string>()

export function findResearchFile(root:string|null|undefined,fileName:string,preferred:string[][]=[]):string|undefined{
  if(!root)return undefined
  const key=`${root}\u0000${fileName}`,known=located.get(key)
  if(known&&existsSync(known))return known
  const found=[...preferred.map(parts=>path.join(root,...parts)),path.join(root,fileName)].find(existsSync)??searchByName(root,fileName)
  if(found)located.set(key,found);else located.delete(key)
  return found
}

function searchByName(root:string,fileName:string):string|undefined{
  const queue:[string,number][]=[[root,0]]
  while(queue.length){
    const [dir,depth]=queue.shift()!
    let entries:Dirent[]
    try{entries=readdirSync(dir,{withFileTypes:true})}catch{continue}
    for(const entry of entries.sort((a,b)=>a.name.localeCompare(b.name))){
      if(entry.isFile()&&entry.name===fileName)return path.join(dir,entry.name)
      if(entry.isDirectory()&&!SKIP.has(entry.name)&&!entry.name.startsWith('.')&&depth<MAX_DEPTH)queue.push([path.join(dir,entry.name),depth+1])
    }
  }
  return undefined
}
export const clearResearchFileCache=()=>located.clear()
