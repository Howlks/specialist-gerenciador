// Calculations made from the state: status, counts, usage and what is busy.
import { AI_LABEL, INSTALL_AIS } from '@specialist-agent/core/ais'
import type { CatalogItem } from '../../../shared/catalog'
import { type Ai, type Entry, type ItemStatus, type Job, type JobStep, type OS, type ScanState, type UsageTotals, isAgentEntry, isOtherAi } from '../../../shared/types'
import type { CatalogText } from '../lib/catalog'
import type { Translate } from '../i18n'

const ACTIVE_JOB = ['queued', 'running', 'waiting'] as const
export const isActiveJob = (j: Job) => (ACTIVE_JOB as readonly string[]).includes(j.state)

/** A step that will never run: it comes after one that failed, or the job ended before its turn. One with `skipped` was not needed. */
export const neverRan = (j: Job, st: JobStep) => (st.state === 'skipped' && !st.skipped) || (!isActiveJob(j) && (st.state || 'queued') === 'queued')

/** Items of an update whose new version came in, or still can: not one that failed or was cancelled, where nothing changed. */
export function updatedItems(j: Job): JobStep[] {
  return j.steps.filter((h, i) => {
    if (h.k !== 'header' || !h.key) return false
    const next = j.steps.findIndex((st, n) => n > i && st.k === 'header')
    const steps = j.steps.slice(i + 1, next < 0 ? undefined : next)
    return steps.every((st) => (isActiveJob(j) ? st.state !== 'error' : st.state === 'ok' || st.state === 'manual' || st.skipped))
  })
}

export const statusOf = (scan: ScanState, e: Entry): ItemStatus | null => scan.statuses[e.key]?.status || null

/** What the team policy judges an entry by: its catalog item and the ones its connectors run under another name (core/team-policy.md R21). */
export const policyIds = (e: Entry): string[] => [...(e.itemId ? [e.itemId] : []), ...(e.runs ?? [])]

/** Whether the team policy does not let this item be used (core/team-policy.md R18). */
export const isRefused = (scan: ScanState, e: Entry) => policyIds(e).some((id) => !!scan.policy?.refused[id])

/** Whether "Atualizar" shows: the agent can update it from here, and neither our review nor the policy stops the version it would get (core/team-policy.md R23). */
export const canUpdate = (scan: ScanState, e: Entry) => e.can.update && !scan.noUpdate?.[e.key]

/** The worst warning appears first in the list. */
export const STATUS_RANK: Record<ItemStatus, number> = { discontinued: 4, update: 3, stale: 2, current: 1, unknown: 0 }

/** An entry of an AI other than Claude Code (manager-across-ais.md): no usage, and not "installed" for the Claude Code install. */
export { isAgentEntry, isOtherAi }

/** What Claude Code loads and the usage history can name: plugins, skills, connectors and agents. */
export const isInClaude = (e: Entry) => !isOtherAi(e) && (['plugin', 'skill', 'mcp', 'agent'].includes(e.source) || (isAgentEntry(e) && e.enabled !== null))

/** The kind of an entry for the cache warning (cache-cost-warning.md R6). */
export const cacheKind = (e: Entry) => (isAgentEntry(e) ? 'agent' : e.source === 'plugin' || e.source === 'mcp' ? e.source : 'skill')

/** Every AI of the core's list, in its order, with the names their makers use (filters-and-search.md R23). */
export const ENTRY_AIS: readonly Ai[] = INSTALL_AIS
export { AI_LABEL }

/** The entry is in the AI: its own, one of a folder that AI also reads, or one that belongs to no AI (a program, "já tenho"). */
export const isInAi = (e: Entry, ai: Ai) => !e.ai || e.ai === ai || !!e.alsoIn?.includes(ai)

/** Catalog items installed for an install that goes to `ai`: an item only another AI has does not count (manage-cursor-and-codex.md R17). */
export const installedIds = (entries: readonly Entry[], ai: Ai) => new Set(entries.filter((e) => isInAi(e, ai)).map((e) => e.itemId).filter((x): x is string => !!x))

