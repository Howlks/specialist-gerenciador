// What a removal took out, from the window or from the terminal, so `remove --undo` can bring it back (core/cli-update-and-list.md
// R12): `~/.specialist-agent/removals.json`, only for the user, with where each thing was and where its copy is.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { HOME_FOLDER, readJson, writeJson, type Ai, type Lever } from 'specialist-context'

/** Removals kept: the older ones still have their copies on the disk, only without the command. */
const MAX_BATCHES = 20

interface Common {
  /** The id a person types (`claude:skill:x`). */
  id: string
  name: string
  /** Without one, it is a program, an app folder or a mark. */
  ai?: Ai
  catalogId?: string
  /** The catalog item was in registry.json, with this origin. */
  mark?: string
}
export type Removed = Common &
  (
    | { kind: 'files'; from: string; to: string; /** The agents of the item, which leave Claude Code with its folder, and whether they were on. */ agents?: boolean }
    | { kind: 'connector'; ai: Ai; lever: Lever; copy: string }
    | { kind: 'plugin'; plugin: string; scope: string; enabled: boolean; marketplace?: { name: string; source: string } }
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

/** What came back leaves the record. */
export function forgetRemoved(home: string, done: readonly Removed[]): void {
  const gone = new Set(done.map((r) => JSON.stringify(r)))
  write(home, readRemovals(home).map((b) => ({ ...b, items: b.items.filter((r) => !gone.has(JSON.stringify(r))) })).filter((b) => b.items.length))
}

/** Its copy is no longer on the disk (the app's trash was emptied). */
export const copyGone = (r: Removed) => (r.kind === 'files' ? !existsSync(r.to) : r.kind === 'connector' ? !existsSync(r.copy) : false)

/** The last removal that still has something to give back, or the newest one of each name typed; `missing` are the names with none. */
export function pickRemoved(home: string, targets: readonly string[]): { items: Removed[]; missing: string[] } {
  const batches = readRemovals(home)
  if (!targets.length) return { items: (batches.find((b) => !b.items.every(copyGone)) ?? batches[0])?.items ?? [], missing: [] }
  const all = batches.flatMap((b) => b.items)
  const items: Removed[] = []
  const missing: string[] = []
  for (const target of targets) {
    const t = target.trim().toLowerCase()
    const found = all.find((r) => [r.id, r.id.replace(/^claude:/, ''), r.name, r.catalogId, r.id.split(':').pop()].some((x) => x?.toLowerCase() === t))
    if (!found) missing.push(target)
    else if (!items.includes(found)) items.push(found)
  }
  return { items, missing }
}
