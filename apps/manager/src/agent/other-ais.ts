// The AIs other than Claude Code in Installed (manager-across-ais.md, manage-cursor-and-codex.md): the user's skills and
// MCP connectors of each AI on the computer, read through the context controller, the ones stashed in its library
// included. The read runs no command and writes no file; `switchItem`, `removeConnectorOf` and `registerIn` are the
// changes, and only a queue job calls them.
import { basename, dirname, resolve } from 'node:path'
import { AI_LABEL, INSTALL_AIS, type InstallAi } from '@specialist-agent/core/ais'
import { type MatchIndex, connectorItem, one, skillItem } from '@specialist-agent/core/catalog-links'
import { connectorItems } from '@specialist-agent/core/connector-items'
import { configsOf, connectorFile, samePlace, storedConfig } from '@specialist-agent/core/node/connector-configs'
import { type ContextController, createContextController } from '@specialist-agent/core/node/context-controller'
import { folderMark } from '@specialist-agent/core/node/folder-mark'
import { readGitInfo } from '@specialist-agent/core/node/git-info'
import type { Removed } from '@specialist-agent/core/node/removals'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import type { Ai, ContextItem, Lever, McpConfig } from 'specialist-context'
import type { CatalogItem } from '../shared/catalog.ts'
import { type Entry, isOtherAi } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { realPath } from './files.ts'
import type { Log } from './jobs.ts'
import type { Texts } from './lang.ts'

/** The AIs read here besides Claude Code, in the order their entries come: every AI of the core's list. */
export const OTHER_AIS: readonly Ai[] = INSTALL_AIS.filter((ai) => ai !== 'claude')

type AiCtx = Pick<Ctx, 'home' | 'env' | 'os'>

/** The context controller over the agent's home, environment (CODEX_HOME included) and system, with no open project. */
export const aiController = (ctx: AiCtx): ContextController => createContextController({ home: ctx.home, project: null, env: ctx.env, os: ctx.os, catalog: null })

/** The AIs the install plan offers: Claude Code and each other one on the computer that has an install recipe. */
export function installDestinations(ctl: Pick<ContextController, 'present'>): InstallAi[] {
  const here = ctl.present()
  return INSTALL_AIS.filter((ai) => ai === 'claude' || here.includes(ai))
}

/** The names OpenCode and GitHub Copilot give in `type` to what the other AIs call stdio and http. */
const TRANSPORT: Record<string, string> = { local: 'stdio', remote: 'http' }

/** A connector's fields shown in Installed, the same for every AI (scan-installed.md R14). */
export function connectorFields(c: { type?: string; url?: string; command?: string; args?: unknown }) {
  // With both, which one runs depends on `type` and on the AI: the two show, the command first.
  const both = c.command && c.url
  const words = [c.command, ...(Array.isArray(c.args) ? c.args.map(String) : [])].filter(Boolean).join(' ')
  const latest = /@latest\b/.test(words)
  return {
    version: latest ? 'latest' : null,
    transport: (c.type && (TRANSPORT[c.type] ?? c.type)) || (c.url ? 'http' : 'stdio'),
    description: both ? `${words} (url: ${c.url})` : c.url || words,
    alwaysLatest: latest || !!c.url,
  }
}

/** `runs` of an entry: the catalog items its connector, or each one a plugin brings, is under another name. */
export function runsOf(configs: readonly unknown[], itemId: string | null, items: readonly CatalogItem[], name?: string): { runs?: string[] } {
  const runs = [...new Set(configs.flatMap((c) => connectorItems(c, items, name)))].filter((id) => id !== itemId)
  return runs.length ? { runs } : {}
}

const pathId = (p: string, ctx: Pick<Ctx, 'os'>) => {
  const full = resolve(p).replace(/[\\/]+$/, '')
  return ctx.os === 'win' ? full.toLowerCase() : full
}

/** What tells an item from another of the same name, wherever it is now: an action on a row whose key is another one's by now is refused (scan-installed.md R8). */
export type MarkOf = (i: ContextItem, config: McpConfig | null) => string | undefined

/** A skill's mark is its folder; a connector's comes from `connector`, by its name and configuration. */
export const markWith =
  (connector?: (name: string, config: unknown) => string): MarkOf =>
  (i, config) => (i.kind === 'skill' ? folderMark(i.path) : config ? connector?.(i.name, config) : undefined)

