// The Claude Code agents in Installed (core/agents-in-catalog.md R5, R12 to R14): the ones a catalog item copied, shown as one
// entry with the item, and the user's own files in Claude Code's agents folder, one entry each. The names and the weight are the
// context controller's, the same as `specialist-agent context`. Reading writes nothing; `bringBack` and `putAway` are
// changes, and only a queue job calls them.
import { basename, dirname, resolve } from 'node:path'
import { AgentFileError, agentFolders, agentOwners } from '@specialist-agent/core/node/agent-files'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import { folderMark } from '@specialist-agent/core/node/folder-mark'
import { type ContextItem, markdownsIn } from 'specialist-context'
import type { Entry } from '../shared/types.ts'
import type { Ctx } from './env.ts'

/** The file an agent is, or was before it went to the library. */
const fileOf = (i: ContextItem) => (i.inLibrary && i.lever?.mode === 'file' ? i.lever.path : i.path)
const same = (a: string, b: string, os: Ctx['os']) => (os === 'win' ? resolve(a).toLowerCase() === resolve(b).toLowerCase() : resolve(a) === resolve(b))

/** Claude Code's agents that came from this catalog item, on or in the library. `items`: the controller's Claude Code items. */
export function agentsOfItem(ctx: Pick<Ctx, 'home' | 'claudeDir' | 'os'>, items: readonly ContextItem[], itemId: string): ContextItem[] {
  const owners = agentOwners(ctx.home)
  const { on } = agentFolders(ctx)
  return items.filter((i) => i.kind === 'agent' && i.scope === 'user' && owners.get(basename(fileOf(i))) === itemId && same(dirname(fileOf(i)), on, ctx.os))
}

export interface ItemAgents {
  /** True with any of them on; false when every one is off, by the switch or by a profile. */
  enabled: boolean
  names: string[]
  /** What they put in every conversation while on. */
  tokens: number
}

/** The agents of a catalog item together; null when none of them is on this computer. */
export function itemAgents(ctx: Pick<Ctx, 'home' | 'claudeDir' | 'os'>, items: readonly ContextItem[], itemId: string): ItemAgents | null {
  const seen = agentsOfItem(ctx, items, itemId)
  const owners = agentOwners(ctx.home)
  // The switch keeps them outside Claude Code's folder, where the controller does not look.
  const off = markdownsIn(agentFolders(ctx).off, { ai: 'claude', kind: 'agent', scope: 'user', manageable: true }).filter((i) => owners.get(basename(i.path)) === itemId)
  const all = [...seen, ...off]
  if (!all.length) return null
  return { enabled: seen.some((i) => !i.inLibrary), names: all.map((i) => i.name), tokens: all.reduce((n, i) => n + (i.cost ?? i.tokens), 0) }
}

/** The user's own agents, one entry each: on and off through the library, and removing sends the file to the trash. `shown` are the catalog items already in the list with their agents. */
export function looseAgentEntries(ctx: Pick<Ctx, 'home' | 'claudeDir' | 'os'>, items: readonly ContextItem[], shown: ReadonlySet<string>): Entry[] {
  const owned = new Set([...shown].flatMap((id) => agentsOfItem(ctx, items, id)))
  const out = new Map<string, Entry>()
  for (const i of items) {
    if (i.kind !== 'agent' || i.scope !== 'user' || owned.has(i)) continue
    const key = i.id.replace(/^claude:/, '').replace(/#\d+$/, '')
    // One stashed and another put there again with the same name: the one Claude Code reads counts.
    if (out.has(key) && i.inLibrary) continue
    out.set(key, {
      mark: folderMark(i.path),
      key,
      source: 'agent',
      id: key.slice('agent:'.length),
      ai: 'claude',
      name: i.name,
      itemId: null,
      kind: 'agent',
      enabled: !i.inLibrary,
      ...(i.inLibrary ? { stored: true } : {}),
      path: i.path,
      description: i.description,
      scope: 'user',
      tokens: i.cost ?? i.tokens,
      can: { toggle: !!i.inLibrary || i.manageable, update: false, remove: i.manageable && !i.inLibrary, open: false },
    })
  }
  return [...out.values()]
}

const refuse = (errors: readonly { error: string }[]) => {
  if (!errors.length) return
  const text = errors.map((e) => e.error).join(' ')
  throw new AgentFileError(text, text)
}

/** Takes the item's agents that a profile stashed back to Claude Code's folder; returns their ids. */
export function bringBack(ctx: Pick<Ctx, 'home' | 'claudeDir' | 'os'>, ctl: ContextController, itemId: string): string[] {
  const stored = agentsOfItem(ctx, ctl.items('claude'), itemId).filter((i) => i.inLibrary)
  const approved = stored.flatMap((i) => (i.storedRef ? [i.storedRef] : []))
  if (approved.length) refuse(ctl.unstore(approved, { ai: 'claude', noRouter: true, approved }).flatMap((r) => r.errors))
  return stored.map((i) => i.id)
}

/** Stashes again what `bringBack` took out, after the files changed. */
export function putAway(ctl: ContextController, ids: readonly string[]): void {
  if (ids.length) refuse(ctl.store([...ids], { ai: 'claude', noRouter: true }).flatMap((r) => r.errors))
}
