import { BrowserWindow, dialog } from 'electron'
import { randomUUID } from 'node:crypto'
import path from 'node:path'
import { promises as fs } from 'node:fs'
import type { ExportRequest } from '../../shared/types'

async function saveExport(destination: string, content: string | Buffer) {
  const temporary = path.join(path.dirname(destination), `.eduba-${randomUUID()}.tmp`)
  const file = await fs.open(temporary, 'wx', 0o600)
  try {
    try {
      await file.writeFile(content)
      await file.sync()
    } finally {
      await file.close()
    }
    await fs.rename(temporary, destination)
  } finally {
    await fs.unlink(temporary).catch(() => undefined)
  }
}

export async function exportFile(request: ExportRequest): Promise<{ saved: boolean; path?: string }> {
  const extension = request.kind === 'markdown' ? 'md' : request.kind
  const result = await dialog.showSaveDialog({
    defaultPath: request.suggestedName.endsWith(`.${extension}`) ? request.suggestedName : `${request.suggestedName}.${extension}`,
    filters: [{ name: request.kind.toUpperCase(), extensions: [extension] }]
  })
  if (result.canceled || !result.filePath) return { saved: false }
  if (request.kind !== 'pdf') await saveExport(result.filePath, request.content)
  else {
    const win = new BrowserWindow({ show: false, webPreferences: { javascript: false, nodeIntegration: false, contextIsolation: true, sandbox: true } })
    const safe = request.html ?? `<pre>${request.content.replaceAll('&','&amp;').replaceAll('<','&lt;')}</pre>`
    const html = `<!doctype html><meta charset="utf-8"><style>body{font:13px -apple-system,BlinkMacSystemFont,"Noto Sans",sans-serif;padding:32px;color:#17202a}pre{white-space:pre-wrap}table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:5px;vertical-align:top}code{font-family:ui-monospace,monospace}[dir=rtl]{text-align:right}</style><body>${safe}</body>`
    // the hidden window is destroyed even when loading or printing fails
    try {
      await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
      const pdf = await win.webContents.printToPDF({ printBackground: true, pageSize: 'A4' })
      await saveExport(result.filePath, pdf)
    } finally { win.destroy() }
  }
  return { saved: true, path: result.filePath }
}
