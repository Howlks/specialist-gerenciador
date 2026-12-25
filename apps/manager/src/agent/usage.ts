// Usage of skills, plugins, connectors and agents, read from the local Claude Code history (~/.claude/projects).
// Nothing leaves the computer. Reads only what was added since the last time.
import { closeSync, openSync, readSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { UsageTotals } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { readJson, writeJson } from './files.ts'

const CHUNK = 4 * 1024 * 1024
const KEEP_DAYS = 400

/** Local day in the format 2026-11-01. */
export const dayOf = (iso: string | number | undefined): string | null => {
  const d = new Date(iso ?? '')
  if (Number.isNaN(d.getTime())) return null
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

interface Line {
  type?: string
  timestamp?: string
  cwd?: unknown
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
      // Plugin connector: "plugin_<plugin>_<server>". Both names may have "_": the key keeps everything, and the window matches through the inventory.
      keys.push(server.startsWith('plugin_') ? 'plugin:' + server.slice(7) : 'mcp:' + server)
    }
  }
  return keys
}

/** One history line becomes zero or more "tipo:nome" events, with the folder the session ran in when the line has it. */
export function eventsFromLine(line: string): { day: string; keys: string[]; cwd?: string } | null {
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
  const cwd = typeof o.cwd === 'string' && o.cwd ? o.cwd : undefined
  // A call to a built-in tool counts nothing, but still says where the session ran (R23: the hooks tab reads that folder).
  if (!keys.length) return cwd ? { day, keys, cwd } : null
  return cwd ? { day, keys, cwd } : { day, keys }
}

const HEAD = 256 * 1024

/** The folder of a transcript read before the index kept it (usage.md R23): the first `cwd` in its first 256 KB, or '' (looked, none). */
export function headCwd(path: string): string {
  let fd: number | null = null
  try {
    fd = openSync(path, 'r')
    const buf = Buffer.alloc(HEAD)
    const n = readSync(fd, buf, 0, HEAD, 0)
    const m = /"cwd"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(buf.toString('utf8', 0, n))
    const cwd = m ? (JSON.parse(m[1]!) as unknown) : null
    return typeof cwd === 'string' ? cwd : ''
  } catch {
    return ''
  } finally {
    if (fd !== null) closeSync(fd)
  }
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
  /** The folder the session ran in ('' when the file has none); absent in a record from before it (usage.md R23). */
  cwd?: string
}
interface UsageDb {
  version: number
  files: Record<string, FileRecord>
  updatedAt?: string
}

// Reads only the new bytes of a file and adds the events to rec.days. Cuts at the "\n" bytes, which are never inside a multi-byte character, and keeps the rest in bytes.
function readNew(path: string, rec: FileRecord, size: number) {
  const fd = openSync(path, 'r')
  const buf = Buffer.alloc(CHUNK)
  let pos = rec.offset
  let rest = Buffer.alloc(0)
  try {
    while (pos < size) {
      const n = readSync(fd, buf, 0, Math.min(CHUNK, size - pos), pos)
      if (n <= 0) break
      pos += n
      const data = Buffer.concat([rest, buf.subarray(0, n)])
      const end = data.lastIndexOf(10)
      rest = data.subarray(end + 1)
      for (const line of end < 0 ? [] : data.toString('utf8', 0, end).split('\n')) {
        const ev = eventsFromLine(line)
        if (!ev) continue
        if (ev.cwd && !rec.cwd) rec.cwd = ev.cwd
        if (!ev.keys.length) continue
        const d = (rec.days[ev.day] ||= {})
        for (const k of ev.keys) d[k] = (d[k] || 0) + 1
      }
    }
  } finally {
    closeSync(fd)
  }
  rec.offset = pos - rest.length
}

/** Index version 2: a plugin connector key keeps `<plugin>_<server>` whole. */
const VERSION = 2

/**
 * Only an index of this version is used. Any other (an older version's, a hand edit, a cut file) starts empty: every
 * transcript that still exists is read again from the start, and a deleted one is not counted any more.
 */
function usable(data: unknown): UsageDb {
  const d = data as Partial<UsageDb> | null
  return d?.version === VERSION && d.files && typeof d.files === 'object' && !Array.isArray(d.files) ? (d as UsageDb) : { version: VERSION, files: {} }
}

