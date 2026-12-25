// What the record of a removal says of an entry (core/cli-update-and-list.md R12), for the window and for the terminal's `remove`.
import { knownMarketplaces } from '@specialist-agent/core/node/marketplaces'
import type { Removed } from '@specialist-agent/core/node/removals'
import type { Entry } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import type { RegistryStore } from './store.ts'

/** Reads what the way back needs, before the entry leaves; the answer builds the record. null: nothing there to bring back. */
export function removedEntry(ctx: Ctx, registry: Pick<RegistryStore, 'get'>, e: Entry): (copy?: string, slot?: string) => Removed | null {
  const mark = e.itemId ? registry.get().items[e.itemId]?.via : undefined
  const common = {
    // Claude Code's keys go with `claude:`, as a person types them.
    id: e.ai === 'claude' ? `claude:${e.key}` : e.key,
    name: e.source === 'mcp' ? e.id : e.name,
    ...(e.ai ? { ai: e.ai } : {}),
    ...(e.itemId ? { catalogId: e.itemId } : {}),
    ...(e.source === 'plugin' && e.runs ? { runs: e.runs } : {}),
    // registry.json holds what went into Claude Code and the programs: another AI's item has no mark of its own.
    ...(mark && (!e.ai || e.ai === 'claude') ? { mark } : {}),
  }
  if (e.source === 'plugin') {
    const name = e.id.split('@')[1] ?? ''
    const source = knownMarketplaces(ctx)[name]
    return () => ({ ...common, kind: 'plugin', plugin: e.id, scope: e.scope ?? 'user', enabled: e.enabled !== false, ...(e.version ? { version: e.version } : {}), ...(source ? { marketplace: { name, source } } : {}) })
  }
  if (e.source === 'mcp') {
    // `slot`: the key it had among the ones turned off, where two may have the same name.
    return (copy, slot) => (copy ? { ...common, ai: 'claude', kind: 'connector', lever: slot === undefined ? { mode: 'json', file: ctx.claudeJson, key: ['mcpServers', e.id] } : { mode: 'json', file: ctx.disabledMcp, key: [slot] }, copy } : null)
  }
  if (e.source === 'program') return () => (e.npm ? { ...common, kind: 'npm', npm: e.npm, ...(e.version ? { version: e.version } : {}) } : null)
  if (e.source === 'manual') return () => (common.mark ? { ...common, kind: 'mark' } : null)
  const agents = e.source === 'folder' && e.kind === 'agent' ? { agents: e.enabled !== false } : {}
  return (to) => (to && e.path ? { ...common, kind: 'files', from: e.path, to, ...agents } : null)
}
