import { useEffect, useState } from 'react'
import type { CorpusId } from '../../../shared/types'

type Character = readonly [character: string, name: string]
type PaletteSection = { label?: string; characters: readonly Character[]; collapsible?: boolean; direction?: 'ltr' | 'rtl' }
export type PaletteGroup = { ids: readonly CorpusId[]; label: string; language?: string; direction?: 'ltr' | 'rtl'; sections: readonly PaletteSection[] }

export const PALETTE_GROUPS: readonly PaletteGroup[] = [
  { ids: ['bhs', 'lxx', 'dss', 'sp', 'targum', 'mishnah','cairo_geniza','extra_biblical'], label: 'Hebrew', language: 'he', direction: 'rtl', sections: [
    { label: 'Alphabet', direction: 'rtl', characters: [...'אבגדהוזחטיכלמנסעפצקרשת'].map(character => [character, `Hebrew letter ${character}`] as const) },
    { label: 'Final forms', direction: 'rtl', characters: [['ך', 'Final kaf'], ['ם', 'Final mem'], ['ן', 'Final nun'], ['ף', 'Final pe'], ['ץ', 'Final tsadi']] },
    { label: 'Vowels / Marks', direction: 'rtl', collapsible: true, characters: [['ְ', 'Sheva'], ['ֱ', 'Hataf segol'], ['ֲ', 'Hataf patah'], ['ֳ', 'Hataf qamats'], ['ִ', 'Hiriq'], ['ֵ', 'Tsere'], ['ֶ', 'Segol'], ['ַ', 'Patah'], ['ָ', 'Qamats'], ['ֹ', 'Holam'], ['ֻ', 'Qubuts'], ['ּ', 'Dagesh or mappiq'], ['ׁ', 'Shin dot'], ['ׂ', 'Sin dot']] }
  ] },
  { ids: ['lxx', 'nt', 'classical_greek','extra_biblical'], label: 'Greek', language: 'grc', sections: [
    { label: 'Alphabet', characters: [...'αβγδεζηθικλμνξοπρστυφχψω'].map(character => [character, `Greek letter ${character}`] as const) },
    { label: 'Final sigma', characters: [['ς', 'Final sigma']] },
    { label: 'Common polytonic forms', characters: [['ἀ', 'Alpha with smooth breathing'], ['ἁ', 'Alpha with rough breathing'], ['ἠ', 'Eta with smooth breathing'], ['ἡ', 'Eta with rough breathing'], ['ἰ', 'Iota with smooth breathing'], ['ἱ', 'Iota with rough breathing'], ['ὀ', 'Omicron with smooth breathing'], ['ὁ', 'Omicron with rough breathing'], ['ὐ', 'Upsilon with smooth breathing'], ['ὑ', 'Upsilon with rough breathing'], ['ὠ', 'Omega with smooth breathing'], ['ὡ', 'Omega with rough breathing']] },
    { label: 'Uppercase', collapsible: true, characters: [...'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ'].map(character => [character, `Greek capital ${character}`] as const) },
    { label: 'Combining diacritics', collapsible: true, characters: [['́', 'Combining acute accent'], ['̀', 'Combining grave accent'], ['͂', 'Combining Greek circumflex'], ['̓', 'Combining smooth breathing'], ['̔', 'Combining rough breathing'], ['̈', 'Combining diaeresis'], ['ͅ', 'Combining iota subscript']] }
  ] },
  { ids: ['ugaritic'], label: 'Ugaritic', sections: [
    { characters: [['ʾ', 'Scholarly aleph'], ['ʿ', 'CUC surface ayin'], ['ʕ', 'CUC morphology ayin'], ['ả', 'DULAT aleph a'], ['ỉ', 'DULAT aleph i'], ['ủ', 'DULAT aleph u'], ['ḥ', 'Dotted h'], ['ḫ', 'ḫ transliteration'], ['ṯ', 'ṯ transliteration'], ['ḏ', 'ḏ transliteration'], ['ṭ', 'Emphatic t'], ['ẓ', 'Emphatic z'], ['ṣ', 'Emphatic s'], ['š', 'Shin'], ['ś', 'Sin'], ['ġ', 'ġ transliteration']] },
    { label: 'Circumflex vowels', characters: [['â', 'Circumflex a'], ['ê', 'Circumflex e'], ['î', 'Circumflex i'], ['û', 'Circumflex u']] }
  ] },
  { ids: ['oracc'], label: 'Akkadian / ORACC', sections: [
    { label: 'Long vowels and consonants', characters: [['ā', 'Long a'], ['ē', 'Long e'], ['ī', 'Long i'], ['ū', 'Long u'], ['š', 'Shin'], ['ṣ', 'Emphatic s'], ['ṭ', 'Emphatic t'], ['ḫ', 'ḫ transliteration'], ['ʾ', 'Aleph']] },
    { label: 'Circumflex vowels', characters: [['â', 'Circumflex a'], ['ê', 'Circumflex e'], ['î', 'Circumflex i'], ['û', 'Circumflex u']] }
  ] },
  { ids: ['hittite'], label: 'Hittite', sections: [
    { label: 'Long vowels', characters: [['ā', 'Long a'], ['ē', 'Long e'], ['ī', 'Long i'], ['ū', 'Long u']] },
    { label: 'Circumflex vowels', characters: [['â', 'Circumflex a'], ['ê', 'Circumflex e'], ['î', 'Circumflex i'], ['û', 'Circumflex u']] },
    { label: 'Corpus transliteration', characters: [['š', 'Shin'], ['ḫ', 'Hittite h'], ['ṣ', 'Emphatic s'], ['ṭ', 'Emphatic t'], ['ʾ', 'Aleph'], ['á', 'Acute a'], ['é', 'Acute e'], ['í', 'Acute i'], ['ú', 'Acute u'], ['à', 'Grave a'], ['è', 'Grave e'], ['ì', 'Grave i'], ['ù', 'Grave u']] }
  ] },
  { ids: ['egyptian'], label: 'Egyptian', sections: [
    { characters: [['ꜣ', 'Egyptian aleph'], ['ꜥ', 'Egyptian ayin'], ['ỉ', 'Egyptological i'], ['ḥ', 'Dotted h'], ['ḫ', 'ḫ transliteration'], ['ẖ', 'ẖ transliteration'], ['š', 'Shin'], ['ḳ', 'Dotted k'], ['ṯ', 'ṯ transliteration'], ['ḏ', 'ḏ transliteration']] }
  ] }
]

