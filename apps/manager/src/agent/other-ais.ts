// Cursor and Codex in Installed (manager-across-ais.md): the user's skills and MCP connectors of each AI on the computer,
// read through the specialist-context adapters, the same read as the context controller's. Only reads: no command runs
// and no file is written.
import { basename, dirname, join, resolve } from 'node:path'
import { readGitInfo } from '@specialist-agent/core/node/git-info'
import { type Adapter, type Ai, type ContextItem, type McpConfig, type Measurements, MEASUREMENTS_FILE, codexPaths, createCodexAdapter, createCursorAdapter, cursorPaths, readMeasurements } from 'specialist-context'
import type { CatalogItem } from '../shared/catalog.ts'
import type { Entry } from '../shared/types.ts'
import { type MatchIndex, one } from './catalog.ts'
import type { Ctx } from './env.ts'
import { realPath, repoFromUrl } from './files.ts'

/** The AIs read here besides Claude Code, in the order their entries come. */
export const OTHER_AIS = ['cursor', 'codex'] as const satisfies readonly Ai[]
export type OtherAi = (typeof OTHER_AIS)[number]

/** A connector's fields shown in Installed, the same for every AI (scan-installed.md R14). */
export function connectorFields(c: { type?: string; url?: string; command?: string; args?: unknown }) {
  const words = [c.command, ...(Array.isArray(c.args) ? c.args.map(String) : [])].filter(Boolean).join(' ')
  const latest = /@latest\b/.test(words)
  return {
    version: latest ? 'latest' : null,
    transport: c.type || (c.url ? 'http' : 'stdio'),
    description: c.url || words,
    alwaysLatest: latest || !!c.url,
  }
}

const samePath = (a: string, b: string, ctx: Pick<Ctx, 'os'>) => {
  const n = (p: string) => resolve(p).replace(/[\\/]+$/, '')
  return ctx.os === 'win' ? n(a).toLowerCase() === n(b).toLowerCase() : n(a) === n(b)
}

/**
 * The skill folders each AI owns (R4): Cursor its own `~/.cursor/skills` and, only without Codex on the computer,
 * `~/.agents/skills`; `~/.claude/skills` is Claude Code's and `~/.codex/skills` and `~/.agents/skills` are Codex's.
 * With `CODEX_HOME` elsewhere, Codex does not read `~/.codex/skills`, so that folder stays Cursor's.
 */
function ownsFolder(ai: OtherAi, dir: string, ctx: Pick<Ctx, 'home' | 'env' | 'os'>, codexPresent: boolean) {
  if (ai === 'codex') return true
  const env = { home: ctx.home, project: null, env: ctx.env, os: ctx.os }
  const p = cursorPaths(env)
  const codexReadsIt = samePath(p.codex, codexPaths(env).legacySkills, ctx)
  return samePath(dir, p.skills, ctx) || (!codexPresent && samePath(dir, p.agents, ctx)) || (!codexReadsIt && samePath(dir, p.codex, ctx))
}

/** The adapters, with the agent's home, environment (CODEX_HOME included) and system, and no open project (R1, R8). */
function otherAiAdapters(ctx: Pick<Ctx, 'home' | 'env' | 'os'>): Record<OtherAi, Adapter> {
  const env = { home: ctx.home, project: null, env: ctx.env, os: ctx.os }
  return { cursor: createCursorAdapter(env), codex: createCodexAdapter(env) }
}

/**
 * The entries of Cursor and Codex: one per user skill and one per user MCP connector of each AI present (R1 to R7).
 * A missing AI gives none; an AI whose read fails gives none and leaves the others as they are (R2).
 */
export function otherAiEntries(ctx: Pick<Ctx, 'home' | 'env' | 'os' | 'data'>, idx: MatchIndex, byId: Record<string, CatalogItem>): Entry[] {
  let adapters: Record<OtherAi, Adapter>
  try {
    adapters = otherAiAdapters(ctx)
  } catch {
    return []
  }
  const present = (ai: OtherAi) => {
    try {
      return adapters[ai].present()
    } catch {
      return false
    }
  }
  const codexPresent = present('codex')
  // The controller's measurements only refine the connector cost, which this slice does not show; read, never written.
  let measurements: Measurements = {}
  try {
    measurements = readMeasurements(join(ctx.data, MEASUREMENTS_FILE))
  } catch {
    // an unreadable file: every connector stays on the estimate
  }
  const out: Entry[] = []
  const seen = new Set<string>()
  for (const ai of OTHER_AIS) {
    if (!present(ai)) continue
    let items: ContextItem[]
    let configs: Map<string, McpConfig>
    try {
      items = adapters[ai].inventory(measurements).filter((i) => i.scope === 'user')
      configs = new Map(adapters[ai].servers().map((s) => [s.name, s.config]))
    } catch {
      continue
    }
    for (const i of items) {
      const e = i.kind === 'skill' ? (ownsFolder(ai, dirname(i.path), ctx, codexPresent) ? skillEntry(ai, i, idx, byId) : null) : i.kind === 'mcp' ? connectorEntry(ai, i, configs.get(i.name) || {}, idx, byId) : null
      // The same folder in two of the AI's skill folders: the first one read counts.
      if (!e || seen.has(e.key)) continue
      seen.add(e.key)
      out.push(e)
    }
  }
  return out
}

function skillEntry(ai: OtherAi, i: ContextItem, idx: MatchIndex, byId: Record<string, CatalogItem>): Entry {
  const folder = basename(i.path)
  const git = readGitInfo(realPath(i.path))
  const repo = repoFromUrl(git?.url)
  // The link of scan-installed.md R9: by the skill's folder and, without it, by the git repository (R6).
  const bySkill = one(idx.skill.get(folder))
  const itemId = bySkill || (repo ? one(idx.repo.get(repo)) : null)
  const m = itemId ? byId[itemId] : null
  return {
    key: `${ai}:skill:${folder}`,
    source: 'skill',
    id: folder,
    ai,
    name: i.name && i.name !== folder ? i.name : m && bySkill ? m.name : folder,
    itemId,
    kind: 'skill',
    enabled: i.enabled,
    version: null,
    commit: git?.commit || null,
    path: i.path,
    remote: git?.url || null,
    description: i.description,
    scope: 'user',
    // The library's `cost`: what the skill puts in every conversation while enabled, as `specialist-agent context` shows.
    tokens: i.cost ?? i.tokens,
    // Read-only slice (R7): only a skill with a git remote updates and rolls back; enabling and removing come later.
    can: { toggle: false, update: !!git?.url, remove: false, open: true },
  }
}

function connectorEntry(ai: OtherAi, i: ContextItem, c: McpConfig, idx: MatchIndex, byId: Record<string, CatalogItem>): Entry {
  const itemId = one(idx.mcp.get(i.name))
  return {
    key: `${ai}:mcp:${i.name}`,
    source: 'mcp',
    id: i.name,
    ai,
    name: itemId ? byId[itemId]!.name : i.name,
    itemId,
    kind: 'mcp',
    enabled: i.enabled,
    scope: 'user',
    ...connectorFields(c),
    can: { toggle: false, update: false, remove: false, open: false },
  }
}
