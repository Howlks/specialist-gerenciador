// What `remove` took out, so `remove --undo` can bring it back (core/cli-update-and-list.md R12): `~/.specialist-agent/removals.json`,
// only for the user, with where each thing was and where its copy is. The copies are the same the window keeps.
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'
import { AgentFileError, installAgents, setAgents } from '@specialist-agent/core/node/agent-files'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { knownMarketplaces, watchMarketplaces } from '@specialist-agent/core/node/marketplaces'
import { move, readJson, writeJson, type Ai, type Lever } from 'specialist-context'
import { say as tx } from './lang.ts'
import type { Engine } from './manager-engine.ts'

/** Removals kept: the older ones still have their copies on the disk, only without the command. */
const MAX_BATCHES = 20

interface Common {
  /** The id a person types (`claude:skill:x`). */
  id: string
  name: string
  ai: Ai
  catalogId?: string
  /** The catalog item was in registry.json, with this origin. */
  mark?: string
}
export type Removed = Common &
  (
    | { kind: 'files'; from: string; to: string; /** The agents of the item, which leave Claude Code with its folder, and whether they were on. */ agents?: boolean }
    | { kind: 'connector'; lever: Lever; copy: string }
    | { kind: 'plugin'; plugin: string; scope: string; enabled: boolean; marketplace?: { name: string; source: string } }
  )

export interface Batch {
  at: string
  items: Removed[]
}

const fileOf = (home: string) => join(home, '.specialist-agent', 'removals.json')

export function readRemovals(home: string): Batch[] {
  const d = readJson<{ version?: number; removals?: Batch[] } | null>(fileOf(home), null)
  return d?.version === 1 && Array.isArray(d.removals) ? d.removals.filter((b) => Array.isArray(b?.items) && b.items.length) : []
}

const write = (home: string, removals: Batch[]) => writeJson(fileOf(home), { version: 1, removals }, { ownerOnly: true })

/** Keeps a removal, the newest first. */
export function recordRemoval(home: string, items: Removed[], now = new Date()): void {
  if (items.length) write(home, [{ at: now.toISOString(), items }, ...readRemovals(home)].slice(0, MAX_BATCHES))
}

/** What came back leaves the record. */
export function forgetRemoved(home: string, done: readonly Removed[]): void {
  const gone = new Set(done.map((r) => JSON.stringify(r)))
  write(home, readRemovals(home).map((b) => ({ ...b, items: b.items.filter((r) => !gone.has(JSON.stringify(r))) })).filter((b) => b.items.length))
}

/** The last removal, or the newest one of each name typed; `missing` are the names with none. */
export function pickRemoved(home: string, targets: readonly string[]): { items: Removed[]; missing: string[] } {
  const batches = readRemovals(home)
  if (!targets.length) return { items: batches[0]?.items ?? [], missing: [] }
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

/** Why it cannot come back, or null. */
export function undoProblem(r: Removed, ctl: ContextController): string | null {
  if (r.kind === 'files') {
    if (!existsSync(r.to)) return tx('a cópia não está mais no lixo do aplicativo', "its copy is no longer in the app's trash")
    return existsSync(r.from) ? tx(`já existe algo em ${r.from}`, `there is already something at ${r.from}`) : null
  }
  if (r.kind === 'connector') {
    if (!existsSync(r.copy)) return tx('a cópia da configuração não existe mais', 'the copy of its configuration is gone')
    return ctl.items(r.ai).some((i) => i.kind === 'mcp' && i.scope === 'user' && i.name === r.name) ? tx('já existe um conector com esse nome', 'there is already a connector with that name') : null
  }
  return null
}

/** Brings one back. Returns the error, or null when it is back. */
export async function bringBackRemoved(r: Removed, { c, ctx, registry }: Engine, ctl: ContextController): Promise<string | null> {
  try {
    if (r.kind === 'files') {
      move(r.to, r.from)
      const item = r.agents === undefined ? undefined : c.index.byId[r.catalogId ?? '']
      if (item) {
        installAgents({ home: ctx.home, claudeDir: ctx.claudeDir, item: item.id, from: r.from, agents: item.i.agents ?? [] })
        if (!r.agents) setAgents(ctx, item.id, false)
      }
    } else if (r.kind === 'connector') {
      const config = readJson<Record<string, unknown> | null>(r.copy, null)
      if (!config) return tx(`não consegui ler ${basename(r.copy)}`, `could not read ${basename(r.copy)}`)
      if (!ctl.library.operation(() => ctl.library.register(r.lever, config))) return tx('já existe um conector com esse nome', 'there is already a connector with that name')
    } else {
      const claude = async (...args: string[]) => {
        const out = await c.exec.tool('claude', ['plugin', ...args], { timeout: 300_000 })
        return out.missing ? tx('o comando claude não foi encontrado', 'the claude command was not found') : out.code === 0 ? null : (out.err || out.out).trim().slice(-600) || tx('o comando terminou com erro', 'the command ended with an error')
      }
      if (r.marketplace && !Object.hasOwn(knownMarketplaces(ctx), r.marketplace.name)) {
        const record = watchMarketplaces(ctx)
        const error = await claude('marketplace', 'add', r.marketplace.source)
        record()
        if (error) return error
      }
      const error = (await claude('install', r.plugin, '--scope', r.scope)) ?? (r.enabled ? null : await claude('disable', r.plugin))
      if (error) return error
    }
  } catch (err) {
    return err instanceof AgentFileError ? tx(err.message, err.en) : err instanceof Error ? err.message : String(err)
  }
  if (r.mark && r.catalogId) registry.mark(r.catalogId, r.mark)
  return null
}
