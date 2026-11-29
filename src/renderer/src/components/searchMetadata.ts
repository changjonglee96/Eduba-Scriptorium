import type {CorpusId,OraccInventory,SearchBook} from '../../../shared/types'

export const BOOK_SCOPE_CORPORA:readonly CorpusId[]=['bhs','lxx','targum','sp','syriac','nt','dss']
type Bridge=typeof window.ancientSources
type Metadata={books:Partial<Record<CorpusId,SearchBook[]>>;pending:Map<CorpusId,Promise<SearchBook[]>>;inventory:OraccInventory|null;inventoryPending?:Promise<OraccInventory>}
// Shared by tabs in this window. A different bridge/root cannot inherit a stale catalog.
const caches=new WeakMap<Bridge,Map<string,Metadata>>()
export function searchMetadata(bridge:Bridge,root:string){
  let roots=caches.get(bridge);if(!roots){roots=new Map();caches.set(bridge,roots)}
  let value=roots.get(root);if(!value){value={books:{},pending:new Map(),inventory:null};roots.set(root,value)}
  return value
}
export function searchBooksOnce(bridge:Bridge,root:string,id:CorpusId){
  const cache=searchMetadata(bridge,root)
  if(cache.books[id])return Promise.resolve(cache.books[id]!)
  const pending=cache.pending.get(id);if(pending)return pending
  const request=bridge.getSearchBooks(id).then(books=>{cache.books={...cache.books,[id]:books};return books}).finally(()=>cache.pending.delete(id))
  cache.pending.set(id,request);return request
}
export function oraccInventoryOnce(bridge:Bridge,root:string){
  const cache=searchMetadata(bridge,root)
  if(cache.inventory)return Promise.resolve(cache.inventory)
  return cache.inventoryPending??(cache.inventoryPending=bridge.getOraccInventory().then(value=>{cache.inventory=value;return value}).finally(()=>{cache.inventoryPending=undefined}))
}