/** Whether another item took the place of the one the person clicked, by the mark it has on the disk now. */
const replaced = (ctl: ContextController, e: Entry, item: ContextItem, markOf?: MarkOf) =>
  !!e.mark && !!markOf && (item.kind === 'mcp' || item.kind === 'skill') && markOf(item, item.kind === 'mcp' ? configsOf(ctl.adapters[e.ai!])(item) : null) !== e.mark

/** The id of the entry: the library's id without the `#2` of a repeated name. */
const baseId = (id: string) => id.replace(/#\d+$/, '')

/** The folder of a skill, or the name of a connector: the `id` of its entry. A stashed skill keeps the name of the folder it came from. */
const nameOf = (i: ContextItem) => (i.kind !== 'skill' ? i.name : basename(i.inLibrary && i.lever?.mode === 'file' ? i.lever.path : i.path))

/** An item of the user the window shows: a skill or a connector. */
const shown = (i: ContextItem) => i.scope === 'user' && (i.kind === 'skill' || i.kind === 'mcp')

/**
 * The same name twice in the AI (two of its skill folders, one stashed and one put there again, or two stashed): each one is
 * an entry, and the key of the second also says where it is.
 */
function ownKey(e: Entry, seen: Set<string>, home: string): void {
  if (seen.has(e.key)) e.key += `@${homeTilde(e.place!, home).replace(/\\/g, '/')}`
  seen.add(e.key)
}

/**
 * The entries of the other AIs: one per user skill and one per user MCP connector of each AI present (R1). A folder two
 * AIs read shows once, in the AI that owns it (the one the library lets change it), with the others in `alsoIn`; Claude
 * Code's own skills folder stays Claude Code's. A missing AI gives none; an AI whose read fails gives none and leaves
 * the others as they are.
 */
export function otherAiEntries(ctx: AiCtx & Pick<Ctx, 'skillsDir'>, idx: MatchIndex, byId: Record<string, CatalogItem>, markOf: MarkOf = () => undefined): Entry[] {
  let ctl: ContextController
  let here: readonly Ai[]
  try {
    ctl = aiController(ctx)
    here = ctl.present()
  } catch {
    return []
  }
  const all = Object.values(byId)
  const read: { ai: Ai; items: ContextItem[]; configOf: ReturnType<typeof configsOf> }[] = []
  for (const ai of OTHER_AIS) {
    if (!here.includes(ai)) continue
    try {
      read.push({ ai, items: ctl.items(ai).filter(shown), configOf: configsOf(ctl.adapters[ai]) })
    } catch {
      // an AI that cannot be read gives no entry
    }
  }
  // Who shows each skill folder: the first AI that can change it, else the first that reads it.
  const claudeSkills = pathId(ctx.skillsDir, ctx)
  const owner = new Map<string, Ai>()
  const readers = new Map<string, Ai[]>()
  for (const own of [true, false])
    for (const { ai, items } of read)
      for (const i of items) {
        if (i.kind !== 'skill' || i.inLibrary) continue
        const at = pathId(i.path, ctx)
        if (own === i.manageable && !owner.has(at)) owner.set(at, ai)
        if (own) readers.set(at, [...new Set([...(readers.get(at) ?? []), ai])])
      }
  const out: Entry[] = []
  const seen = new Set<string>()
  for (const { ai, items, configOf } of read)
    for (const i of items) {
      const at = pathId(i.path, ctx)
      if (i.kind === 'skill' && !i.inLibrary && (owner.get(at) !== ai || pathId(dirname(i.path), ctx) === claudeSkills)) continue
      const config = i.kind === 'skill' ? null : configOf(i)
      const e = i.kind === 'skill' ? skillEntry(ai, i, idx, byId) : connectorEntry(ai, i, config, idx, byId, all, ctx.home, ctl.adapters[ai].serverLever?.(i.name))
      ownKey(e, seen, ctx.home)
      const mark = markOf(i, config)
      if (mark) e.mark = mark
      const also = i.kind === 'skill' && !i.inLibrary ? (readers.get(at) ?? []).filter((x) => x !== ai) : []
      out.push(also.length ? { ...e, alsoIn: also } : e)
    }
  return out
}

/** Claude Code's items as the controller sees them, the ones in its library included; none when they cannot be read. */
export function claudeItems(ctx: AiCtx): ContextItem[] {
  try {
    return aiController(ctx).items('claude')
  } catch {
    return []
  }
}

/**
 * Claude Code's skills and connectors kept in the library, by a profile or by `specialist-agent library store`: they left
 * Claude Code's folder and file, so its own read does not see them, and they are what Installed turns back on (scan-installed.md R18).
 * `items` are `claudeItems`; `present` are the keys already in the list. The agents have their own entries (agent-entries.ts). A stashed plugin stays in Claude Code's list, turned off.
 * `markOf`: what tells each one from another of the same name, on or off (R8).
 */
export function storedClaudeEntries(items: readonly ContextItem[], idx: MatchIndex, byId: Record<string, CatalogItem>, present: ReadonlySet<string>, home: string, markOf: MarkOf = () => undefined): Entry[] {
  const all = Object.values(byId)
  const seen = new Set(present)
  return items.flatMap((i) => {
    if (!shown(i) || !i.inLibrary) return []
    const config = i.kind === 'skill' ? null : storedConfig(i.path)
    const e = i.kind === 'skill' ? skillEntry('claude', i, idx, byId) : connectorEntry('claude', i, config, idx, byId, all, home)
    const mark = markOf(i, config)
    if (mark) e.mark = mark
    e.key = e.key.replace(/^claude:/, '')
    ownKey(e, seen, home)
    return [e]
  })
}

/**
 * What the entry allows (R2): on and off through the library, removing only what is outside it. An item the user turned
 * off by hand (`enabled = false` in Codex) is not the library's to turn on.
 */
const can = (i: ContextItem) => ({ toggle: !!i.inLibrary || (i.manageable && i.enabled), remove: i.manageable && !i.inLibrary })

function skillEntry(ai: Ai, i: ContextItem, idx: MatchIndex, byId: Record<string, CatalogItem>): Entry {
  const folder = nameOf(i)
  const git = readGitInfo(realPath(i.path))
  // The link of scan-installed.md R9: by the skill's folder and, without it, by the git repository (R6).
  const bySkill = one(idx.skill.get(folder))
  const itemId = skillItem(idx, folder, git?.url)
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
    ...(i.inLibrary ? { stored: true } : {}),
    version: null,
    commit: git?.commit || null,
    path: i.path,
    place: i.path,
    remote: git?.url || null,
    description: i.description,
    scope: 'user',
    // The library's `cost`: what the skill puts in every conversation while enabled, as `specialist-agent context` shows.
    tokens: i.cost ?? i.tokens,
    can: { ...can(i), update: !!git?.url, open: !i.inLibrary },
  }
}

