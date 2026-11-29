import {oraccPackageLabel} from '../../shared/oraccProjectNames'
import type { OraccInventory } from '../../shared/types'
import { runReadonlyQuery } from './readonlyExecutor'

const LANGUAGE_LABELS:Record<string,string>={akk:'Akkadian',sux:'Sumerian',arc:'Aramaic',uga:'Ugaritic',grc:'Greek',hit:'Hittite','akk-x-oldbab':'Old Babylonian Akkadian','akk-x-midbab':'Middle Babylonian Akkadian','akk-x-midass':'Middle Assyrian Akkadian','akk-x-stdbab':'Standard Babylonian Akkadian','akk-x-neoass':'Neo-Assyrian Akkadian','akk-x-neobab':'Neo-Babylonian Akkadian','akk-x-oldakk':'Old Akkadian','akk-x-oldass':'Old Assyrian Akkadian','sux-x-emesal':'Emesal Sumerian'}
const humanize=(code:string)=>LANGUAGE_LABELS[code]??code

export async function loadOraccInventory(dbPath:string):Promise<OraccInventory>{
  const [projects,languages,periods]=await Promise.all([
    runReadonlyQuery(dbPath,{corpusId:'oracc',sql:'SELECT id, project, subproject, COALESCE(project_name, project) AS label FROM projects ORDER BY project, subproject',maxRows:500,timeoutMs:45_000}),
    runReadonlyQuery(dbPath,{corpusId:'oracc',sql:"SELECT DISTINCT language_code AS code FROM words WHERE language_code IS NOT NULL AND language_code <> '' ORDER BY language_code",maxRows:500,timeoutMs:45_000}),
    runReadonlyQuery(dbPath,{corpusId:'oracc',sql:"SELECT DISTINCT period FROM texts WHERE period IS NOT NULL AND period <> '' ORDER BY period",maxRows:500,timeoutMs:45_000})
  ])
  return {projects:projects.rows.map(row=>({id:Number(row.id),project:String(row.project),subproject:row.subproject?String(row.subproject):undefined,label:oraccPackageLabel(row.project,row.subproject,row.label)})),languageCodes:languages.rows.map(row=>({code:String(row.code),label:humanize(String(row.code))})),periods:periods.rows.map(row=>String(row.period))}
}
