import {PARALLEL_GROUPS} from '../../shared/userParallels'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { AppSettings } from '../../shared/types'

export const SETTINGS_SCHEMA_VERSION = 2
// The English layer was NIV before 1.0.2 (replaced by WEB for licensing): a saved "English on" choice carries over to WEB.
const visibleTranslations=(defaults:{KRV:boolean;WEB:boolean},saved?:Partial<Record<'KRV'|'WEB'|'NIV',boolean>>)=>({KRV:saved?.KRV??defaults.KRV,WEB:saved?.WEB??saved?.NIV??defaults.WEB})
export const DEFAULT_READER_PREFERENCES:AppSettings['reader']={translationVisibility:{bhs:{KRV:false,WEB:false},nt:{KRV:false,WEB:false}},bhsOriginal:true,ntOriginal:true,egyptianGerman:true,egyptianEnglish:true,egyptianKorean:true,ancientKorean:true,ancientEnglish:true,oraccCdliEnglish:false,bhsCatssLxx:false,bhsAleppo:false,bhsSp:false,bhsDss:false,bhsTg:false,memoMargin:false,ntDelitzsch:false,mishnahEnglish:false,mishnahKorean:false,dssKorean:false,dssEnglish:true,extraBiblicalKorean:false,extraBiblicalEnglish:false,ugariticKorean:false,ugariticEnglish:false,mishnahBhs:false,showKoreanInEnglishUi:false,verseStyle:'separators'}
const defaults: AppSettings = { schemaVersion: SETTINGS_SCHEMA_VERSION, researchRoot: null, theme: 'maine-forest', language: 'en', reader:DEFAULT_READER_PREFERENCES,libraryCatalogView:'list',bookmarkPaper:false }

export class JsonSettingsStore {
  private pending: Promise<unknown> = Promise.resolve()
  constructor(private readonly filePath: string) {}
  async load(): Promise<AppSettings> {
    try {
      const parsed = JSON.parse(await fs.readFile(this.filePath, 'utf8')) as Partial<AppSettings>&{designPreset?:unknown;sync?:unknown}
      delete parsed.designPreset
      delete parsed.sync // cloud sync was removed in 1.0.18
      return {
        ...defaults,
        ...parsed,
        libraryCatalogView:parsed.libraryCatalogView==='book'?'book':'list',
        memoFontSize:Number.isInteger(parsed.memoFontSize)&&parsed.memoFontSize!>=10&&parsed.memoFontSize!<=24?parsed.memoFontSize:13,
        memoStyle:parsed.memoStyle==='postit'?'postit':'margin',
        bookmarkPaper:parsed.bookmarkPaper===true,
        parallelHiddenGroups:Array.isArray(parsed.parallelHiddenGroups)?parsed.parallelHiddenGroups.filter(group=>PARALLEL_GROUPS.includes(group)):[],
        memoPlacement:parsed.memoPlacement==='left'||parsed.memoPlacement==='below'?parsed.memoPlacement:'auto',
        memoWidth:Number.isInteger(parsed.memoWidth)&&parsed.memoWidth!>=120&&parsed.memoWidth!<=1200?parsed.memoWidth:undefined,
        theme:['system','light','dark','terracotta','maine-forest','eduba-light','eduba-dark'].includes(String(parsed.theme))?parsed.theme!:defaults.theme,
        reader:{verseStyle:parsed.reader?.verseStyle==='selection'?'selection':'separators',verseClickHighlight:typeof parsed.reader?.verseClickHighlight==='boolean'?parsed.reader.verseClickHighlight:parsed.reader?.verseStyle==='selection',translationVisibility:{
          bhs:visibleTranslations(defaults.reader.translationVisibility.bhs,parsed.reader?.translationVisibility?.bhs),
          nt:visibleTranslations(defaults.reader.translationVisibility.nt,parsed.reader?.translationVisibility?.nt)
        },egyptianGerman:parsed.reader?.egyptianGerman??true,egyptianEnglish:parsed.reader?.egyptianEnglish??true,egyptianKorean:parsed.reader?.egyptianKorean??true,ancientKorean:parsed.reader?.ancientKorean??true,ancientEnglish:parsed.reader?.ancientEnglish??true,bhsOriginal:parsed.reader?.bhsOriginal!==false,ntOriginal:parsed.reader?.ntOriginal!==false,oraccCdliEnglish:parsed.reader?.oraccCdliEnglish??false,bhsCatssLxx:parsed.reader?.bhsCatssLxx??false,bhsMishnah:parsed.reader?.bhsMishnah??false,dssKorean:parsed.reader?.dssKorean??false,dssEnglish:parsed.reader?.dssEnglish??true,extraBiblicalKorean:parsed.reader?.extraBiblicalKorean??false,extraBiblicalEnglish:parsed.reader?.extraBiblicalEnglish??false,ugariticKorean:parsed.reader?.ugariticKorean??false,ugariticEnglish:parsed.reader?.ugariticEnglish??false,bhsAleppo:parsed.reader?.bhsAleppo??false,bhsSp:parsed.reader?.bhsSp??false,bhsDss:parsed.reader?.bhsDss??false,bhsTg:parsed.reader?.bhsTg??false,memoMargin:parsed.reader?.memoMargin??false,ntDelitzsch:parsed.reader?.ntDelitzsch??false,mishnahEnglish:parsed.reader?.mishnahEnglish??false,mishnahKorean:parsed.reader?.mishnahKorean??false,mishnahBhs:parsed.reader?.mishnahBhs??false,showKoreanInEnglishUi:parsed.reader?.showKoreanInEnglishUi??false},
        schemaVersion: SETTINGS_SCHEMA_VERSION
      }
    } catch (error) {
      // An unreadable settings file is kept aside (not overwritten by the defaults saved at startup), so the research root can be recovered.
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') await fs.rename(this.filePath, `${this.filePath}.unreadable-${Date.now()}`).catch(() => undefined)
      return structuredClone(defaults)
    }
  }
  save(settings: AppSettings): Promise<AppSettings> {
    const snapshot = structuredClone(settings)
    const operation = this.pending.catch(() => undefined).then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true })
      const temporary = `${this.filePath}.${randomUUID()}.tmp`
      try {
        const file = await fs.open(temporary, 'wx', 0o600)
        try { await file.writeFile(JSON.stringify(snapshot, null, 2)); await file.sync() }
        finally { await file.close() }
        await fs.rename(temporary, this.filePath)
        return snapshot
      } finally { await fs.unlink(temporary).catch(() => undefined) }
    })
    this.pending = operation
    return operation
  }
}
