import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {execFileSync} from 'node:child_process'
if(process.platform!=='darwin')process.exit(0)
const root=path.resolve(import.meta.dirname,'..'),source=path.join(root,'native/reader-scroll/reader_scroll.mm')
const output=path.join(root,'resources/native',`reader-scroll-darwin-${process.arch}.node`)
const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8'))
const candidates=[path.join(os.homedir(),'.electron-gyp',pkg.devDependencies.electron,'include/node'),path.resolve(path.dirname(process.execPath),'../include/node'),'/opt/homebrew/include/node','/usr/local/include/node']
const headers=candidates.find(folder=>fs.existsSync(path.join(folder,'node_api.h')))
if(!headers)throw Error('Node-API headers not found; install Node development headers or run electron-builder install-app-deps')
if(fs.existsSync(output)&&fs.statSync(output).mtimeMs>=Math.max(fs.statSync(source).mtimeMs,fs.statSync(import.meta.filename).mtimeMs))process.exit(0)
fs.mkdirSync(path.dirname(output),{recursive:true})
const temporary=output+'.tmp'
try{
 execFileSync('xcrun',['clang++','-std=c++17','-fobjc-arc','-fblocks','-bundle','-undefined','dynamic_lookup','-DNAPI_VERSION=8','-DNODE_GYP_MODULE_NAME=reader_scroll','-I',headers,'-framework','Cocoa','-arch',process.arch==='x64'?'x86_64':process.arch,'-mmacosx-version-min='+ (process.arch==='arm64'?'11.0':'10.15'),source,'-o',temporary],{stdio:'inherit'})
 fs.renameSync(temporary,output)
}catch(error){fs.rmSync(temporary,{force:true});throw error}
