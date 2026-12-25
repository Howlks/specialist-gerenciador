// Reads the items the overlap compares (docs/specs/core/cross-project-overlap.md): the AIs' global folders and each
// project through the controller's inventory, the content hash of each item and the usage record. Reads only, no network.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { AI_NAME, claudePaths, fingerprint, isProtected, maskSecrets, readJson, type Ai, type ContextItem, type OS } from 'specialist-context'
import { findOverlap, type OverlapGroup, type OverlapItem, type OverlapKind } from '../overlap.ts'
import { indexCatalog } from '../catalog.ts'
import { withNewer } from '../newer-types.ts'
import { heldItems, requiredItems } from '../policy.ts'
import type { Catalog } from '../types.ts'
import { createContextController, type ContextController } from './context-controller.ts'
import { loadPolicy } from './policy.ts'

export const MAX_PROJECTS = 200
/** A skill past these is not compared: it counts as another version. */
export const MAX_SKILL_FILES = 200
export const MAX_SKILL_BYTES = 5 * 1024 * 1024
const USAGE_DAYS = 30

export type OverlapErrorCode = 'folder'

/** `folder`: the folder asked is not a folder. */
export class OverlapError extends Error {
  readonly code: OverlapErrorCode
  constructor(code: OverlapErrorCode, detail: string) {
    super(detail)
    this.name = 'OverlapError'
    this.code = code
  }
}

export interface OverlapOptions {
  home?: string
  /** The current folder: one of the projects read, unless `folder` is given. */
  project?: string | null
  /** Reads this folder and its direct subfolders instead of Claude Code's projects. */
  folder?: string
  /** The present ones by default. */
  ais?: readonly Ai[]
  env?: Record<string, string | undefined>
  os?: OS
  now?: Date
  /** The catalog a policy names its items by. Asked for only when a policy requires something. */
  catalog?: () => Catalog | null
}

export interface AiOverlap {
  ai: Ai
  name: string
  groups: OverlapGroup[]
}

export interface OverlapReport {
  ais: AiOverlap[]
  /** The project folders read. */
  projects: string[]
  /** Projects past the limit, not read. */
  overLimit: number
  /** Policy files that are there and cannot be used: what they require is not known, and no group has a `store`. */
  invalidPolicies: string[]
}

const real = (p: string): string => {
  let r = resolve(p)
  try {
    r = realpathSync(p)
  } catch {
    // missing: compared as written
  }
  return process.platform === 'win32' ? r.toLowerCase() : r
}

const isFolder = (p: string) => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}

const TEXT_FILE = new Set(['.md', '.mdc', '.txt', '.py', '.js', '.mjs', '.ts', '.sh', '.ps1', '.json', '.toml', '.yaml', '.yml', '.html', '.css', '.csv'])
const sha = (data: Buffer | string) => createHash('sha256').update(data).digest('hex')

/** The hash of a file. A text file counts the same with or without BOM, with CRLF or LF. */
function hashFile(path: string): string {
  const buf = readFileSync(path)
  return sha(TEXT_FILE.has(extname(path).toLowerCase()) ? buf.toString('latin1').replace(/^\xef\xbb\xbf/, '').replace(/\r\n/g, '\n') : buf)
}

type Content = Pick<OverlapItem, 'hash' | 'files' | 'mtime'>

/** A skill's folder: every file except names that start with `.` and node_modules. A link inside it is not followed. */
export function skillContent(folder: string): Content {
  const files: Record<string, string> = {}
  let mtime = 0
  let count = 0
  let bytes = 0
  let comparable = true
  const walk = (dir: string, rel: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (!comparable) return
      if (e.name.startsWith('.') || e.name === 'node_modules') continue
      const path = join(dir, e.name)
      if (e.isDirectory()) {
        walk(path, `${rel}${e.name}/`)
        continue
      }
      if (!e.isFile()) {
        comparable = false
        return
      }
      const st = statSync(path)
      mtime = Math.max(mtime, st.mtimeMs)
      if (++count > MAX_SKILL_FILES || (bytes += st.size) > MAX_SKILL_BYTES) {
        comparable = false
        return
      }
      files[rel + e.name] = hashFile(path)
    }
  }
  try {
    walk(folder, '')
  } catch {
    comparable = false
  }
  const hash = comparable && count ? sha(JSON.stringify(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)))) : null
  return { hash, files: comparable ? files : {}, mtime: mtime || null }
}

