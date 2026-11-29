import {findResearchFile} from './researchFile'

export const cairoTranslationDatabasePath=(root:string|null|undefined)=>
  findResearchFile(root,'pgp_translation.sqlite',[['Cairo Geniza','pgp_translation.sqlite'],['Translation','pgp_translation.sqlite']])