export function busyKeys(jobs: Job[], pending: ReadonlySet<string>) {
  const s = new Set(pending)
  for (const j of jobs) if (isActiveJob(j)) j.targets.forEach((k) => s.add(k))
  return s
}

export const activeJobs = (jobs: Job[]) => jobs.filter(isActiveJob).length

export function counts(scan: ScanState, entries: readonly Entry[] = scan.entries) {
  // upAllowed: the ones with an update that can be updated from here (canUpdate), the ones "Atualizar tudo" sends.
  const n = { all: entries.length, up: 0, upAllowed: 0, off: 0, dead: 0, stale: 0 }
  for (const e of entries) {
    const s = statusOf(scan, e)
    if (s === 'update') n.up++
    if (s === 'update' && canUpdate(scan, e)) n.upAllowed++
    if (s === 'discontinued') n.dead++
    if (s === 'stale') n.stale++
    if (e.enabled === false) n.off++
  }
  return n
}

/** Name in the chosen language. When a catalog item brings several plugins, shows which one it is. */
export function nameOf(e: Entry, entries: Entry[], byId: Record<string, CatalogItem>, c: CatalogText): string {
  const m = e.itemId ? byId[e.itemId] : null
  if (!m) return (c.lang === 'en' && e.newer?.nameEn) || e.name
  const twins = e.source === 'plugin' && entries.filter((x) => x.itemId === e.itemId && x.source === 'plugin').length > 1
  return twins ? `${c.tx(m, 'name')} · ${e.id.split('@')[0]}` : c.tx(m, 'name')
}

export const typeOf = (e: Entry) => (['plugin', 'mod', 'skill', 'agent', 'mcp', 'rule'].includes(e.kind) ? e.kind : 'app')

const hasInventory = (e: Entry) => {
  const inv = e.inventory
  return !!inv && !!(inv.skills.length || inv.commands.length || inv.agents.length || inv.mcp.length)
}

const connector = (s: string) => 'plugin:' + s.replace(/[^\w-]/g, '_') // connector: "<plugin>_<server>", as Claude Code calls it

/** Usage of an installed thing (usage.md, R9 and R10). `installed` is the whole list, for the fallback of R9. */
export function usageOf(e: Entry, tt: UsageTotals | null | undefined, installed: readonly Entry[] = []): { uses: number; last: string | null; folders?: Record<string, number> } | null {
  // No usage history is read for Cursor and Codex, and Claude Code's is never theirs by name (manager-across-ais.md R10).
  if (!tt || isOtherAi(e)) return null
  const keys = new Set<string>()
  if (e.source === 'plugin') {
    if (e.kind === 'mod' || !hasInventory(e)) return null
    const name = e.id.split('@')[0]
    // With no connector read in the inventory, any connector with the plugin name counts (fallback: a plugin in use does not become "sem uso"),
    // except the keys of another installed plugin whose name starts with this one and "_": `plugin:meu_x_srv` is plugin meu_x's, not meu's.
    const fallback = !e.inventory?.mcp.length ? connector(name + '_') : null
    const longer = fallback ? installed.filter((x) => x.source === 'plugin').map((x) => connector(x.id.split('@')[0] + '_')).filter((p) => p.length > fallback.length && p.startsWith(fallback)) : []
    const fromFallback = (k: string) => !!fallback && k.startsWith(fallback) && !longer.some((p) => k.startsWith(p))
    for (const k of Object.keys(tt.last)) if (k.startsWith(`skill:${name}:`) || k.startsWith(`cmd:${name}:`) || k.startsWith(`agent:${name}:`) || fromFallback(k)) keys.add(k)
    for (const s of e.inventory?.skills || []) keys.add('skill:' + s)
    for (const c of e.inventory?.commands || []) keys.add('cmd:' + c)
    for (const a of e.inventory?.agents || []) keys.add('agent:' + a)
    for (const m of e.inventory?.mcp || []) keys.add(connector(`${name}_${m}`))
  } else if (e.source === 'skill') {
    keys.add('skill:' + e.id)
    keys.add('cmd:' + e.id)
  } else if (e.source === 'mcp') keys.add('mcp:' + e.id)
  else if (isAgentEntry(e) && e.enabled !== null) {
    // The history has the name of the agent that was called, the one in its header.
    for (const a of e.source === 'agent' ? [e.name] : e.inventory?.agents || []) keys.add('agent:' + a)
  } else return null
  let uses = 0
  // By project folder, when the agent sends it (system-tips.md R10).
  const folders: Record<string, number> | undefined = tt.perFolder ? {} : undefined
  let last: string | null = null
  for (const k of keys) {
    uses += tt.count[k] || 0
    if (folders) for (const [f, n] of Object.entries(tt.perFolder![k] ?? {})) folders[f] = (folders[f] || 0) + n
    const l = tt.last[k]
    if (l && (!last || l > last)) last = l
  }
  return folders ? { uses, last, folders } : { uses, last }
}

