export interface ReaderWindow { offset?:number; targetUnitId?:string|number }
export interface ReaderPage { offset:number; previousOffset?:number; nextOffset?:number }
type Row=Record<string,unknown>

// The caller supplies the corpus's existing ordered query. A page never cuts a
// logical verse/line. Identity and Unicode values pass through unchanged.
export function readReaderPage(input:Iterable<Row>, limit:number, window:ReaderWindow):{rows:Row[];page:ReaderPage;truncated:boolean}{
  let rows:Row[]=[],offset=0,index=0,previousOffset:number|undefined,targetFound=false
  let first:{rows:Row[];page:ReaderPage;truncated:boolean}|undefined
  const requested=window.offset
  if(requested!==undefined&&(!Number.isSafeInteger(requested)||requested<0))throw new Error('Invalid Reader page offset')
  const wanted=()=>requested!==undefined?offset===requested:window.targetUnitId===undefined||targetFound
  for(const row of input){
    if(rows.length>=limit&&String(row.unit_id)!==String(rows.at(-1)?.unit_id)){
      const result={rows,page:{offset,previousOffset,nextOffset:index},truncated:true}
      if(wanted())return result
      first??=result
      previousOffset=offset;offset=index;rows=[];targetFound=false
    }
    if(rows.length>=limit*4)throw new Error('This source unit exceeds the safe Reader page size; no partial unit has been displayed.')
    rows.push(row);index++
    if(String(row.unit_id)===String(window.targetUnitId))targetFound=true
  }
  if(requested!==undefined&&requested!==offset)throw new Error('Reader page is no longer available; reopen the document.')
  if(!wanted()&&first)return first
  return {rows,page:{offset,previousOffset},truncated:false}
}
