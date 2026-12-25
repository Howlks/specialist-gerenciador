// The advisor (`core/advisor.md`): for a task the person describes, what to turn on from the library, what to stash and what
// to install from the catalog, each with the reason and its token weight. It only reads: no network, no disk change. The
// profile, the plan and the matching rule are the specialist-context library's; the catalog side is here.
import { matches, terms, type Ai, type ContextItem, type Profile } from 'specialist-context'
import { AI_KINDS, INSTALL_AIS, type InstallAi } from '../ai-recipe.ts'
import { isAdvancedItem, securityLevel } from '../catalog.ts'
import { isBlockedItem, itemAttributes, securityLabel, type SecurityLabel } from '../filters.ts'
import { itemSteps } from '../plan.ts'
import type { Catalog, CatalogItem, OS } from '../types.ts'
import type { ContextController } from './context-controller.ts'
import { projectDependencies, projectSignal } from './project-signal.ts'

/** What the advisor reads from the controller. */
export type AdvisorController = Pick<ContextController, 'find' | 'items' | 'profiles' | 'profilePlan'>

/** The most items per list: the AI reads them out to a person. */
export const MAX_CHANGES = 10
export const MAX_INSTALL = 5
/** Points an item needs. Without a profile that fits it, also two different words of the task: one in common is not enough. */
const MIN_POINTS = 2
const MIN_WORDS_ALONE = 2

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
  /** The open project's folder: with an empty task, its package.json picks the profile. */
  project?: string | null
}

const text = (v: unknown): string => (typeof v === 'string' ? v : '')