/**
 * Only what weighs on the context goes into the "sem uso" list: skills, agents and connectors. A standalone skill that
 * costs 0 tokens (Claude Code leaves it out of its listing) weighs nothing, so it stays out.
 */
export function idleEligible(e: Entry) {
  if (!isInClaude(e) || !e.can.toggle || e.enabled === false) return false
  if (e.source === 'skill' || isAgentEntry(e)) return e.tokens !== 0
  if (e.source !== 'plugin') return true
  const inv = e.inventory
  return e.kind !== 'mod' && !!inv && !!(inv.skills.length || inv.agents.length || inv.mcp.length)
}

/** What goes into the context share (usage.md R24): an enabled standalone skill, agent, plugin with an inventory (not a mod) or connector. */
export function weighsOnContext(e: Entry) {
  // The share is of Claude Code's context: a Cursor or Codex item weighs on its own AI (manager-across-ais.md R10).
  if (!isInClaude(e) || e.enabled === false) return false
  return e.source !== 'plugin' || (e.kind !== 'mod' && hasInventory(e))
}

/**
 * The tokens the enabled items take before the first message, with the R13 numbers (usage.md R24): `outside` has no number
 * and stays out of the sum; `measuring` is a plugin whose `claude plugin details` has not answered yet (`toLoad`: not asked yet).
 */
export function contextTokens(entries: readonly Entry[], details: Readonly<Record<string, { tokens: number | null } | null>>) {
  let tokens = 0
  let outside = 0
  let measuring = 0
  const toLoad: string[] = []
  for (const e of entries) {
    if (!weighsOnContext(e)) continue
    if (e.source !== 'plugin') {
      if (typeof e.tokens === 'number') tokens += e.tokens
      else outside++
    } else {
      const d = details[e.key]
      // A plugin Claude Code measured at 0 tokens has an estimate, 0, like a 0-token skill: it is in the sum, not left out.
      const n = typeof d?.tokens === 'number' ? d.tokens : e.tokens || null
      if (n !== null) tokens += n
      else if (d === undefined || d === null) {
        measuring++
        if (d === undefined) toLoad.push(e.key)
      } else outside++
    }
  }
  return { tokens, outside, measuring, toLoad }
}

export const idleEntries = (entries: Entry[], t30: UsageTotals | null | undefined) =>
  t30 ? entries.filter(idleEligible).filter((e) => (usageOf(e, t30, entries)?.uses || 0) === 0) : []

/** How many skills can be taken to the web. A Cursor or Codex skill is not offered (manager-across-ais.md R11). */
export const webSkills = (e: Entry) => (isOtherAi(e) ? 0 : e.source === 'skill' ? 1 : e.source === 'plugin' ? e.inventory?.skills.length || 0 : 0)

/** A path with `~` in place of the home folder (any case and slash on Windows). */
export function tildePath(path: string, home: string | null | undefined): string {
  if (!home) return path
  const h = home.replace(/[\\/]+$/, '')
  const win = /^[a-z]:[\\/]/i.test(h) || h.startsWith('\\\\')
  const same = win ? path.slice(0, h.length).toLowerCase() === h.toLowerCase() : path.startsWith(h)
  return same && (path.length === h.length || /[\\/]/.test(path[h.length]!)) ? '~' + path.slice(h.length) : path
}

