// The advisor (`core/advisor.md`): for a task the person describes, what to turn on from the library, what to stash and what
// to install from the catalog, each with the reason and its token weight. It only reads: no network, no disk change. The
// profile and the plan are the specialist-context library's; what to install is the answer of the catalog search.
import { terms, type Ai, type ContextItem, type Profile } from 'specialist-context'
import { AI_KINDS, INSTALL_AIS, type InstallAi } from '../ai-recipe.ts'
import { isAdvancedItem, securityLevel } from '../catalog.ts'
import { isBlockedItem, itemAttributes, securityLabel, type SecurityLabel } from '../filters.ts'
import { itemSteps } from '../plan.ts'
import { heldItems, refusedItems, withoutRefused, type PolicySource } from '../policy.ts'
import { isPrivate } from '../private-catalog.ts'
import { searchRequest } from '../request-search.ts'
import type { Catalog, CatalogItem, OS } from '../types.ts'
import type { ContextController } from './context-controller.ts'
import { projectDependencies, projectSignal } from './project-signal.ts'

/** What the advisor reads from the controller. */
export type AdvisorController = Pick<ContextController, 'find' | 'items' | 'profiles' | 'profilePlan'>

/** The most items per list: the AI reads them out to a person. */
export const MAX_CHANGES = 10
export const MAX_INSTALL = 5

export interface AdvisedItem {
  id: string
  name: string
  kind: string
  reason: string
  /** What it weighs in every conversation while it is on. */
  tokens: number
}

export interface AdvisedChange {
  items: AdvisedItem[]
  /** How many more items the profile would change, beyond the ones listed. */
  more: number
  /** The sum of the listed items. */
  tokens: number
  /** The exact command the person runs to do it, and the one that takes it back. */
  command: string
  undo: string
}

export interface AdvisedInstall {
  id: string
  name: string
  kind: string
  /** Goes into the AI (plugin, mod, skill, connector); false is a program that runs next to it. */
  insideAi: boolean
  reason: string
  /** The catalog's estimate of what it weighs in every conversation, or null without one. */
  tokens: number | null
  /** The level of the security analysis, or null when the item was not analyzed. */
  security: string | null
  securityLabel: SecurityLabel | null
  /** From the person's private catalog, which nobody analyzed. */
  private?: true
}

export interface Recommendation {
  profile: { id: string; name: string } | null
  /** Without a task: the dependencies of the open project that point to the profile, and the profiles in a tie. */
  project?: { dependencies: string[]; tie: { id: string; name: string }[] }
  /** What loads in every conversation now, in tokens. */
  tokensNow: number
  turnOn: AdvisedChange | null
  stash: AdvisedChange | null
  install: AdvisedInstall[]
}

