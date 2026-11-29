import fs from 'node:fs'
import path from 'node:path'
import { describe,expect,it } from 'vitest'
import { CURRENT_USER_DATA_NAME,LEGACY_USER_DATA_NAME } from '../src/main/settings/userDataMigration'

const packageJson=JSON.parse(fs.readFileSync(path.resolve('package.json'),'utf8'))
describe('stable manual-update identity',()=>{
it('pins product, bundle identity and current package version',()=>{expect(packageJson.productName).toBe('Eduba Scriptorium');expect(packageJson.build.productName).toBe('Eduba Scriptorium');expect(packageJson.build.appId).toBe('com.changjonglee.ancientcorpuslibrary');expect(packageJson.version).toBe('2.3.4');expect(packageJson.build.dmg.artifactName).toContain('${version}');expect(packageJson.build.dmg.contents.some((item:any)=>item.path==='/Applications')).toBe(true)})
  it('uses a new canonical profile name with an explicit legacy migration source',()=>{expect(CURRENT_USER_DATA_NAME).toBe('Ancient Corpus Library');expect(LEGACY_USER_DATA_NAME).toBe('Ancient Sources')})
  it('does not include any automatic updater',()=>{const dependencies={...packageJson.dependencies,...packageJson.devDependencies};expect(dependencies['electron-updater']).toBeUndefined();expect(JSON.stringify(packageJson)).not.toMatch(/autoUpdater|electron-updater/)})
})
