// What a removal took out, from the window or from the terminal, so `remove --undo` can bring it back (core/cli-update-and-list.md
// R12): `~/.specialist-agent/removals.json`, only for the user, with where each thing was and where its copy is.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { HOME_FOLDER, readJson, writeJson, type Ai, type Lever } from 'specialist-context'
import type { RuleResult } from './rules-install.ts'

/** Removals kept: the older ones still have their copies on the disk, only without the command. */
const MAX_BATCHES = 20

interface Common {
  /** The id a person types (`claude:skill:x`). */
  id: string
  name: string
  /** Without one, it is a program, an app folder or a mark. */
  ai?: Ai
  catalogId?: string
  /** The other catalog items the connectors of a plugin are by what they run (core/team-policy.md R21): once out, nothing here says it. */
  runs?: string[]
  /** The catalog item was in registry.json, with this origin. */
  mark?: string
}
export type Removed = Common &
  (
    | { kind: 'files'; from: string; to: string; /** The agents of the item, which leave Claude Code with its folder, and whether they were on. */ agents?: boolean }
    | { kind: 'connector'; ai: Ai; lever: Lever; copy: string }
    | { kind: 'plugin'; plugin: string; scope: string; enabled: boolean; /** The one that left: it comes back in the one its marketplace has. */ version?: string; marketplace?: { name: string; source: string } }
    /** `from` is the file the rule was in, `to` the copy of the whole file before the removal; `project` when it was a project's. */
    | { kind: 'rule'; ai: Ai; ais: Ai[]; from: string; to: string; project?: string }
    | { kind: 'npm'; npm: string; version?: string }
    /** Only the "I have it" mark left. */
    | { kind: 'mark' }
  )

export interface Batch {
  at: string
  items: Removed[]
}

const fileOf = (home: string) => join(home, HOME_FOLDER, 'removals.json')

export function readRemovals(home: string): Batch[] {
  const d = readJson<{ version?: number; removals?: Batch[] } | null>(fileOf(home), null)
  return d?.version === 1 && Array.isArray(d.removals) ? d.removals.filter((b) => Array.isArray(b?.items) && b.items.length) : []
}

const write = (home: string, removals: Batch[]) => writeJson(fileOf(home), { version: 1, removals }, { ownerOnly: true })

/** Keeps a removal, the newest first. The items one command takes out share `at`, and come back together. */
export function recordRemoval(home: string, items: readonly Removed[], at = new Date().toISOString()): void {
  if (!items.length) return
  const all = readRemovals(home)
  const same = all.find((b) => b.at === at)
  if (same) same.items.push(...items)
  else all.unshift({ at, items: [...items] })
  write(home, all.slice(0, MAX_BATCHES))
}

/** The record of a rule that left: one line per file, with the AIs that read it there. */
export const removedRules = (name: string, results: readonly RuleResult[], project?: string | null): Removed[] =>
  results.flatMap(({ ok, copy, target: { ais, file } }) => (ok && copy ? [{ id: `${ais[0]!}:rule:${name}`, name, ai: ais[0]!, ais, kind: 'rule' as const, from: file, to: copy, ...(project ? { project } : {}) }] : []))

/** What came back leaves the record. */
export function forgetRemoved(home: string, done: readonly Removed[]): void {
  const gone = new Set(done.map((r) => JSON.stringify(r)))
  write(home, readRemovals(home).map((b) => ({ ...b, items: b.items.filter((r) => !gone.has(JSON.stringify(r))) })).filter((b) => b.items.length))
}

/** Its copy is no longer on the disk (the app's trash was emptied). */
export const copyGone = (r: Removed) => (r.kind === 'files' || r.kind === 'rule' ? !existsSync(r.to) : r.kind === 'connector' ? !existsSync(r.copy) : false)

/** The last removal that still has something to give back, or the newest one of each name typed, whole when it took the name out of several AIs; `missing` are the names with none. */
export function pickRemoved(home: string, targets: readonly string[]): { items: Removed[]; missing: string[] } {
  const batches = readRemovals(home)
  if (!targets.length) return { items: (batches.find((b) => !b.items.every(copyGone)) ?? batches[0])?.items ?? [], missing: [] }
  const items: Removed[] = []
  const missing: string[] = []
  for (const target of targets) {
    const t = target.trim().toLowerCase()
    const found = batches.map((b) => b.items.filter((r) => [r.id, r.id.replace(/^claude:/, ''), r.name, r.catalogId, r.id.split(':').pop(), r.kind === 'plugin' ? r.plugin.split('@')[0] : undefined].some((x) => x?.toLowerCase() === t))).find((x) => x.length)
    if (!found) missing.push(target)
    else items.push(...found.filter((r) => !items.includes(r)))
  }
  return { items, missing }
}
