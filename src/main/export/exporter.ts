import { BrowserWindow, dialog } from 'electron'
import { promises as fs } from 'node:fs'
import type { ExportRequest } from '../../shared/types'

export async function exportFile(request: ExportRequest): Promise<{ saved: boolean; path?: string }> {
  const extension = request.kind === 'markdown' ? 'md' : request.kind
  const result = await dialog.showSaveDialog({
    defaultPath: request.suggestedName.endsWith(`.${extension}`) ? request.suggestedName : `${request.suggestedName}.${extension}`,
    filters: [{ name: request.kind.toUpperCase(), extensions: [extension] }]
  })
  if (result.canceled || !result.filePath) return { saved: false }
  if (request.kind !== 'pdf') await fs.writeFile(result.filePath, request.content, 'utf8')
  else {
    const win = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true } })
    const safe = request.html ?? `<pre>${request.content.replaceAll('&','&amp;').replaceAll('<','&lt;')}</pre>`
    const html = `<!doctype html><meta charset="utf-8"><style>body{font:13px -apple-system,BlinkMacSystemFont,"Noto Sans",sans-serif;padding:32px;color:#17202a}pre{white-space:pre-wrap}table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:5px;vertical-align:top}code{font-family:ui-monospace,monospace}[dir=rtl]{text-align:right}</style><body>${safe}</body>`
    // the hidden window is destroyed even when loading or printing fails
    try {
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
      const pdf = await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' })
      await fs.writeFile(result.filePath, pdf)
    } finally { win.destroy() }
  }
  return { saved: true, path: result.filePath }
}
