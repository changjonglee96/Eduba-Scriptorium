import type {DocumentReaderData,ContextToken,WitnessWord} from '../../../shared/types'

type Units=DocumentReaderData['units']
type Unit=Units[number]
type Witness={unit:Unit;edition:'Aleppo'|'SP'|'DSS';word:WitnessWord}

// Reader responses are immutable. Build only the indexes requested by this view.
function createLookup(units:Units){
  let passages:Map<string,Unit>|undefined
  let words:Map<string,{unit:Unit;token:ContextToken}>|undefined
  let witnesses:Map<string,Witness>|undefined
  let groups:Map<number,ContextToken[]>|undefined
  return {
    unit(id:string){
      if(!passages){
        passages=new Map()
        for(const unit of units)if(!passages.has(String(unit.id)))passages.set(String(unit.id),unit)
      }
      return passages.get(id)
    },
    token(id:string){
      if(!words){
        words=new Map()
        for(const unit of units)for(const token of unit.tokens){
          const key=String(token.id)
          if(!words.has(key))words.set(key,{unit,token})
        }
      }
      return words.get(id)
    },
    witness(id:string){
      if(!witnesses){
        const index=new Map<string,Witness>()
        for(const unit of units){
          const add=(edition:Witness['edition'],list?:WitnessWord[])=>{
            for(const word of list??[]){
              if(word.id===undefined)continue
              const key='witness:'+edition+':'+word.id
              if(!index.has(key))index.set(key,{unit,edition,word})
            }
          }
          add('Aleppo',unit.aleppoWords)
          add('SP',unit.spWords)
          for(const scroll of unit.dssWitnesses??[])add('DSS',scroll.words)
        }
        witnesses=index
      }
      return witnesses.get(id)
    },
    aligned(id:number){
      if(!groups){
        groups=new Map()
        for(const unit of units)for(const token of unit.tokens){
          for(const link of token.alignmentRelations??[]){
            const group=groups.get(link.alignmentGroupId)
            if(!group)groups.set(link.alignmentGroupId,[token])
            else if(group.at(-1)!==token)group.push(token)
          }
        }
      }
      return groups.get(id)??[]
    }
  }
}
const cache=new WeakMap<Units,ReturnType<typeof createLookup>>()
export function readerLookup(units:Units){
  let lookup=cache.get(units)
  if(!lookup){lookup=createLookup(units);cache.set(units,lookup)}
  return lookup
}