export interface RecommendOptions {
  ai: Ai
  os: OS
  catalog: Catalog | null
  /** The language of the item names (default Portuguese, as in the catalog). */
  lang?: 'pt' | 'en'
  /** The open project's folder: with an empty task, its package.json picks the profile. */
  project?: string | null
  /** The policies that apply (`core/team-policy.md` R16): what they refuse is never suggested, and what they require is never stashed. */
  policy?: readonly PolicySource[]
  /** The items the policy judges by, when the computer knows more than `catalog` shows (a private catalog hidden from the AI). */
  policyItems?: Record<string, CatalogItem>
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** The words of the task, as the person wrote them, that the item has in its name, categories or description. */
export function taskWords(m: CatalogItem, task: string, categories: Record<string, string>[] = []): string[] {
  const en = (m.en ?? {}) as Record<string, unknown>
  const cats = m.cats.flatMap((id) => [id, ...categories.map((names) => text(names[id]))])
  const has = new Set(terms([m.name, m.id, m.sub, m.what, en.name, en.sub, en.what, ...cats].map(text).join(' ')))
  const seen = new Set<string>()
  // Word by word, so the reason cites the person's own word and not its stem.
  return task.split(/[\s,.;:!?()"]+/).filter((word) => {
    const found = terms(word).filter((term) => has.has(term) && !seen.has(term))
    found.forEach((term) => seen.add(term))
    return found.length > 0
  })
}
/** The catalog's category names, in Portuguese and in English. */
const categoryNames = (cat: Catalog): Record<string, string>[] => {
  const en = (cat.en as { categories?: Record<string, string> } | undefined)?.categories
  return [cat.categories ?? {}, en ?? {}]
}

/** The AI as the catalog's "works with" filter names it. */
const targetOf = (ai: Ai): string => (ai === 'claude' ? 'claude-code' : ai)

/** What `search_catalog` answers for the same words, in the same order, without what this AI cannot install or should not be told to: the two tools never disagree. */
function installAdvice(cat: Catalog, task: string, installed: ReadonlySet<string>, { ai, os, lang, policy = [] }: RecommendOptions, judged: Record<string, CatalogItem>): AdvisedInstall[] {
  const names = categoryNames(cat)
  const { packs, items } = searchRequest(task, cat, { allowed: withoutRefused(cat, judged, policy) })
  const advice: AdvisedInstall[] = []
  for (const m of items) {
    if (advice.length === MAX_INSTALL) break
    if (installed.has(m.id.toLowerCase()) || isBlockedItem(m) || securityLevel(m) === 'risk' || isAdvancedItem(m, cat.packs)) continue
    // A plugin, a skill, a connector or an agent must work in this AI; a program runs next to any of them.
    // A rule installs with a command of its own, after the person reads the whole text (core/rules-in-catalog.md R2).
    if (m.kind === 'rule') continue
    const insideAi = AI_KINDS.includes(m.kind) || m.kind === 'agent'
    if (insideAi && !itemAttributes(m, cat).target.includes(targetOf(ai))) continue
    // Only what has an install for this system and this AI.
    const into = (INSTALL_AIS as readonly string[]).includes(ai) ? (ai as InstallAi) : undefined
    if (itemSteps(m, { os, base: '', home: '', torch: 'cpu', seen: new Set(), ai: into }).status === 'skip') continue
    const words = taskWords(m, task, names)
    const pack = packs.find((p) => p.mods.includes(m.id))
    const reason = `Matches the task${words.length ? ` (${words.join(', ')})` : ''}${pack ? `, and is in the "${text((pack.en as Record<string, unknown> | undefined)?.name) || pack.name}" pack` : ''}.`
    const name = (lang === 'en' && text((m.en as Record<string, unknown> | undefined)?.name)) || m.name
    advice.push({ id: m.id, name, kind: m.kind, insideAi, reason, tokens: typeof m.tok === 'number' ? m.tok : null, security: securityLevel(m), securityLabel: securityLabel(m), ...(isPrivate(m) ? { private: true as const } : {}) })
  }
  return advice
}
/** Ids that go into a command line as they are, in any terminal, and never as an option (`--all`). An item with another id is only counted. */
export const PLAIN_ID = /^\w[\w:@.#/+-]*$/

function change(items: readonly ContextItem[], reason: string, ai: Ai, action: 'return' | 'store'): AdvisedChange | null {
  const weight = (i: ContextItem) => i.cost ?? i.tokens
  const sorted = [...items].sort((a, b) => weight(b) - weight(a) || a.id.localeCompare(b.id))
  const shown = sorted.filter((i) => PLAIN_ID.test(i.id)).slice(0, MAX_CHANGES)
  if (!shown.length) return null
  const ids = shown.map((i) => i.id).join(' ')
  const command = (verb: string) => `specialist-agent library ${verb} ${ids} --ai ${ai}`
  return {
    items: shown.map((i) => ({ id: i.id, name: i.name, kind: i.kind, reason, tokens: weight(i) })),
    more: sorted.length - shown.length,
    tokens: shown.reduce((n, i) => n + weight(i), 0),
    command: command(action),
    undo: command(action === 'return' ? 'store' : 'return'),
  }
}

/** A connector whose tools the AI only lists by name: stashing it saves next to nothing. */
export const namesOnly = (i: ContextItem) => i.kind === 'mcp' && typeof i.fullTokens === 'number' && i.tokens < i.fullTokens

/** What to turn on, stash and install for the task, or without one what to turn on and stash for the open project. Without a profile that fits, nothing is turned on or stashed. */
export function recommend(ctl: AdvisorController, task: string, options: RecommendOptions): Recommendation {
  const { ai, catalog, policy = [] } = options
  const judged: Record<string, CatalogItem> = { ...Object.fromEntries((catalog?.items ?? []).map((m) => [m.id, m])), ...options.policyItems }
  const refused = (i: ContextItem) => !!i.catalogId && refusedItems([i.catalogId], judged, policy).length > 0
  const held = (i: ContextItem) => !!i.catalogId && heldItems([i.catalogId], judged, policy).length > 0
  const items = ctl.items(ai)
  const signal = task.trim() ? null : projectSignal(projectDependencies(options.project ?? null), ctl.profiles())
  const found = signal ? { items: [], profile: signal.profile } : ctl.find(task, { ai, limit: items.length + 1, all: true })
  const profile = found.profile ? ctl.profiles().find((p) => p.id === found.profile!.id) ?? null : null
  const installed = new Set(items.flatMap((i) => (i.catalogId ? [i.catalogId.toLowerCase()] : [])))
  let turnOn: AdvisedChange | null = null
  let stash: AdvisedChange | null = null
  if (profile) {
    const plan = ctl.profilePlan(profile, ai)
    turnOn = change(plan.enable.filter((i) => !refused(i)), `Fits the "${profile.name}" profile and is off, in the library.`, ai, 'return')
    // What the task itself finds stays on, even outside the profile.
    const useful = new Set(found.items.map((i) => i.id))
    const partOfUseful = (i: ContextItem) => useful.has(i.id) || !!i.parts?.some((p) => useful.has(p.id))
    stash = change(plan.store.filter((i) => !partOfUseful(i) && !namesOnly(i) && !held(i)), `Is on in every conversation and ${signal ? 'does not match' : 'matches neither the task nor'} the "${profile.name}" profile${signal ? ' of this project' : ''}.`, ai, 'store')
  }
  return {
    profile: profile && { id: profile.id, name: profile.name },
    ...(signal ? { project: { dependencies: signal.dependencies, tie: signal.tie.map(({ id, name }) => ({ id, name })) } } : {}),
    tokensNow: items.reduce((n, i) => n + (i.enabled ? i.tokens : 0), 0),
    turnOn,
    stash,
    install: catalog ? installAdvice(catalog, task, installed, options, judged) : [],
  }
}
