/** BHS/BHSA word IDs explicitly classified as Aramaic in bhs_word_lexemes.
 * The disjoint ranges intentionally exclude every word classified as Hebrew,
 * including Hebrew words in mixed-language chapters. */
export function isBhsAramaicWordId(value:string|number):boolean{
 const id=typeof value==='number'?value:/^\d+$/.test(value)?Number(value):NaN
 return Number.isSafeInteger(id)&&((id>=240076&&id<=240094)||(id>=370602&&id<=375169)||(id>=379668&&id<=380949)||(id>=381147&&id<=381482))
}
