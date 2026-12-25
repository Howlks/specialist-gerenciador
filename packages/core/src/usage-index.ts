// The usage index the manager keeps in `~/.specialist-agent/usage.json` (manager/usage.md R5): how many times each skill,
// command, agent and connector of Claude Code was used, by transcript and by day. The manager writes it; the advisor only reads
// it (core/context-budget.md R6). One format and one version, here.

/** Index version 2: a plugin connector key keeps `<plugin>_<server>` whole. */
export const USAGE_INDEX_VERSION = 2
export const USAGE_INDEX_FILE = 'usage.json'

export interface UsageFileRecord {
  offset: number
  /** Day (2026-11-01) to key (`skill:x`, `cmd:x`, `agent:x`, `mcp:x`, `plugin:x_y`) to count. */
  days: Record<string, Record<string, number>>
  seen?: number
  /** The folder the session ran in ('' when the file has none); absent in a record from before it (usage.md R23). */
  cwd?: string
}
export interface UsageIndex {
  version: number
  files: Record<string, UsageFileRecord>
  updatedAt?: string
}

/** The index as written, or null for another version, a hand edit or a cut file. */
export function readUsageIndex(data: unknown): UsageIndex | null {
  const d = data as Partial<UsageIndex> | null
  return d?.version === USAGE_INDEX_VERSION && d.files && typeof d.files === 'object' && !Array.isArray(d.files) ? (d as UsageIndex) : null
}

/** The uses of each key from a day on. */
export function usesSince(index: UsageIndex, from: string): Record<string, number> {
  const count: Record<string, number> = {}
  for (const rec of Object.values(index.files)) {
    for (const [day, keys] of Object.entries(rec?.days ?? {})) {
      if (day < from) continue
      for (const [k, n] of Object.entries(keys ?? {})) if (typeof n === 'number') count[k] = (count[k] || 0) + n
    }
  }
  return count
}

/** Connector keys have only letters, digits, `_` and `-`, as Claude Code names its tools. */
const toolName = (s: string) => s.replace(/[^\w-]/g, '_')

/** The uses of one Claude Code item. A plugin counts everything under its name (usage.md R9, without the inventory). */
export function usesOfItem(item: { kind: string; name: string }, count: Readonly<Record<string, number>>): number {
  const sum = (keys: Iterable<string>) => [...new Set(keys)].reduce((n, k) => n + (count[k] || 0), 0)
  if (item.kind === 'skill') return sum([`skill:${item.name}`, `cmd:${item.name}`])
  if (item.kind === 'command') return sum([`cmd:${item.name}`])
  if (item.kind === 'agent') return sum([`agent:${item.name}`])
  if (item.kind === 'mcp') return sum([`mcp:${item.name}`, `mcp:${toolName(item.name)}`])
  if (item.kind !== 'plugin') return 0
  const name = item.name.split('@')[0]!
  const starts = [`skill:${name}:`, `cmd:${name}:`, `agent:${name}:`, `plugin:${toolName(name)}_`]
  return sum(Object.keys(count).filter((k) => starts.some((s) => k.startsWith(s))))
}
