// Finds out what is installed on the computer and links each thing to the catalog item.
import { existsSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { type MatchIndex, buildMatchIndex, connectorItem, one, pluginItem, repoFromUrl, skillItem } from '@specialist-agent/core/catalog-links'
import { securityLevel } from '@specialist-agent/core/catalog'
import { withNewer } from '@specialist-agent/core/newer-types'
import { connectorMeasurements } from '@specialist-agent/core/node/connector-tools'
import { readGitInfo } from '@specialist-agent/core/node/git-info'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import { type ContextItem, MEASUREMENTS_FILE } from 'specialist-context'
import { contextModelFrom, contextWindowFor } from '@specialist-agent/core/context-window'
import type { Catalog, CatalogItem } from '../shared/catalog.ts'
import { type ContextInfo, type Entry, type Registry, isAgentEntry, isOtherAi } from '../shared/types.ts'
import { itemAgents, looseAgentEntries } from './agent-entries.ts'
import type { Claude } from './claude.ts'
import type { Ctx } from './env.ts'
import type { ExecLike } from './exec.ts'
import { listDirs, readJson } from './files.ts'
import { type MarkOf, claudeItems, connectorFields, otherAiEntries, runsOf, storedClaudeEntries } from './other-ais.ts'

const expand = (p: string, ctx: Pick<Ctx, 'home' | 'env'>) =>
  String(p)
    .replace(/^~(?=$|[\\/])/, ctx.home)
    .replace(/%([A-Z_]+)%/gi, (_, k: string) => ctx.env[k] || ctx.env[k.toUpperCase()] || '')
    .replace(/\$\{?([A-Z_]+)\}?/g, (_, k: string) => ctx.env[k] || '')

const NO_INV = { skills: [], commands: [], agents: [], mcp: [] }

export interface ScanResult {
  entries: Entry[]
  claudeCli: boolean
  scannedAt: string
  /** The default model in Claude Code's settings.json and its window (usage.md R25, R26). */
  context: ContextInfo
}

/** Reads (never writes) the `model` field and the 1M switch of Claude Code's settings.json, and looks the window up in the core table. */
export function readContextInfo(settingsJson: string): ContextInfo {
  const { model, disable1m } = contextModelFrom(readJson<unknown>(settingsJson, null))
  return { model, ...contextWindowFor(model, { disable1m }) }
}

type ScanClaude = Pick<Claude, 'listPlugins' | 'marketplaces' | 'inventory' | 'listSkills' | 'listMcp'> & Partial<Pick<Claude, 'readOnce' | 'costs' | 'markOf'>>

/** The folder itself, whatever its path: turning a skill off moves it, and its mark goes along. */
const folderMark = (dir: string) => {
  try {
    const { dev, ino } = lstatSync(dir, { bigint: true })
    return `${dev}:${ino}`
  } catch {
    return ''
  }
}

export function createScanner(ctx: Ctx, { claude, exec }: { claude: ScanClaude; exec: ExecLike }) {
  let idx: MatchIndex | null = null
  /** Skills seen both on and off: the off one keeps its own key while the agent runs, also after the other leaves. */
  const twins = new Set<string>()
  let idxFor: Catalog | null = null
  let seen: { asked: Catalog; cat: Catalog } | null = null
  const index = (cat: Catalog): MatchIndex => {
    if (idxFor !== cat || !idx) {
      idx = buildMatchIndex(cat)
      idxFor = cat
    }
    return idx
  }

  async function plugins(cat: Catalog, byId: Record<string, CatalogItem>) {
    const { plugins: list, cli } = await claude.listPlugins()
    const mkts = claude.marketplaces()
    const costs = claude.costs?.('plugin')
    const out = list.map((p): Entry => {
      const [name = p.id, mkt = ''] = p.id.split('@')
      const itemId = pluginItem(index(cat), p.id)
      const m = itemId ? byId[itemId] : null
      const inv = p.installPath ? claude.inventory(p.installPath, p.id) : null
      const src = mkts[mkt]?.source || {}
      const twins = m && list.filter((x) => pluginItem(index(cat), x.id) === itemId).length > 1
      return {
        key: 'plugin:' + p.id,
        source: 'plugin',
        id: p.id,
        ai: 'claude',
        name: m ? (twins ? `${m.name} · ${name}` : m.name) : inv?.name || name,
        itemId,
        kind: mkt === 'skills-dir' ? 'skill' : m?.kind || 'plugin',
        enabled: p.enabled !== false,
        version: p.version || null,
        commit: p.gitCommitSha || null,
        path: p.installPath || null,
        scope: p.scope || 'user',
        marketplace: mkt || null,
        remote: src.repo ? `https://github.com/${src.repo}` : src.url || null,
        installedAt: p.installedAt || null,
        updatedAt: p.lastUpdated || null,
        description: inv?.description || null,
        ...((p.scope || 'user') === 'user' ? costs?.get(p.id) : {}),
        ...runsOf(inv?.configs ?? [], itemId, cat.items),
        inventory: inv ? { skills: inv.skills, commands: inv.commands, agents: inv.agents, mcp: inv.mcp } : NO_INV,
        can: { toggle: true, update: mkt !== 'builtin' && mkt !== 'skills-dir', remove: mkt !== 'builtin', open: !!p.installPath },
      }
    })
    return { list: out, cli }
  }

  function skills(cat: Catalog, byId: Record<string, CatalogItem>): Entry[] {
    const all = claude.listSkills()
    const on = new Set(all.filter((s) => s.enabled).map((s) => s.name))
    for (const s of all) if (!s.enabled && on.has(s.name)) twins.add(s.name)
    return all.map((s) => {
      const bySkill = one(index(cat).skill.get(s.name))
      const itemId = skillItem(index(cat), s.name, s.git?.url)
      const m = itemId ? byId[itemId] : null
      return {
        // A disabled one with the name of an enabled one is another folder: its row acts on it, never on the other (R8).
        mark: folderMark(s.dir),
        key: 'skill:' + s.name + (!s.enabled && twins.has(s.name) ? '@' + homeTilde(s.dir, ctx.home).replace(/\\/g, '/') : ''),
        source: 'skill',
        id: s.name,
        ai: 'claude',
        name: s.title && s.title !== s.name ? s.title : m && bySkill ? m.name : s.name,
        itemId,
        kind: 'skill',
        enabled: s.enabled,
        version: null,
        commit: s.git?.commit || null,
        path: s.dir,
        remote: s.git?.url || null,
        description: s.description,
        // The library's count, the same number as `specialist-agent context`.
        tokens: s.tokens,
        can: { toggle: true, update: !!s.git?.url, remove: true, open: true },
      }
    })
  }

  function mcps(cat: Catalog, byId: Record<string, CatalogItem>): Entry[] {
    // What `context --measure` found, read only (connector-tools.md R7): the window never starts a connector to measure it.
    const measuredOf = connectorMeasurements(join(ctx.data, MEASUREMENTS_FILE))
    const costs = claude.costs?.('mcp')
    return claude.listMcp().map((s) => {
      const itemId = connectorItem(index(cat), s.name)
      const measured = measuredOf(s.config || {})
      return {
        ...(measured ? { measured } : {}),
        // A stored one has a key of its own, so no row ever acts on another of the same name (scan-installed.md R8).
        key: s.key,
        mark: s.mark,
        source: 'mcp',
        id: s.name,
        ai: 'claude',
        name: itemId ? byId[itemId]!.name : s.name,
        itemId,
        kind: 'mcp',
        enabled: s.enabled,
        ...connectorFields(s.config || {}),
        ...runsOf([s.config], itemId, cat.items, s.name),
        // A connector kept aside is not in the library's read: it has no number until it is on.
        ...(s.enabled ? costs?.get(s.name) : {}),
        can: { toggle: true, update: false, remove: true, open: false },
      }
    })
  }

  function folders(cat: Catalog, byId: Record<string, CatalogItem>, registry: Partial<Registry>, fromClaude: readonly ContextItem[]): Entry[] {
    return listDirs(ctx.base).map((d) => {
      const path = join(ctx.base, d)
      const git = readGitInfo(path)
      const itemId = one(index(cat).dir.get(d.toLowerCase())) || (git?.url ? one(index(cat).repo.get(repoFromUrl(git.url) || '')) : null)
      const m = itemId ? byId[itemId] : null
      // The clone of an agent item: its agents turn on and off, and they are what weighs (core/agents-in-catalog.md R4, R5).
      const agents = m?.i?.t === 'agentfile' ? itemAgents(ctx, fromClaude, m.id) : null
      return {
        key: 'folder:' + d,
        source: 'folder',
        id: d,
        name: m ? m.name : d,
        itemId,
        kind: m?.kind || 'app',
        enabled: agents && agents.enabled,
        ...(agents ? { ai: 'claude' as const, tokens: agents.tokens, inventory: { ...NO_INV, agents: agents.names }, installedAt: registry.items?.[m!.id]?.at || null } : {}),
        commit: git?.commit || null,
        path,
        remote: git?.url || null,
        venv: existsSync(join(path, '.venv')),
        // Only updates and removes a folder linked to a catalog item: with the base in the home folder, the others are not the app's.
        can: { toggle: agents !== null, update: !!itemId && (!!git?.url || m?.i?.t === 'pip'), remove: !!itemId, open: true },
      }
    })
  }

  async function programs(cat: Catalog, byId: Record<string, CatalogItem>, known: Set<string>): Promise<Entry[]> {
    const out: Entry[] = []
    const seen = new Set(known)
    const push = (itemId: string | null, extra: Partial<Entry>) => {
      if (!itemId || seen.has(itemId)) return
      seen.add(itemId)
      const m = byId[itemId]!
      out.push({ key: 'program:' + itemId, source: 'program', id: itemId, name: m.name, itemId, kind: m.kind, enabled: null, can: { toggle: false, update: m.i.t === 'one' || !!extra.npm, remove: true, open: !!extra.path }, ...extra })
    }
    const commands = new Map([...index(cat).cmd].flatMap(([cmd, ids]) => {
      const [itemId, path] = [one(ids), exec.which(cmd)]
      return itemId && path ? [[itemId, { path, command: cmd }] as const] : []
    }))
    // npm first: a program found only by its command has no version, and it would neither update nor leave through npm.
    if (index(cat).npm.size && exec.has('npm')) {
      const r = await exec.tool('npm', ['ls', '-g', '--depth=0', '--json'], { timeout: 30000 })
      let deps: Record<string, { version?: string }> = {}
      try {
        deps = (JSON.parse(r.out || '{}') as { dependencies?: typeof deps }).dependencies || {}
      } catch {
        // npm with no answer: no global program
      }
      for (const [pkg, ids] of index(cat).npm) if (deps[pkg]) push(one(ids), { npm: pkg, version: deps[pkg]!.version || null, ...commands.get(one(ids) ?? '') })
    }
    for (const [itemId, found] of commands) push(itemId, found)
    for (const m of cat.items) {
      for (const p of m.detect?.paths?.[ctx.os] || []) {
        const full = expand(p, ctx)
        if (existsSync(full)) push(m.id, { path: full })
      }
    }
    return out
  }

  /** Full list. registry = what the app installed or the user marked as "já tenho". */
  async function scan(asked: Catalog, registry: Partial<Registry> = {}): Promise<ScanResult> {
    // The same object for the same catalog, so the index is built once.
    if (seen?.asked !== asked) seen = { asked, cat: withNewer(asked) }
    const { cat } = seen
    const byId = Object.fromEntries(cat.items.map((m) => [m.id, m]))
    // One read of Claude Code per scan: plugins and skills share the library's inventory.
    const claudeLists = async () => {
      const p = await plugins(cat, byId)
      return { p, list: [...p.list, ...skills(cat, byId), ...mcps(cat, byId)] }
    }
    const { p, list: fromClaude } = await (claude.readOnce ? claude.readOnce(claudeLists) : claudeLists())
    const markOf: MarkOf = (i, config) => (i.kind === 'skill' ? folderMark(i.path) : config ? claude.markOf?.(i.name, config) : undefined)
    const inClaude = claudeItems(ctx)
    fromClaude.push(...storedClaudeEntries(inClaude, index(cat), byId, new Set(fromClaude.map((e) => e.key)), ctx.home, markOf))
    const clones = folders(cat, byId, registry, inClaude)
    const withAgents = new Set(clones.filter((e) => isAgentEntry(e) && e.enabled !== null).map((e) => e.itemId!))
    fromClaude.push(...looseAgentEntries(ctx, inClaude, withAgents))
    // Cursor and Codex come after the Claude Code connectors and before the folders (manager-across-ais.md R1).
    const list = [...fromClaude, ...otherAiEntries(ctx, index(cat), byId, markOf), ...clones]
    // R10 of scan-installed.md: an item already found (Cursor and Codex included) does not become an app.
    const known = new Set(list.map((e) => e.itemId).filter((x): x is string => !!x))
    list.push(...(await programs(cat, byId, known)))
    // R7: "já tenho" counts only what the manager installs in Claude Code, as the window's `installedIds` (manager-across-ais.md R1).
    const found = new Set(list.filter((e) => !isOtherAi(e)).map((e) => e.itemId).filter((x): x is string => !!x))
    for (const [itemId, rec] of Object.entries(registry.items || {})) {
      const m = byId[itemId]
      if (found.has(itemId) || !m) continue
      list.push({ key: 'manual:' + itemId, source: 'manual', id: itemId, name: m.name, itemId, kind: m.kind, enabled: null, installedAt: rec.at || null, marked: true, can: { toggle: false, update: false, remove: true, open: false } })
    }
    // Of a newer app (core/catalog-validate-download.md R26): its analyzed commit and its commands are not followed here.
    const entries = list.map((e): Entry => {
      const m = e.itemId ? byId[e.itemId] : null
      return m?.newer ? { ...e, can: { ...e.can, update: false }, newer: { ...(m.en?.name && e.name === m.name ? { nameEn: m.en.name } : {}), level: securityLevel(m) } } : e
    })
    return { entries, claudeCli: p.cli, scannedAt: new Date().toISOString(), context: readContextInfo(ctx.settingsJson) }
  }

  return { scan, index }
}