export function paletteGroupsForCorpora(activeCorpora: readonly CorpusId[]) {
  return PALETTE_GROUPS.filter(group => group.ids.some(id => activeCorpora.includes(id)))
}

export function insertAtSelection(value: string, character: string, start: number | null, end: number | null) {
  const from = start ?? value.length
  const to = end ?? from
  return { value: `${value.slice(0, from)}${character}${value.slice(to)}`, cursor: from + character.length }
}

function CharacterButtons({ group, section, onInsert }: { group: PaletteGroup; section: PaletteSection; onInsert(character: string): void }) {
  return <div className="character-row" dir={section.direction ?? group.direction ?? 'ltr'} lang={group.language}>
    {section.characters.map(([character, name]) => <button type="button" key={`${name}-${character}`} title={name} aria-label={`Insert ${group.label} ${name} ${character}`} onMouseDown={event => event.preventDefault()} onClick={() => onInsert(character)}>{character}</button>)}
  </div>
}

export function SpecialCharacterPalette({ activeCorpora, onInsert, compact = false, closeSignal=0 }: { activeCorpora: CorpusId[]; onInsert(character: string): void; compact?: boolean; closeSignal?:number }) {
  const [open, setOpen] = useState(false)
  useEffect(()=>setOpen(false),[closeSignal])
  const groups = paletteGroupsForCorpora(activeCorpora)
  if (!groups.length) return null
  return <div className={`character-palette ${compact ? 'compact' : ''}`}>
    <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}>Characters ▾</button>
    {open&&<><div className="character-popover" role="group" aria-label="Special characters">
      {groups.map(group => <section className="character-group" key={group.label} dir={group.direction} lang={group.language}>
        <strong>{group.label}</strong>
        {group.sections.map((section, index) => section.collapsible
          ? <details key={section.label ?? index}><summary>{section.label}</summary><CharacterButtons group={group} section={section} onInsert={onInsert}/></details>
          : <div className="character-section" key={section.label ?? index}>{section.label && <span>{section.label}</span>}<CharacterButtons group={group} section={section} onInsert={onInsert}/></div>)}
      </section>)}
    </div></>}
  </div>
}