/** What each AI other than Claude Code loads in every conversation: its enabled items, the heaviest first (manage-cursor-and-codex.md R19). */
export function weightByAi(entries: readonly Entry[]) {
  return ENTRY_AIS.filter((ai) => ai !== 'claude').flatMap((ai) => {
    const list = entries.filter((e) => e.ai === ai && e.enabled !== false && e.can.toggle).sort((x, y) => (y.tokens || 0) - (x.tokens || 0))
    return list.length ? [{ ai, list, tokens: list.reduce((n, e) => n + (e.tokens || 0), 0) }] : []
  })
}

/** Tokens for the screen: exact only for a measured connector; everything else is an estimate. */
export const tokensText = (e: Entry, tokens: number, fmt: (n: number) => string) => (e.source === 'mcp' && e.tokensEstimated === false ? '' : '~') + fmt(tokens)

/** The source line under the name. `home` puts `~` in the folder of another AI's skill (manager-across-ais.md R9). */
export function sourceLine(e: Entry, t: Translate, home?: string | null): string {
  if (isOtherAi(e)) {
    // A folder more than one AI reads says so: switching it off or removing it counts in each one.
    // With more than two, the line gives the count: the drawer and the remove modal have the names.
    const also = e.alsoIn || []
    const ai = AI_LABEL[e.ai!] + (also.length > 1 ? ' + ' + t('src.moreAis', also.length) : also.length ? ' + ' + AI_LABEL[also[0]!] : '')
    // Two of the same name in one AI may be in two files: the line says which.
    const file = (e.stored && e.file && e.description ? ' · ' + e.description : '') + (e.file ? ' · ' + e.file : '')
    if (e.stored) return `${ai} · ${t('src.stored')}${file}`
    if (e.source === 'mcp') return `${ai} · ${t('src.mcp')} · ${e.description || e.transport || ''}${file}`
    return `${ai} · ${tildePath(e.path || e.id, home)}`
  }
  if (e.source === 'plugin') return e.id
  if (e.stored) return `${AI_LABEL.claude} · ${t('src.stored')}`
  if (e.source === 'skill') return (e.enabled === false ? t('src.disabledSkill') : '~/.claude/skills/') + e.id
  if (e.source === 'agent') return e.path ? tildePath(e.path, home) : `~/.claude/agents/${e.id.replace(/:/g, '/')}.md`
  if (e.source === 'mcp') return `${t('src.mcp')} · ${e.description || e.transport || ''}`
  if (e.source === 'folder') return 'SpecialistAgent/' + e.id
  if (e.source === 'program') return e.npm ? 'npm · ' + e.npm : e.path || t('src.program')
  if (e.source === 'manual') return t('src.manual')
  return ''
}

/** The key of the text that says what remove does. System program: the path of each system (only Windows opens the list). */
export function removeNote(e: Entry, os: OS): string {
  if (isOtherAi(e) && e.source === 'mcp') return 'rm.mcpOther'
  if (e.source === 'folder' && isAgentEntry(e)) return 'rm.agentItem'
  if (e.source !== 'program') return 'rm.' + e.source
  if (e.npm) return 'rm.programNpm'
  return os === 'win' ? 'rm.program' : os === 'mac' ? 'rm.programMac' : 'rm.programLinux'
}

export const versionText = (e: Entry) =>
  e.version && e.version !== 'latest' ? 'v' + e.version.replace(/^v/, '') : e.version === 'latest' ? 'latest' : e.commit ? e.commit.slice(0, 7) : '—'

/** Tabs of Installed: what can be switched on and off, and the rest (programs, folders and items marked by hand). */
/** The Installed tabs; hooks holds the Claude Code hooks and permission rules, not entries (hooks-and-permissions.md). */
export type InstalledTab = 'switchable' | 'other' | 'hooks'

/** Installed tab of an entry. */
export const tabOf = (e: Entry): Exclude<InstalledTab, 'hooks'> => (e.can.toggle || isOtherAi(e) ? 'switchable' : 'other')

/** First check: a check is running and no entry has a status yet (the screen shows the panel, not the list). */
export const isFirstCheck = (scan: ScanState) => scan.checking && scan.entries.length > 0 && !scan.entries.some((e) => statusOf(scan, e))