function fileContent(path: string): Content {
  try {
    const hash = hashFile(path)
    return { hash, files: { [basename(path)]: hash }, mtime: statSync(path).mtimeMs }
  } catch {
    return { hash: null, files: {}, mtime: null }
  }
}

const KINDS: readonly string[] = ['skill', 'agent', 'command', 'mcp']

/** What an AI loads from one place (`project`, or its global folder), ready to compare. `held`: the catalog ids a policy requires there. */
function itemsOf(ctl: ContextController, ai: Ai, project: string | null, held: ReadonlySet<string>): OverlapItem[] {
  const servers = ctl.adapters[ai].allServers?.() ?? ctl.adapters[ai].servers()
  const wanted = (i: ContextItem) => KINDS.includes(i.kind) && i.scope === (project ? 'project' : 'user') && !i.inLibrary && !isProtected(i.kind, i.name)
  return ctl
    .items(ai)
    .filter(wanted)
    .map((i) => {
      const file = i.instructionsFile ?? i.path
      const skill = i.kind === 'skill' ? (basename(file).toLowerCase() === 'skill.md' ? dirname(file) : file) : null
      let content: Content
      if (i.kind === 'mcp') {
        // The command, its arguments and the address go into a hash; `env` and `headers` are never read.
        const s = servers.find((x) => x.name === i.name && (x.scope ?? 'user') === i.scope && !x.plugin)
        content = { hash: s ? sha(fingerprint(s.config)) : null, files: {}, mtime: null }
      } else content = skill && isFolder(skill) ? skillContent(skill) : fileContent(file)
      return {
        id: i.id,
        kind: i.kind as OverlapKind,
        name: i.name,
        description: maskSecrets(i.description),
        project,
        path: skill ?? file,
        enabled: i.enabled,
        cost: i.cost ?? i.tokens,
        manageable: i.manageable,
        required: i.catalogId !== undefined && held.has(i.catalogId),
        ...content,
      }
    })
}

/** The project folders Claude Code knows (`projects` of .claude.json). */
function claudeProjects(json: string): { path: string; servers: boolean }[] {
  const { projects } = readJson<{ projects?: unknown }>(json, {})
  if (!projects || typeof projects !== 'object') return []
  return Object.entries(projects as Record<string, { mcpServers?: object } | null>).map(([path, p]) => ({ path, servers: Object.keys(p?.mcpServers ?? {}).length > 0 }))
}

/** Tools' folders no AI keeps items in: a project with only these is not worth a full read. */
const NOT_AN_AI = new Set(['.git', '.idea', '.husky', '.venv', '.next', '.turbo', '.cache'])

function mayHaveItems(folder: string): boolean {
  try {
    return readdirSync(folder, { withFileTypes: true }).some((e) => (e.name.startsWith('.') && !e.isFile() && !NOT_AN_AI.has(e.name)) || (e.isFile() && /^(\.?mcp\.json|opencode\.jsonc?)$/.test(e.name)))
  } catch {
    return false
  }
}

const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * The uses of each key of the manager's usage.json in the last 30 local days (manager/usage.md R5), or null without a
 * readable index. Only Claude Code has usage records.
 */
export function usesByKey(file: string, now: Date): Map<string, number> | null {
  const db = readJson<{ version?: number; files?: Record<string, { days?: Record<string, Record<string, number>> } | null> }>(file, {})
  if (db?.version !== 2 || !db.files || typeof db.files !== 'object') return null
  const from = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (USAGE_DAYS - 1)))
  const to = localDay(now)
  const out = new Map<string, number>()
  for (const rec of Object.values(db.files)) {
    for (const [day, keys] of Object.entries(rec?.days ?? {})) {
      if (day < from || day > to) continue
      for (const [k, n] of Object.entries(keys ?? {})) out.set(k.toLowerCase(), (out.get(k.toLowerCase()) ?? 0) + (Number(n) || 0))
    }
  }
  return out
}

/** The keys a name is counted under. Claude Code writes a connector's name in its tools with `_` in place of other signs. */
function usageKeys(kind: OverlapKind, name: string): string[] {
  const n = name.toLowerCase()
  if (kind === 'skill') return [`skill:${n}`, `cmd:${n}`]
  if (kind === 'agent') return [`agent:${n}`]
  if (kind === 'command') return [`cmd:${n}`]
  return [...new Set([`mcp:${n}`, `mcp:${n.replace(/[^a-z0-9_-]/g, '_')}`])]
}

