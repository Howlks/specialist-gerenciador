// The context budget (core/context-budget.md): what loads in every conversation of an AI, against a ceiling, and what to stash
// to fit. It only reads: no network, no disk change. The numbers are the inventory's, the library's own estimate.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PROJECT_MANIFEST_FILE, type Ai, type ContextItem } from 'specialist-context'
import { heldItems, type PolicySource } from '../policy.ts'
import type { CatalogItem } from '../types.ts'
import { USAGE_INDEX_FILE, readUsageIndex, usesOfItem, usesSince } from '../usage-index.ts'
import { pinMatch, type ContextController } from './context-controller.ts'
import { PLAIN_ID, namesOnly } from './recommend.ts'

export type BudgetController = Pick<ContextController, 'context' | 'profilesConfig' | 'restore' | 'recommendations' | 'environment' | 'root'>

/** The default ceiling: 5% of a 200,000-token window, the smallest one of these AIs. An AI outside the table has none. */
export const DEFAULT_BUDGET: Readonly<Partial<Record<Ai, number>>> = { claude: 10_000, cursor: 10_000, codex: 10_000 }
/** The most items listed: the answer itself weighs on the conversation. */
export const MAX_LISTED = 25
/** The usage the proposal looks at, and how old the manager's index may be to count. */
export const USAGE_DAYS = 30
const FRESH_DAYS = 7
const DAY = 864e5

export interface Budget {
  tokens: number
  /** Where it comes from: the project's specialist.json, the person's profiles.json, or the default. */
  source: 'project' | 'profiles' | 'default'
}

const isBudget = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0

/** A JSON object of the disk, or null: a missing or broken file is no answer, not an error. */
function readObject(file: string): Record<string, unknown> | null {
  try {
    const text = readFileSync(file, 'utf8')
    const v = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** The ceiling of an AI: the project's, then the person's, then the default; null without one. */
export function budgetOf(ctl: Pick<BudgetController, 'profilesConfig' | 'environment'>, ai: Ai): Budget | null {
  const { project } = ctl.environment
  const own = project ? (readObject(join(project, PROJECT_MANIFEST_FILE))?.budget as Record<string, unknown> | null | undefined)?.[ai] : undefined
  if (isBudget(own)) return { tokens: own, source: 'project' }
  const config = ctl.profilesConfig().budget?.[ai]
  if (isBudget(config)) return { tokens: config, source: 'profiles' }
  const standard = DEFAULT_BUDGET[ai]
  return standard ? { tokens: standard, source: 'default' } : null
}

export interface ListedItem {
  id: string
  name: string
  kind: string
  /** What it loads now (0 when off) and what it weighs when on. */
  tokens: number
  cost: number
  enabled: boolean
  inLibrary: boolean
}

export interface BudgetProposal {
  items: { id: string; name: string; kind: string; tokens: number; uses: number | null }[]
  /** The sum of the items, and the total after stashing them. */
  tokens: number
  totalAfter: number
  /** False when everything that can go is in the list and the total is still above the ceiling. */
  fits: boolean
  command: string
  undo: string
}

export interface ContextStatus {
  ai: Ai
  /** What loads in every conversation now, in tokens. */
  total: number
  budget: Budget | null
  profile: string | null
  /** With an active profile, the total before it. */
  beforeProfile: number | null
  items: ListedItem[]
  /** How many more items weigh something, beyond the ones listed. */
  more: number
  library: { items: number; tokens: number }
  /** Days of Claude Code history behind `uses`; null when the manager has not read it lately. */
  usageDays: number | null
  proposal: BudgetProposal | null
  /** Tool search is off in Claude Code, so connectors load whole. */
  toolSearch: string | null
}

export interface ContextStatusOptions {
  policy?: readonly PolicySource[]
  policyItems?: Record<string, CatalogItem>
  now?: number
}

const localDay = (at: number) => {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Uses by key in the last 30 days, from the index the manager keeps; null for another AI, or without a recent index. */
function recentUses(root: string, ai: Ai, now: number): Record<string, number> | null {
  if (ai !== 'claude') return null
  const index = readUsageIndex(readObject(join(root, USAGE_INDEX_FILE)))
  const at = Date.parse(index?.updatedAt ?? '')
  return index && now - at <= FRESH_DAYS * DAY ? usesSince(index, localDay(now - (USAGE_DAYS - 1) * DAY)) : null
}

/** What to stash to fit: the least used first, then the heaviest, up to the first one that reaches the ceiling. */
function propose(items: readonly ContextItem[], total: number, budget: number, ai: Ai, uses: Record<string, number> | null, stays: (i: ContextItem) => boolean): BudgetProposal | null {
  const used = (i: ContextItem) => (uses ? usesOfItem(i, uses) : 0)
  const can = items
    .filter((i) => i.manageable && i.enabled && !i.inLibrary && i.tokens > 0 && !i.hasHooks && !namesOnly(i) && PLAIN_ID.test(i.id) && !stays(i))
    .sort((a, b) => used(a) - used(b) || b.tokens - a.tokens || a.id.localeCompare(b.id))
  const chosen: ContextItem[] = []
  let left = total
  for (const i of can) {
    if (left <= budget) break
    chosen.push(i)
    left -= i.tokens
  }
  if (!chosen.length) return null
  const line = (verb: string) => `specialist-agent library ${verb} ${chosen.map((i) => i.id).join(' ')} --ai ${ai}`
  return {
    items: chosen.map((i) => ({ id: i.id, name: i.name, kind: i.kind, tokens: i.tokens, uses: uses ? used(i) : null })),
    tokens: total - left,
    totalAfter: left,
    fits: left <= budget,
    command: line('store'),
    undo: line('return'),
  }
}

export function contextStatus(ctl: BudgetController, ai: Ai, { policy = [], policyItems = {}, now = Date.now() }: ContextStatusOptions = {}): ContextStatus {
  const [summary] = ctl.context([ai])
  const { items, total, library, profile } = summary!
  const budget = budgetOf(ctl, ai)
  const uses = recentUses(ctl.root, ai, now)
  const pinned = pinMatch(ctl.profilesConfig().pinned)
  const stays = (i: ContextItem) => pinned(i) || (!!i.catalogId && heldItems([i.catalogId], policyItems, policy).length > 0)
  const before = profile ? ctl.restore(ai, { simulate: true }) : null
  const cost = (i: ContextItem) => i.cost ?? i.tokens
  const weighing = items.filter((i) => cost(i) > 0)
  return {
    ai,
    total,
    budget,
    profile,
    beforeProfile: before ? total - before.savings : null,
    items: weighing.slice(0, MAX_LISTED).map((i) => ({ id: i.id, name: i.name, kind: i.kind, tokens: i.tokens, cost: cost(i), enabled: i.enabled, inLibrary: !!i.inLibrary })),
    more: Math.max(0, weighing.length - MAX_LISTED),
    library,
    usageDays: uses ? USAGE_DAYS : null,
    proposal: budget && total > budget.tokens ? propose(items, total, budget.tokens, ai, uses, stays) : null,
    toolSearch: ctl.recommendations([summary!]).find((r) => r.text.startsWith('ENABLE_TOOL_SEARCH'))?.text ?? null,
  }
}
