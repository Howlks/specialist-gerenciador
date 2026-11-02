// Uso das skills, plugins, conectores e agentes, lido do histórico local do Claude Code (~/.claude/projects).
// Nada sai do computador. Lê só o que foi acrescentado desde a última vez.
import { openSync, readSync, closeSync, statSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, writeJson } from './files.mjs'

const CHUNK = 4 * 1024 * 1024
const KEEP_DAYS = 400

// Dia local no formato 2026-11-01.
export const dayOf = (iso) => {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Uma linha do histórico vira zero ou mais eventos "tipo:nome".
export function eventsFromLine(line) {
  if (!line.includes('"tool_use"') && !line.includes('<command-name>')) return null
  let o
  try {
    o = JSON.parse(line)
  } catch {
    return null
  }
  const day = dayOf(o.timestamp)
  if (!day) return null
  const keys = []
  const content = o.message?.content
  if (o.type === 'assistant' && Array.isArray(content)) {
    for (const c of content) {
      if (!c || c.type !== 'tool_use' || typeof c.name !== 'string') continue
      if (c.name === 'Skill' && c.input?.skill) keys.push('skill:' + String(c.input.skill).replace(/^\//, ''))
      else if ((c.name === 'Task' || c.name === 'Agent') && c.input?.subagent_type) keys.push('agent:' + c.input.subagent_type)
      else if (c.name.startsWith('mcp__')) {
        const server = c.name.slice(5).split('__')[0]
        const plug = /^plugin_([^_]+(?:-[^_]+)*)_/.exec(server)
        keys.push(plug ? 'plugin:' + plug[1] : 'mcp:' + server)
      }
    }
  } else if (o.type === 'user') {
    const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map((c) => (typeof c === 'string' ? c : c?.text || '')).join(' ') : ''
    const m = /<command-name>\/?([^<\s]+)<\/command-name>/.exec(text)
    if (m) keys.push('cmd:' + m[1])
  }
  return keys.length ? { day, keys } : null
}

function listTranscripts(dir, depth = 0, out = []) {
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

// Lê só os bytes novos de um arquivo e soma os eventos em file.days.
function readNew(path, rec, size) {
  const fd = openSync(path, 'r')
  const buf = Buffer.alloc(CHUNK)
  let pos = rec.offset
  let rest = ''
  try {
    while (pos < size) {
      const n = readSync(fd, buf, 0, Math.min(CHUNK, size - pos), pos)
      if (n <= 0) break
      pos += n
      const text = rest + buf.toString('utf8', 0, n)
      const lines = text.split('\n')
      rest = lines.pop()
      for (const line of lines) {
        const ev = eventsFromLine(line)
        if (!ev) continue
        const d = (rec.days[ev.day] = rec.days[ev.day] || {})
        for (const k of ev.keys) d[k] = (d[k] || 0) + 1
      }
    }
  } finally {
    closeSync(fd)
  }
  rec.offset = pos - Buffer.byteLength(rest, 'utf8')
}

export function createUsage(ctx) {
  let db = null
  const load = () => (db = db || readJson(ctx.usageFile, null) || { versao: 1, files: {} })

  // Atualiza o índice. onProgress recebe {done, total}.
  function refresh({ onProgress = () => {}, now = Date.now() } = {}) {
    load()
    const files = listTranscripts(ctx.projectsDir)
    let done = 0
    for (const path of files) {
      let st
      try {
        st = statSync(path)
      } catch {
        continue
      }
      let rec = db.files[path]
      if (!rec || st.size < rec.offset) rec = db.files[path] = { offset: 0, days: {} }
      if (st.size > rec.offset) {
        try {
          readNew(path, rec, st.size)
        } catch {}
      }
      rec.seen = now
      onProgress({ done: ++done, total: files.length })
    }
    const cutoff = dayOf(new Date(now - KEEP_DAYS * 864e5).toISOString())
    for (const rec of Object.values(db.files)) for (const d of Object.keys(rec.days)) if (d < cutoff) delete rec.days[d]
    db.updatedAt = new Date(now).toISOString()
    try {
      writeJson(ctx.usageFile, db)
    } catch {}
    return db
  }

  // Soma por chave nos últimos "days" dias. Também guarda o último dia de uso.
  function totals(days = 30, now = Date.now()) {
    load()
    const from = dayOf(new Date(now - (days - 1) * 864e5).toISOString())
    const count = {}
    const last = {}
    const perDay = {}
    for (const rec of Object.values(db.files)) {
      for (const [day, keys] of Object.entries(rec.days)) {
        for (const [k, n] of Object.entries(keys)) {
          if (!last[k] || day > last[k]) last[k] = day
          if (day < from) continue
          count[k] = (count[k] || 0) + n
          perDay[day] = (perDay[day] || 0) + n
        }
      }
    }
    return { days, from, count, last, perDay, updatedAt: db.updatedAt || null, files: Object.keys(db.files).length }
  }

  return { refresh, totals }
}

// Liga as chaves de uso às coisas instaladas. Um plugin conta pelas skills, comandos, agentes e conectores dele.
export function usageForEntry(e, t) {
  const keys = new Set()
  const add = (k) => keys.add(k)
  if (e.source === 'plugin') {
    const name = e.id.split('@')[0]
    const inv = e.inventory || {}
    if (e.kind === 'mod' || !((inv.skills || []).length || (inv.commands || []).length || (inv.agents || []).length || (inv.mcp || []).length)) return null
    for (const k of Object.keys(t.count).concat(Object.keys(t.last))) {
      if (k.startsWith('skill:' + name + ':') || k.startsWith('cmd:' + name + ':') || k.startsWith('agent:' + name + ':') || k === 'plugin:' + name) add(k)
    }
    for (const s of inv.skills || []) add('skill:' + s)
    for (const c of inv.commands || []) add('cmd:' + c)
    for (const a of inv.agents || []) add('agent:' + a)
  } else if (e.source === 'skill') {
    add('skill:' + e.id)
    add('cmd:' + e.id)
  } else if (e.source === 'mcp') add('mcp:' + e.id)
  let uses = 0
  let last = null
  for (const k of keys) {
    uses += t.count[k] || 0
    if (t.last[k] && (!last || t.last[k] > last)) last = t.last[k]
  }
  return { uses, last }
}
