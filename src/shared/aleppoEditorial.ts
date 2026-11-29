/** MAM §2.3.12 adds ḥolem to יהוה for reading convenience. Preserve a dot only when the apparatus explicitly attests it in Aleppo. */
export function hasManuscriptTetragrammatonHolam(original:string):boolean{
  return /בכתב[־-]היד נכתבה נקודת חולם בשם הוי["״]ה/u.test(original)||/א!.*בתוספת של נקודת חולם/u.test(original)
}
export function aleppoManuscriptReading(reading:string,retainHolam=false):string{
  if(retainHolam||!/[ֹֺ]/u.test(reading)||!reading.includes('י'))return reading
  return reading.replace(/י\p{M}*ה\p{M}*ו\p{M}*ה/gu,name=>name.replace(/ה(\p{M}*)/u,(_all,marks:string)=>'ה'+marks.replace(/[ֹֺ]/gu,'')))
}
/** Only the editorial dot is ignored: accents, meteg, consonants, other vowels and boundaries remain significant. */
export function isEditorialTetragrammatonHolamOnly(aleppo:string|null|undefined,leningrad:string|null|undefined,original=''):boolean{
  if(!aleppo||!leningrad||hasManuscriptTetragrammatonHolam(original))return false
  if(!/[ֹֺ]/u.test(aleppo)||!/י\p{M}*ה\p{M}*ו\p{M}*ה/u.test(aleppo))return false
  const a=aleppo.normalize('NFD'),b=leningrad.normalize('NFD')
  const manuscript=aleppoManuscriptReading(a)
  return manuscript!==a&&manuscript===b
}
