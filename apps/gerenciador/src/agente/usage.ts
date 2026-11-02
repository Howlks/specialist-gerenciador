// Uso das skills, plugins, conectores e agentes, lido do histórico local do Claude Code (~/.claude/projects).
// Nada sai do computador. Lê só o que foi acrescentado desde a última vez.
import { closeSync, openSync, readSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { Entry, UsageTotals } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { readJson, writeJson } from './files.ts'

const CHUNK = 4 * 1024 * 1024
const KEEP_DAYS = 400

/** Dia local no formato 2026-11-01. */
export const dayOf = (iso: string | number | undefined): string | null => {
  const d = new Date(iso ?? '')
  if (Number.isNaN(d.getTime())) return null
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

interface Line {
  type?: string
  timestamp?: string
  message?: { content?: unknown }
}
interface ToolUse {
  type?: string
  name?: unknown
  input?: { skill?: unknown; subagent_type?: unknown }
  text?: string
}

function toolKeys(content: ToolUse[]): string[] {
  const keys: string[] = []
  for (const c of content) {
    if (!c || c.type !== 'tool_use' || typeof c.name !== 'string') continue
    if (c.name === 'Skill' && c.input?.skill) keys.push('skill:' + String(c.input.skill).replace(/^\//, ''))
    else if ((c.name === 'Task' || c.name === 'Agent') && c.input?.subagent_type) keys.push('agent:' + c.input.subagent_type)
    else if (c.name.startsWith('mcp__')) {
      const server = c.name.slice(5).split('__')[0] || ''
      const plug = /^plugin_([^_]+(?:-[^_]+)*)_/.exec(server)
      keys.push(plug ? 'plugin:' + plug[1] : 'mcp:' + server)
    }
  }
  return keys
}

/** Uma linha do histórico vira zero ou mais eventos "tipo:nome". */
export function eventsFromLine(line: string): { day: string; keys: string[] } | null {
  if (!line.includes('"tool_use"') && !line.includes('<command-name>')) return null
  let o: Line
  try {
    o = JSON.parse(line)
  } catch {
    return null
  }
  const day = dayOf(o.timestamp)
  if (!day) return null
  const content = o.message?.content
  let keys: string[] = []
  if (o.type === 'assistant' && Array.isArray(content)) keys = toolKeys(content as ToolUse[])
  else if (o.type === 'user') {
    const text = typeof content === 'string' ? content : Array.isArray(content) ? (content as (string | ToolUse)[]).map((c) => (typeof c === 'string' ? c : c?.text || '')).join(' ') : ''
    const m = /<command-name>\/?([^<\s]+)<\/command-name>/.exec(text)
    if (m) keys = ['cmd:' + m[1]]
  }
  return keys.length ? { day, keys } : null
}

function listTranscripts(dir: string, depth = 0, out: string[] = []): string[] {
  let items
  try {
    items = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const d of items) {
    const full = join(dir, d.name)
    if (d.isDirectory() && depth < 4) listTranscripts(full, depth + 1, out)
    else if (d.isFile() && d.name.endsWith('.jsonl')) out.push(full)
  }
  return out
}

interface FileRecord {
  offset: number
  days: Record<string, Record<string, number>>
  seen?: number
}
interface UsageDb {
  versao: number
  files: Record<string, FileRecord>
  updatedAt?: string
}

// Lê só os bytes novos de um arquivo e soma os eventos em rec.days.
function readNew(path: string, rec: FileRecord, size: number) {
  const fd = openSync(path, 'r')
  const buf = Buffer.alloc(CHUNK)
  let pos = rec.offset
  let rest = ''
  try {
    while (pos < size) {
      const n = readSync(fd, buf, 0, Math.min(CHUNK, size - pos), pos)
      if (n <= 0) break
      pos += n
      const lines = (rest + buf.toString('utf8', 0, n)).split('\n')
      rest = lines.pop() || ''
      for (const line of lines) {
        const ev = eventsFromLine(line)
        if (!ev) continue
        const d = (rec.days[ev.day] ||= {})
        for (const k of ev.keys) d[k] = (d[k] || 0) + 1
      }
    }
  } finally {
    closeSync(fd)
  }
  rec.offset = pos - Buffer.byteLength(rest, 'utf8')
}

export function createUsage(ctx: Pick<Ctx, 'projectsDir' | 'usageFile'>) {
  let db: UsageDb | null = null
  const load = (): UsageDb => (db ||= readJson<UsageDb | null>(ctx.usageFile, null) || { versao: 1, files: {} })

  /** Atualiza o índice. onProgress recebe {done, total}. */
  function refresh({ onProgress = () => {}, now = Date.now() }: { onProgress?: (p: { done: number; total: number }) => void; now?: number } = {}) {
    const data = load()
    const files = listTranscripts(ctx.projectsDir)
    let done = 0
    for (const path of files) {
      let st
      try {
        st = statSync(path)
      } catch {
        continue
      }
      let rec = data.files[path]
      if (!rec || st.size < rec.offset) rec = data.files[path] = { offset: 0, days: {} }
      if (st.size > rec.offset) {
        try {
          readNew(path, rec, st.size)
        } catch {
          // arquivo sumiu no meio da leitura: tenta na próxima
        }
      }
      rec.seen = now
      onProgress({ done: ++done, total: files.length })
    }
    const cutoff = dayOf(now - KEEP_DAYS * 864e5) || ''
    for (const rec of Object.values(data.files)) for (const d of Object.keys(rec.days)) if (d < cutoff) delete rec.days[d]
    data.updatedAt = new Date(now).toISOString()
    try {
      writeJson(ctx.usageFile, data)
    } catch {
      // sem gravar o índice: lê tudo de novo na próxima
    }
    return data
  }

  /** Soma por chave nos últimos "days" dias. Também guarda o último dia de uso. */
  function totals(days = 30, now = Date.now()): UsageTotals {
    const data = load()
    const from = dayOf(now - (days - 1) * 864e5) || ''
    const count: Record<string, number> = {}
    const last: Record<string, string> = {}
    const perDay: Record<string, number> = {}
    for (const rec of Object.values(data.files)) {
      for (const [day, keys] of Object.entries(rec.days)) {
        for (const [k, n] of Object.entries(keys)) {
          if (!last[k] || day > last[k]) last[k] = day
          if (day < from) continue
          count[k] = (count[k] || 0) + n
          perDay[day] = (perDay[day] || 0) + n
        }
      }
    }
    return { days, from, count, last, perDay, updatedAt: data.updatedAt || null, files: Object.keys(data.files).length }
  }

  return { refresh, totals }
}

/** Liga as chaves de uso às coisas instaladas. Um plugin conta pelas skills, comandos, agentes e conectores dele. */
export function usageForEntry(e: Pick<Entry, 'source' | 'id' | 'kind' | 'inventory'>, t: UsageTotals): { uses: number; last: string | null } | null {
  const keys = new Set<string>()
  if (e.source === 'plugin') {
    const name = e.id.split('@')[0]
    const inv = e.inventory
    if (e.kind === 'mod' || !inv || !(inv.skills.length || inv.commands.length || inv.agents.length || inv.mcp.length)) return null
    for (const k of Object.keys(t.count).concat(Object.keys(t.last))) {
      if (k.startsWith('skill:' + name + ':') || k.startsWith('cmd:' + name + ':') || k.startsWith('agent:' + name + ':') || k === 'plugin:' + name) keys.add(k)
    }
    for (const s of inv.skills) keys.add('skill:' + s)
    for (const c of inv.commands) keys.add('cmd:' + c)
    for (const a of inv.agents) keys.add('agent:' + a)
  } else if (e.source === 'skill') {
    keys.add('skill:' + e.id)
    keys.add('cmd:' + e.id)
  } else if (e.source === 'mcp') keys.add('mcp:' + e.id)
  let uses = 0
  let last: string | null = null
  for (const k of keys) {
    uses += t.count[k] || 0
    const l = t.last[k]
    if (l && (!last || l > last)) last = l
  }
  return { uses, last }
}