export function createUsage(ctx: Pick<Ctx, 'projectsDir' | 'usageFile'>) {
  let db: UsageDb | null = null
  const load = (): UsageDb => (db ||= usable(readJson<unknown>(ctx.usageFile, null)))

  /** Updates the index. onProgress receives {done, total}. */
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
          // file disappeared in the middle of the read: tries next time
        }
      }
      // Only the folder of a transcript that called an agent is of use (R23), so the others are not opened again.
      if (rec.cwd === undefined && callsAgent(rec)) rec.cwd = headCwd(path)
      rec.seen = now
      onProgress({ done: ++done, total: files.length })
    }
    const cutoff = dayOf(now - KEEP_DAYS * 864e5) || ''
    for (const rec of Object.values(data.files)) for (const d of Object.keys(rec.days)) if (d < cutoff) delete rec.days[d]
    // A deleted transcript (Claude Code deletes the old ones) stays while it has usage days; with none, it leaves the index.
    const seen = new Set(files)
    for (const [path, rec] of Object.entries(data.files)) if (!seen.has(path) && !Object.keys(rec.days).length) delete data.files[path]
    data.updatedAt = new Date(now).toISOString()
    try {
      writeJson(ctx.usageFile, data)
    } catch {
      // without saving the index: reads everything again next time
    }
    return data
  }

  /** Sums per key over the last "days" days. Also keeps the last day of use. */
  function totals(days = 30, now = Date.now()): UsageTotals {
    const data = load()
    const from = dayOf(now - (days - 1) * 864e5) || ''
    const count: Record<string, number> = {}
    const last: Record<string, string> = {}
    const perDay: Record<string, number> = {}
    // The projects: the first folder under `projects`, as Claude Code writes it (system-tips.md R10).
    const active = new Set<string>()
    const perFolder: Record<string, Record<string, number>> = {}
    const folderNames: Record<string, string> = {}
    for (const [path, rec] of Object.entries(data.files)) {
      const folder = relative(ctx.projectsDir, path).split(/[\\/]/)[0] || ''
      const name = rec.cwd?.split(/[\\/]/).filter(Boolean).at(-1)
      if (name) folderNames[folder] ||= name
      for (const [day, keys] of Object.entries(rec.days)) {
        for (const [k, n] of Object.entries(keys)) {
          if (!last[k] || day > last[k]) last[k] = day
          if (day < from) continue
          count[k] = (count[k] || 0) + n
          active.add(folder)
          const by = (perFolder[k] ||= {})
          by[folder] = (by[folder] || 0) + n
          perDay[day] = (perDay[day] || 0) + n
        }
      }
    }
    return { days, from, count, last, perDay, updatedAt: data.updatedAt || null, files: Object.keys(data.files).length, folders: active.size, perFolder, folderNames }
  }

  /** The folders where each agent was called, by name without `agent:`, over the whole index (usage.md R23). Stays in the agent. */
  function agentFolders(): Record<string, string[]> {
    const out: Record<string, Set<string>> = {}
    for (const rec of Object.values(load().files)) {
      if (!rec.cwd) continue
      for (const keys of Object.values(rec.days)) for (const k of Object.keys(keys)) if (k.startsWith('agent:')) (out[k.slice(6)] ||= new Set()).add(rec.cwd)
    }
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v]]))
  }

  /**
   * Every folder a transcript of the index ran in (usage.md R23), once each (on Windows, whatever the case): the projects
   * whose Claude Code settings the "Hooks e permissões" tab reads (hooks-and-permissions.md R1). Stays in the agent.
   */
  function projectFolders(): string[] {
    const out = new Map<string, string>()
    for (const rec of Object.values(load().files)) {
      if (!rec.cwd) continue
      const key = process.platform === 'win32' ? rec.cwd.toLowerCase() : rec.cwd
      if (!out.has(key)) out.set(key, rec.cwd)
    }
    return [...out.values()]
  }

  return { refresh, totals, agentFolders, projectFolders }
}

const callsAgent = (rec: FileRecord) => Object.values(rec.days).some((keys) => Object.keys(keys).some((k) => k.startsWith('agent:')))
// The usage of each installed thing (the keys of each plugin, skill and connector) is `usageOf`, in the window: a single rule.
