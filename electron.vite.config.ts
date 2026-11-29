import {execFileSync} from 'node:child_process'
import path from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin(),{name:'native-reader-scroll',buildStart(){execFileSync(process.execPath,[path.resolve('scripts/build-native-reader-scroll.mjs')],{stdio:'inherit'})}}],
    build: {
      rollupOptions: {
        input: { index: 'src/main/main.ts', queryWorker: 'src/main/database/queryWorker.ts' },
        external: ['better-sqlite3'],
        output: { entryFileNames: '[name].js' }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: { rollupOptions: { input: { index: 'src/preload/preload.ts' }, output: { format: 'cjs', entryFileNames: '[name].cjs' } } }
  },
  renderer: {
    root: 'src/renderer',
    plugins: [react()],
    build: { rollupOptions: { input: 'src/renderer/index.html' } }
  }
})