/** The words of the task found in an item: in its name or categories (2 points each), or in its description (1). */
export function taskMatch(m: CatalogItem, task: string, categories: Record<string, string>[] = []): { points: number; words: string[] } {
  const en = (m.en ?? {}) as Record<string, unknown>
  const cats = m.cats.flatMap((id) => [id, ...categories.map((names) => text(names[id]))])
  const strong = new Set(terms([m.name, m.id, text(en.name), ...cats].join(' ')))
  const weak = new Set(terms([m.sub, m.what, en.sub, en.what].map(text).join(' ')))
  const words: string[] = []
  const seen = new Set<string>()
  let points = 0
  // Word by word, so the reason cites the person's own word and not its stem.
  for (const word of task.split(/[\s,.;:!?()"]+/).filter(Boolean))
    for (const term of terms(word)) {
      if (seen.has(term)) continue
      seen.add(term)
      const worth = strong.has(term) ? 2 : weak.has(term) ? 1 : 0
      if (!worth) continue
      points += worth
      if (!words.includes(word)) words.push(word)
    }
  return { points, words }
}

/** The catalog's category names, in Portuguese and in English. */
const categoryNames = (cat: Catalog): Record<string, string>[] => {
  const en = (cat.en as { categories?: Record<string, string> } | undefined)?.categories
  return [cat.categories ?? {}, en ?? {}]
}

/** The AI as the catalog's "works with" filter names it. */
const targetOf = (ai: Ai): string => (ai === 'claude' ? 'claude-code' : ai)

function installAdvice(cat: Catalog, task: string, profile: Profile | null, installed: ReadonlySet<string>, { ai, os }: RecommendOptions): AdvisedInstall[] {
  const names = categoryNames(cat)
  const packs = cat.packs
  const rows = cat.items.flatMap((m) => {
    if (installed.has(m.id.toLowerCase()) || isBlockedItem(m) || securityLevel(m) === 'risk' || isAdvancedItem(m, packs)) return []
    // A plugin, a skill or a connector must work in this AI; a program runs next to any of them.
    const insideAi = AI_KINDS.includes(m.kind)
    if (insideAi && !itemAttributes(m, cat).target.includes(targetOf(ai))) return []
    const { points, words } = taskMatch(m, task, names)
    const themes = packs.filter((p) => p.theme && p.mods.includes(m.id)).map((p) => p.theme!)
    const inProfile = !!profile && matches(profile, { id: m.id, name: m.name, description: text(m.sub), tags: [...m.cats, ...themes], catalogId: m.id })
    if (points < MIN_POINTS || (!inProfile && words.length < MIN_WORDS_ALONE)) return []
    // Only what has an install for this system and this AI.
    const into = (INSTALL_AIS as readonly string[]).includes(ai) ? (ai as InstallAi) : undefined
    if (itemSteps(m, { os, base: '', home: '', torch: 'cpu', seen: new Set(), ai: into }).status === 'skip') return []
    const pack = profile ? packs.find((p) => p.theme && profile.categories.includes(p.theme) && p.mods.includes(m.id)) : undefined
    const reason = `Matches the task (${words.join(', ')})${pack ? `, and is in the "${text((pack.en as Record<string, unknown> | undefined)?.name) || pack.name}" pack` : ''}.`
    const advice: AdvisedInstall = { id: m.id, name: m.name, kind: m.kind, insideAi, reason, tokens: typeof m.tok === 'number' ? m.tok : null, security: securityLevel(m), securityLabel: securityLabel(m) }
    return [{ advice, points, inPack: pack ? 1 : 0, stars: m.gh?.stars || 0 }]
  })
  rows.sort((a, b) => b.points - a.points || Number(b.advice.insideAi) - Number(a.advice.insideAi) || b.inPack - a.inPack || b.stars - a.stars || a.advice.id.localeCompare(b.advice.id))
  return rows.slice(0, MAX_INSTALL).map((r) => r.advice)
}

/** Ids that go into a command line as they are, in any terminal. An item with another id is only counted. */
const PLAIN_ID = /^[\w:@.#/+-]+$/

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
const namesOnly = (i: ContextItem) => i.kind === 'mcp' && typeof i.fullTokens === 'number' && i.tokens < i.fullTokens

/** What to turn on, stash and install for the task, or without one what to turn on and stash for the open project. Without a profile that fits, nothing is turned on or stashed. */
export function recommend(ctl: AdvisorController, task: string, options: RecommendOptions): Recommendation {
  const { ai, catalog } = options
  const items = ctl.items(ai)
  const signal = task.trim() ? null : projectSignal(projectDependencies(options.project ?? null), ctl.profiles())
  const found = signal ? { items: [], profile: signal.profile } : ctl.find(task, { ai, limit: items.length + 1, all: true })
  const profile = found.profile ? ctl.profiles().find((p) => p.id === found.profile!.id) ?? null : null
  const installed = new Set(items.flatMap((i) => (i.catalogId ? [i.catalogId.toLowerCase()] : [])))
  let turnOn: AdvisedChange | null = null
  let stash: AdvisedChange | null = null
  if (profile) {
    const plan = ctl.profilePlan(profile, ai)
    turnOn = change(plan.enable, `Fits the "${profile.name}" profile and is off, in the library.`, ai, 'return')
    // What the task itself finds stays on, even outside the profile.
    const useful = new Set(found.items.map((i) => i.id))
    const partOfUseful = (i: ContextItem) => useful.has(i.id) || !!i.parts?.some((p) => useful.has(p.id))
    stash = change(plan.store.filter((i) => !partOfUseful(i) && !namesOnly(i)), `Is on in every conversation and ${signal ? 'does not match' : 'matches neither the task nor'} the "${profile.name}" profile${signal ? ' of this project' : ''}.`, ai, 'store')
  }
  return {
    profile: profile && { id: profile.id, name: profile.name },
    ...(signal ? { project: { dependencies: signal.dependencies, tie: signal.tie.map(({ id, name }) => ({ id, name })) } } : {}),
    tokensNow: items.reduce((n, i) => n + (i.enabled ? i.tokens : 0), 0),
    turnOn,
    stash,
    install: catalog ? installAdvice(catalog, task, profile, installed, options) : [],
  }
}
