import { promises as fs } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { ChatSession, ConversationSummary } from '../../shared/types'

// Eduba-owned Codex conversation history (`<userData>/codex-conversations.json`). Deleting here removes only Eduba's own copy;
// Codex CLI / ChatGPT session files are never touched. Blank conversations are not stored.
export const CONVERSATION_SCHEMA_VERSION = 1
interface StoreFile { schemaVersion: number; activeId: string | null; sessions: ChatSession[] }

export const summarize = (session: ChatSession): ConversationSummary => ({ id: session.id, title: session.title, createdAt: session.createdAt, updatedAt: session.updatedAt, messageCount: session.messages.length })
const validSession = (value: unknown): value is ChatSession => {
  const item = value as Partial<ChatSession> | null
  return Boolean(item) && typeof item!.id === 'string' && item!.id.length > 0 && item!.id.length <= 200 && typeof item!.title === 'string' && Array.isArray(item!.messages) &&
    typeof item!.createdAt === 'string' && typeof item!.updatedAt === 'string'
}

export class ConversationStore {
  private state: StoreFile | null = null
  private pending: Promise<unknown> = Promise.resolve()
  constructor(private readonly filePath: string) {}

  private async load(): Promise<StoreFile> {
    if (this.state) return this.state
    try {
      const parsed = JSON.parse(await fs.readFile(this.filePath, 'utf8')) as Partial<StoreFile>
      const sessions = Array.isArray(parsed.sessions) ? parsed.sessions.filter(validSession) : []
      this.state = { schemaVersion: CONVERSATION_SCHEMA_VERSION, activeId: typeof parsed.activeId === 'string' && sessions.some(item => item.id === parsed.activeId) ? parsed.activeId : null, sessions }
    } catch (error) {
      // A missing file is the normal first run. An unreadable/corrupt file is preserved next to the original, never overwritten silently.
      if ((error as NodeJS.ErrnoException)?.code !== 'ENOENT') await fs.rename(this.filePath, `${this.filePath}.corrupt-${Date.now()}`).catch(() => undefined)
      this.state = { schemaVersion: CONVERSATION_SCHEMA_VERSION, activeId: null, sessions: [] }
    }
    return this.state
  }
  private write<T>(mutate: (state: StoreFile) => T): Promise<T> {
    const operation = this.pending.catch(() => undefined).then(async () => {
      const state = await this.load(), result = mutate(state)
      await fs.mkdir(path.dirname(this.filePath), { recursive: true })
      const temporary = `${this.filePath}.${randomUUID()}.tmp`
      try {
        const file = await fs.open(temporary, 'wx', 0o600)
        try { await file.writeFile(JSON.stringify(state)); await file.sync() } finally { await file.close() }
        await fs.rename(temporary, this.filePath)
      } finally { await fs.unlink(temporary).catch(() => undefined) }
      return result
    })
    this.pending = operation
    return operation
  }
  private sorted(state: StoreFile) { return state.sessions.map(summarize).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) }

  async list(): Promise<ConversationSummary[]> { await this.pending.catch(() => undefined); return this.sorted(await this.load()) }
  async get(id: string): Promise<ChatSession | null> { await this.pending.catch(() => undefined); const found = (await this.load()).sessions.find(item => item.id === id); return found ? structuredClone(found) : null }
  async activeId(): Promise<string | null> { await this.pending.catch(() => undefined); return (await this.load()).activeId }
  async save(session: ChatSession): Promise<ConversationSummary[]> {
    if (!validSession(session)) throw new Error('Invalid conversation')
    if (!session.messages.length) return this.list()
    const snapshot = structuredClone(session)
    return this.write(state => { const index = state.sessions.findIndex(item => item.id === snapshot.id); if (index < 0) state.sessions.push(snapshot); else state.sessions[index] = snapshot; return this.sorted(state) })
  }
  async remove(id: string): Promise<ConversationSummary[]> {
    return this.write(state => { state.sessions = state.sessions.filter(item => item.id !== id); if (state.activeId === id) state.activeId = null; return this.sorted(state) })
  }
  async setActiveId(id: string | null): Promise<void> {
    await this.write(state => { state.activeId = id !== null && state.sessions.some(item => item.id === id) ? id : null })
  }
}
