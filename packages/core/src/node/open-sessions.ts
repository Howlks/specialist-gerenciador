// The Claude Code sessions whose prompt cache is still warm (manager/cache-cost-warning.md): a change of skills, profile
// or instructions makes each of them read the whole conversation again, once. Reads the end of the history files Claude
// Code writes, sends nothing and gives back no path, no session id and no message text.
import { closeSync, fstatSync, openSync, readSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const HOUR = 3_600_000
const FIVE_MINUTES = 300_000
/** How much of the end of a history is read. */
const TAIL = 256 * 1024
const LISTED = 5

export interface OpenSessionsResult {
  count: number
  tokens: number
  sessions: { project: string | null; tokens: number; expires: string }[]
}

const number = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

/** The last 256 KiB of a file, without the first line when it was cut. */
function tail(file: string): string {
  // Read only: it never creates the file. The mode is there for the code scan, which takes any open for a creation.
  const fd = openSync(file, 'r', 0o600)
  try {
    const { size } = fstatSync(fd)
    const start = Math.max(0, size - TAIL)
    const buffer = Buffer.alloc(size - start)
    let read = 0
    while (read < buffer.length) {
      const n = readSync(fd, buffer, read, buffer.length - read, start + read)
      if (!n) break
      read += n
    }
    const text = buffer.toString('utf8', 0, read)
    return start ? text.slice(text.indexOf('\n') + 1) : text
  } finally {
    closeSync(fd)
  }
}

/** The last answer of the main conversation that carries its token counts, or null. */
function lastAnswer(text: string): { at: number; tokens: number; ttl: number; project: string | null } | null {
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i]!.includes('"assistant"')) continue
    let o: { type?: unknown; isSidechain?: unknown; timestamp?: unknown; cwd?: unknown; message?: { usage?: Record<string, unknown> } }
    try {
      o = JSON.parse(lines[i]!)
    } catch {
      continue
    }
    const usage = o?.message?.usage
    if (o?.type !== 'assistant' || o.isSidechain === true || !usage || typeof usage !== 'object') continue
    const at = Date.parse(String(o.timestamp))
    if (Number.isNaN(at)) return null
    const long = number((usage.cache_creation as Record<string, unknown> | undefined)?.ephemeral_1h_input_tokens) > 0
    const cwd = typeof o.cwd === 'string' ? o.cwd.split(/[\\/]/).filter(Boolean).at(-1) : null
    return {
      at,
      tokens: number(usage.input_tokens) + number(usage.cache_creation_input_tokens) + number(usage.cache_read_input_tokens),
      ttl: long ? HOUR : FIVE_MINUTES,
      project: cwd || null,
    }
  }
  return null
}

/** The warm sessions, the largest first; an unreadable folder or file counts as none. */
export function openSessions({ claudeDir, now = Date.now() }: { claudeDir: string; now?: number }): OpenSessionsResult {
  const projects = join(claudeDir, 'projects')
  const found: OpenSessionsResult['sessions'] = []
  const list = (dir: string) => {
    try {
      return readdirSync(dir, { withFileTypes: true })
    } catch {
      return []
    }
  }
  for (const folder of list(projects)) {
    if (!folder.isDirectory()) continue
    for (const f of list(join(projects, folder.name))) {
      if (!f.isFile() || !f.name.endsWith('.jsonl')) continue
      const file = join(projects, folder.name, f.name)
      try {
        // Not written in the last hour: no cache lasts that long, so the file is not even opened.
        if (now - statSync(file).mtimeMs > HOUR) continue
        const last = lastAnswer(tail(file))
        if (!last || !last.tokens || now - last.at > last.ttl) continue
        found.push({ project: last.project, tokens: last.tokens, expires: new Date(last.at + last.ttl).toISOString() })
      } catch {
        // a history that cannot be read is not counted
      }
    }
  }
  found.sort((a, b) => b.tokens - a.tokens)
  return { count: found.length, tokens: found.reduce((n, s) => n + s.tokens, 0), sessions: found.slice(0, LISTED) }
}
