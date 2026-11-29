import type {DocumentReaderUnit,UiLanguage,TranslationVisibility} from '../../../shared/types'

/** Share Reader visibility/typography without attributing Eduba translations to KRV/WEB. */
export function SupplementaryTranslations({unit,witness,language,visible,showKoreanInEnglishUi}:{unit:DocumentReaderUnit;witness?:'lxx'|'dss';language:UiLanguage;visible:TranslationVisibility;showKoreanInEnglishUi:boolean}){
  const translations=witness?unit.supplementaryWitnessTranslations?.[witness]:unit.supplementary?.translations
  if(!translations)return null
  return <>
    {(language==='ko'||showKoreanInEnglishUi)&&visible.KRV&&translations.ko&&<p className="parallel-translation parallel-korean" dir="ltr" lang="ko" data-annotation-unit={String(unit.id)} data-annotation-layer="translation" data-annotation-edition={`Eduba ${witness?witness.toUpperCase()+' ':''}Korean`}>{translations.ko}</p>}
    {visible.WEB&&translations.en&&<p className="parallel-translation parallel-english" dir="ltr" lang="en" data-annotation-unit={String(unit.id)} data-annotation-layer="translation" data-annotation-edition={`Eduba ${witness?witness.toUpperCase()+' ':''}English`}>{translations.en}</p>}
  </>
}
