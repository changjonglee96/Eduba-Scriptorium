/** Search representation only: preserve shin/sin lexical distinctions. */
export function hebrewLemmaSearchKey(value: string): string {
  return [...value.normalize('NFD')]
    .filter(char => !/\p{M}/u.test(char) || char === '\u05c1' || char === '\u05c2')
    .join('').normalize('NFC')
}

/** Surface identity: accent-insensitive and dagesh-insensitive, but vowel-sensitive. */
export function hebrewVocalizedFormKey(value:string):string{
  return value.normalize('NFD').replace(/[\u0591-\u05af\u05bd\u05bc\u05be\u05c3]/gu,'').normalize('NFC').trim()
}