/** A connector the file no longer has (stashed) shows by the library's description, which carries no secret. */
const configFrom = (description: string): McpConfig => (/^https?:\/\//.test(description) ? { url: description } : { command: description })

/** Where the item is now: its copy in the library, its place in the AI's file, or its folder. Two of the same name differ here. */
const placeOf = (i: ContextItem, home: string) => (i.kind === 'mcp' && !(i.inLibrary && i.lever?.mode === 'json') ? connectorFile(i, home) : null) ?? i.path

/** `c`: its configuration; `usual`: the place a new connector of the AI goes, whose key is the short one. */
function connectorEntry(ai: Ai, i: ContextItem, c: McpConfig | null, idx: MatchIndex, byId: Record<string, CatalogItem>, all: readonly CatalogItem[], home: string, usual?: Lever): Entry {
  const itemId = connectorItem(idx, i.name)
  const file = connectorFile(i, home)
  const elsewhere = file && usual && !samePlace(i.lever, usual)
  // A stashed one shows by its description, which carries no secret.
  const stored = i.inLibrary && i.lever?.mode === 'json'
  return {
    key: `${ai}:mcp:${i.name}${elsewhere ? `@${file}` : ''}`,
    source: 'mcp',
    id: i.name,
    ai,
    name: itemId ? byId[itemId]!.name : i.name,
    itemId,
    kind: 'mcp',
    enabled: i.enabled,
    ...(i.inLibrary ? { stored: true } : {}),
    ...(file ? { file } : {}),
    place: placeOf(i, home),
    scope: 'user',
    ...connectorFields(c && !stored ? c : configFrom(i.description)),
    ...runsOf([c], itemId, all, i.name),
    tokens: i.cost ?? i.tokens,
    // The library does not say it for a stashed one: without the measured tools, the number is the estimate (R18).
    tokensEstimated: i.estimated ?? !i.tools,
    can: { ...can(i), update: false, open: false },
  }
}

/**
 * Turns one item off (into the library) or back on, without creating or removing the router and the connector (R3, R5).
 * The library's own message goes to the log when it refuses, and the step fails. `stops`: why the policy does not let what
 * is there now move. `markOf`: an item that took the place of the clicked one stays as it is (scan-installed.md R8).
 */
export function switchItem(ctl: ContextController, e: Entry, on: boolean, log: Log, T: Texts, stops: (configs: readonly unknown[]) => string[] = () => [], markOf?: MarkOf): { ok: boolean } {
  const ai = e.ai!
  // Claude Code's entries have no AI in the key.
  const id = isOtherAi(e) ? e.key : `claude:${e.key}`
  const item = ctl.items(ai).find((i) => (shown(i) || (i.kind === 'agent' && i.scope === 'user')) && i.kind === e.source && (e.place ? i.scope === 'user' && nameOf(i) === e.id && placeOf(i, ctl.environment.home) === e.place : baseId(i.id) === id) && (on ? !!i.inLibrary : i.manageable && i.enabled && !i.inLibrary))
  if (!item) {
    log('! ' + T.changedSinceRead(e.name, AI_LABEL[ai]))
    return { ok: false }
  }
  // What goes is what is on the disk now, and it may not be what the list said: the policy judges it again.
  const why = stops(item.kind === 'mcp' ? [configsOf(ctl.adapters[ai])(item)] : [])
  if (why.length) {
    for (const x of why) log('! ' + x)
    return { ok: false }
  }
  if (replaced(ctl, e, item, markOf)) {
    log('! ' + T.changedSinceRead(e.name, AI_LABEL[ai]))
    return { ok: false }
  }
  const results = on ? ctl.unstore([item.storedRef!], { ai, noRouter: true, approved: [item.storedRef!] }) : ctl.store([item.id], { ai, noRouter: true })
  const errors = results.flatMap((r) => r.errors)
  for (const x of errors) log('! ' + x.error)
  if (errors.length || !results.length) return { ok: false }
  if (results.some((r) => r.restartNeeded)) log(T.newSession(AI_LABEL[ai]))
  return { ok: true }
}

/** Takes a connector out of the AI's file, with the copy the library keeps first (R8). Returns what brings it back. */
export function removeConnectorOf(ctl: ContextController, e: Entry, log: Log, T: Texts, markOf?: MarkOf): Removed | null {
  const item = ctl.items(e.ai!).find((i) => i.kind === 'mcp' && i.scope === 'user' && i.name === e.id && !i.inLibrary && placeOf(i, ctl.environment.home) === e.place)
  if (!item || replaced(ctl, e, item, markOf)) {
    log('! ' + T.changedSinceRead(e.name, AI_LABEL[e.ai!]))
    return null
  }
  const r = ctl.removeConnector(e.ai!, e.id, item)
  log(T.connectorRemoved(r.file, r.backup))
  log(T.newSession(AI_LABEL[e.ai!]))
  return item.lever ? { id: item.id, name: e.id, ai: e.ai!, ...(e.itemId ? { catalogId: e.itemId } : {}), kind: 'connector', lever: item.lever, copy: r.backup } : null
}

/** Registers a connector in the AI's file; a key that is already there, or stashed, stays as it is (R13). */
export function registerIn(ctl: ContextController, s: { ai: Ai; name: string; config: McpConfig }, log: Log, T: Texts): { ok: boolean } {
  const r = ctl.register(s.ai, s.name, s.config)
  if (r.status === 'created') {
    log(T.registered(s.name, r.file))
    log(T.newSession(AI_LABEL[s.ai]))
  } else log(r.status === 'stored' ? T.registeredStored(s.name, AI_LABEL[s.ai]) : T.registeredExists(s.name, r.file))
  return { ok: true }
}