/**
 * What the policies require in each place. A project's file counts for that project's items and for the global ones, which
 * it loads too; the machine's counts everywhere. An invalid file does not stop a command that only reads: it is reported.
 */
function requiredBy(home: string, projects: readonly string[], catalog: () => Catalog | null) {
  const invalid = new Set<string>()
  const read = [null, ...projects].map((project) => {
    const { files, sources } = loadPolicy({ home, project })
    for (const f of files) if (!f.valid) invalid.add(f.file)
    return { project, sources, ids: requiredItems(sources).map((r) => r.id) }
  })
  const asked = read.some((r) => r.ids.length) ? catalog() : null
  const byId = asked ? indexCatalog(withNewer(asked)).byId : {}
  const held = new Map(read.map((r) => [r.project, new Set(heldItems(r.ids, byId, r.sources).map((x) => x.id))]))
  return { catalog: asked, global: new Set([...held.values()].flatMap((s) => [...s])), of: (project: string) => held.get(project) ?? new Set<string>(), invalid: [...invalid] }
}

/** Compares the global folder of each AI with the projects. Items of two AIs never meet: each AI needs its own. */
export function analyzeOverlap({ home = homedir(), project = null, folder, ais, env = process.env, os, now = new Date(), catalog = () => null }: OverlapOptions = {}): OverlapReport {
  const open = (at: string | null, linked: Catalog | null = null) => createContextController({ home, project: at, env, ...(os ? { os } : {}), catalog: linked })
  const machine = open(null)
  const read = ais ?? machine.present()

  let candidates: { path: string; servers: boolean }[]
  if (folder !== undefined) {
    const root = resolve(folder)
    if (!isFolder(root)) throw new OverlapError('folder', root)
    const inside = readdirSync(root).filter((n) => !n.startsWith('.') && n !== 'node_modules').sort()
    candidates = [root, ...inside.map((n) => join(root, n))].map((path) => ({ path, servers: false }))
  } else {
    candidates = [...(project ? [{ path: project, servers: false }] : []), ...claudeProjects(claudePaths(machine.environment).json)]
  }
  const found = new Map<string, { path: string; servers: boolean }>()
  for (const c of candidates) {
    const key = real(c.path)
    const before = found.get(key)
    if (before) before.servers ||= c.servers
    else if (key !== real(home) && isFolder(c.path)) found.set(key, { path: resolve(c.path), servers: c.servers })
  }
  const all = [...found.values()]
  const projects = all.slice(0, MAX_PROJECTS)

  // The open project's policy counts with --folder too: it is the one that would stop a `library store` typed here.
  const policy = requiredBy(home, [...new Set([...projects.map((p) => p.path), ...(project ? [resolve(project)] : [])])], catalog)
  const everywhere = policy.catalog ? open(null, policy.catalog) : machine
  const items = new Map<Ai, OverlapItem[]>(read.map((ai) => [ai, itemsOf(everywhere, ai, null, policy.global)]))
  for (const p of projects) {
    if (!p.servers && !mayHaveItems(p.path)) continue
    const ctl = open(p.path, policy.catalog)
    for (const ai of read) items.get(ai)!.push(...itemsOf(ctl, ai, p.path, policy.of(p.path)))
  }

  const usage = read.includes('claude') ? usesByKey(join(home, '.specialist-agent', 'usage.json'), now) : null
  return {
    projects: projects.map((p) => p.path),
    overLimit: all.length - projects.length,
    invalidPolicies: policy.invalid,
    ais: read.map((ai) => {
      // The same real path (a link, or a project that is the global folder itself) is one item; the global one comes first.
      const seen = new Set<string>()
      const mine = items.get(ai)!.filter((i) => {
        const key = `${i.kind}|${real(i.path)}|${i.kind === 'mcp' ? `${i.name}|${i.project ?? ''}` : ''}`
        return !seen.has(key) && !!seen.add(key)
      })
      const uses = ai === 'claude' && usage ? (kind: OverlapKind, name: string) => usageKeys(kind, name).reduce((n, k) => n + (usage.get(k) ?? 0), 0) : null
      return { ai, name: AI_NAME[ai], groups: findOverlap(mine, uses).map((g) => (policy.invalid.length ? { ...g, store: null } : g)) }
    }),
  }
}
