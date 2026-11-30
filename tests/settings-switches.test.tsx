import {afterEach,expect,it,vi} from 'vitest'
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react'
import {SettingsDialog} from '../src/renderer/src/components/WorkspaceComponents'
import {DEFAULT_READER_PREFERENCES} from '../src/main/settings/store'
afterEach(cleanup)
it.each(['en','ko'] as const)('offers an independent persisted DSS parallel filter (%s)',language=>{
 const save=vi.fn(),settings={schemaVersion:2,researchRoot:null,theme:'maine-forest' as const,language,reader:DEFAULT_READER_PREFERENCES}
 const view=render(<SettingsDialog settings={settings} onSave={save} onClose={vi.fn()} onChangeRoot={vi.fn()}/>)
 expect(screen.getByRole('checkbox',{name:'DSS'})).toBeChecked()
 fireEvent.click(screen.getByRole('checkbox',{name:'DSS'}))
 const hidden=save.mock.calls.at(-1)![0]
 expect(hidden.parallelHiddenGroups).toEqual(['dss'])
 view.rerender(<SettingsDialog settings={hidden} onSave={save} onClose={vi.fn()} onChangeRoot={vi.fn()}/>)
 fireEvent.click(screen.getByRole('checkbox',{name:'DSS'}))
 expect(save.mock.calls.at(-1)![0].parallelHiddenGroups).toEqual([])
})
it.each([['en','Akkadian'],['ko','아카드']] as const)('labels the Akkadian parallel filter in %s without changing its group', (language,label)=>{
 const save=vi.fn()
 render(<SettingsDialog settings={{schemaVersion:2,researchRoot:null,theme:'maine-forest',language,reader:DEFAULT_READER_PREFERENCES}} onSave={save} onClose={vi.fn()} onChangeRoot={vi.fn()}/>)
 fireEvent.click(screen.getByRole('checkbox',{name:label}))
 expect(save.mock.calls.at(-1)?.[0].parallelHiddenGroups).toContain('cuneiform')
 expect(screen.queryByText('Oracc · CDLI')).not.toBeInTheDocument()
})
it('uses switches for binary settings and pressed choices for memo settings',()=>{
 const settings={schemaVersion:2,researchRoot:null,theme:'maine-forest' as const,language:'en' as const,reader:DEFAULT_READER_PREFERENCES},save=vi.fn()
 const view=render(<SettingsDialog settings={settings} onSave={save} onClose={vi.fn()} onChangeRoot={vi.fn()}/>)
 expect(screen.getAllByRole('switch')).toHaveLength(4)
 expect(screen.queryByText('동기화')).toBeNull();expect(screen.queryByText('Sync')).toBeNull()
 const paper=screen.getByRole('switch',{name:'Bookmark paper'})
 expect(paper).toHaveAttribute('aria-checked','false');expect(paper.querySelector('.settings-switch-thumb')).toBeTruthy()
 fireEvent.click(paper);expect(save.mock.calls.at(-1)?.[0].bookmarkPaper).toBe(true)
 fireEvent.click(screen.getByRole('switch',{name:'Verse dividers'}));expect(save.mock.calls.at(-1)?.[0].reader.verseStyle).toBe('selection')
 fireEvent.click(screen.getByRole('radio',{name:'Sticky note'}));expect(save.mock.calls.at(-1)?.[0].memoStyle).toBe('postit')
 expect(view.container.querySelector('#theme')).toHaveProperty('tagName','SELECT')
 expect(screen.getByRole('radiogroup',{name:'Memo placement'})).toBeVisible()
 fireEvent.click(screen.getByRole('radio',{name:'Under the verse'}));expect(save.mock.calls.at(-1)?.[0].memoPlacement).toBe('below')
 fireEvent.click(screen.getByRole('button',{name:'Increase memo font size'}));expect(save.mock.calls.at(-1)?.[0].memoFontSize).toBe(14)
 fireEvent.click(screen.getByRole('button',{name:'Decrease memo font size'}));expect(save.mock.calls.at(-1)?.[0].memoFontSize).toBe(12)
 expect(screen.getByRole('combobox',{name:'Font size'})).toHaveValue('13')
 view.rerender(<SettingsDialog settings={{...settings,memoFontSize:10}} onSave={save} onClose={vi.fn()} onChangeRoot={vi.fn()}/>)
 expect(screen.getByRole('button',{name:'Decrease memo font size'})).toBeDisabled()
 view.rerender(<SettingsDialog settings={{...settings,memoFontSize:24}} onSave={save} onClose={vi.fn()} onChangeRoot={vi.fn()}/>)
 expect(screen.getByRole('button',{name:'Increase memo font size'})).toBeDisabled()
})

it('lets the user check again from Settings after a completed update check',async()=>{
 let finish!:()=>void
 const checkForUpdates=vi.fn(()=>new Promise<void>(resolve=>{finish=resolve}))
 vi.stubGlobal('ancientSources',{checkForUpdates})
 try{
  render(<SettingsDialog version="2.3.5" settings={{schemaVersion:2,researchRoot:null,theme:'maine-forest',language:'ko',reader:DEFAULT_READER_PREFERENCES}} onSave={vi.fn()} onClose={vi.fn()} onChangeRoot={vi.fn()}/>)
  const button=screen.getByRole('button',{name:'업데이트 확인'})
  expect(screen.getByText('현재 버전 2.3.5').parentElement).toContainElement(button)
  expect(button.parentElement?.nextElementSibling).toContainElement(screen.getByRole('button',{name:'닫기'}))
  fireEvent.click(button)
  expect(button).toBeDisabled()
  expect(checkForUpdates).toHaveBeenCalledTimes(1)
  await act(async()=>finish())
  expect(button).toBeEnabled()
  fireEvent.click(button)
  expect(checkForUpdates).toHaveBeenCalledTimes(2)
  await act(async()=>finish())
 }finally{vi.unstubAllGlobals()}
})
