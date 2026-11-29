import { openPooledReadonly } from './readonlyPool'
import { type CatssNote } from '../../shared/catssNotes'
import {catssEditorialNote,classifyCatssEditorialBlock} from '../../shared/catssEditorial'

export function getCatssEditorialProjection(path:string,groupIds:number[]){
  const hiddenMemberIds=new Set<number>(),displayOverrides=new Map<number,string>(),notes=new Map<number,CatssNote[]>()
  if(!groupIds.length)return {hiddenMemberIds,displayOverrides,notes}
  const rows=openPooledReadonly(path).prepare(`SELECT g.id AS group_id,g.verse_block_id,g.raw_greek_cell,m.id AS member_id,m.member_order,m.raw_value
    FROM alignment_groups g LEFT JOIN alignment_members m ON m.alignment_group_id=g.id AND m.side_role='LXX'
    WHERE g.verse_block_id IN (SELECT verse_block_id FROM alignment_groups WHERE id IN (SELECT value FROM json_each(?))) ORDER BY g.verse_block_id,g.group_order,m.member_order`).all(JSON.stringify([...new Set(groupIds)])) as
    Array<{group_id:number;verse_block_id:number;raw_greek_cell:string|null;member_id:number|null;member_order:number;raw_value:string}>
  const blocks=new Map<number,Map<number,{id:number;raw:string;members:Array<{id:number;order:number;raw:string}>}>>()
  for(const row of rows){const groups=blocks.get(row.verse_block_id)??new Map(),group=groups.get(row.group_id)??{id:row.group_id,raw:row.raw_greek_cell??'',members:[]};if(row.member_id!==null)group.members.push({id:row.member_id,order:row.member_order,raw:row.raw_value});groups.set(row.group_id,group);blocks.set(row.verse_block_id,groups)}
  const requested=new Set(groupIds)
  for(const groups of blocks.values()){
    const ordered=[...groups.values()],result=classifyCatssEditorialBlock(ordered),hidden=new Set(result.hiddenMemberIds)
    for(const member of hidden)hiddenMemberIds.add(member)
    for(const [id,value] of result.displayOverrides)displayOverrides.set(id,value)
    for(const [id,value] of result.notesByGroup){
      // Only editorial-only groups need a visible context anchor. Existing
      // CATSS notes stay in their original source group, not on a quoted word.
      const index=ordered.findIndex(group=>group.id===id),eligible=(group:typeof ordered[number])=>requested.has(group.id)&&group.members.some(member=>!hidden.has(member.id))
      const anchor=eligible(ordered[index])?ordered[index]:ordered.slice(index+1).find(eligible)??ordered.slice(0,index).reverse().find(eligible)
      const target=anchor?.id??id,list=notes.get(target)??[]
      for(const note of value)if(!list.some(item=>item.raw===note.raw&&item.side===note.side))list.push(note)
      notes.set(target,list)
    }
  }
  return {hiddenMemberIds,displayOverrides,notes}
}

/** One bounded Reader-page query, never one query per rendered word. */
export function getCatssNotes(path: string, groupIds: number[],editorial=getCatssEditorialProjection(path,groupIds)): Map<number, CatssNote[]> {
  if (!groupIds.length) return new Map()
  const rows = openPooledReadonly(path).prepare(`SELECT n.alignment_group_id,n.raw_note,g.raw_greek_cell,g.raw_hebrew_cell,b.raw_book,b.chapter,b.verse
    FROM alignment_notes n JOIN alignment_groups g ON g.id=n.alignment_group_id JOIN catss_verse_blocks b ON b.id=g.verse_block_id
    WHERE n.alignment_group_id IN (SELECT value FROM json_each(?)) ORDER BY n.id`).all(JSON.stringify([...new Set(groupIds)])) as
    Array<{alignment_group_id:number;raw_note:string;raw_greek_cell:string|null;raw_hebrew_cell:string|null;raw_book:string|null;chapter:number|null;verse:number|null}>
  const result = new Map<number, CatssNote[]>()
  const hebrewColumnKetivQere = new Set(['*', '**', '*z', '{*}', '{**}'])
  for (const row of rows) {
    const greek = row.raw_greek_cell?.includes(row.raw_note), hebrew = row.raw_hebrew_cell?.includes(row.raw_note)
    if (!greek && !hebrew) continue
    const side = greek && hebrew ? 'both' : greek ? 'greek' : 'hebrew'
    if (side === 'hebrew' && hebrewColumnKetivQere.has(row.raw_note.trim())) continue
    // CATSS Ps 102:4 FRU/GION has a stray [104.4]; the surrounding Greek and canonical LXX are Ps 101:4.
    const corrected = row.raw_book==='Ps'&&row.chapter===102&&row.verse===4&&row.raw_note==='[104.4]'?'[101.4]':row.raw_note
    const note = catssEditorialNote(corrected, side), list = result.get(row.alignment_group_id) ?? []
    if (!list.some(item => item.raw === note.raw && item.side === note.side)) list.push(note)
    result.set(row.alignment_group_id, list)
  }
  for(const [id,notes] of editorial.notes){const list=result.get(id)??[];for(const note of notes)if(!list.some(item=>item.raw===note.raw&&item.side===note.side))list.push(note);result.set(id,list)}
  return result
}
