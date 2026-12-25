// The Claude Code connectors that are turned off (install-update-toggle-remove.md R11), in `disabled/mcp.json`: name to
// configuration, the format every version reads. A stored configuration is never replaced: when the name is taken by a
// different one, the next goes to the same file as `<name>-same-name-<8 hex>`. A version older than this format shows that entry
// as a connector with that whole name, valid for Claude Code, so it can be seen, turned on and counted before an uninstall there too.
import { createHmac, randomBytes } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import type { McpConfig } from './claude.ts'
import type { Ctx } from './env.ts'
import { readJson, readJsonStrict, writeJson } from './files.ts'

/** One stored configuration; `slot` is its key in the file. */
export interface Stashed {
  name: string
  slot: string
  config: McpConfig
}

type Store = Record<string, McpConfig>

export const has = (o: object, name: string) => Object.hasOwn(o, name)

const SAME_NAME = /^(.+)-same-name-[0-9a-f]{8}$/
const entries = (store: Store): Stashed[] => Object.entries(store).map(([slot, config]) => ({ name: SAME_NAME.exec(slot)?.[1] ?? slot, slot, config }))

export function createStashedMcp(ctx: Pick<Ctx, 'disabledMcp' | 'home'>) {
  // To change: a file that cannot be read stops the change, with the path in the error (never overwrites it).
  const toChange = () => readJsonStrict(ctx.disabledMcp) as Store
  // A connector's stored configuration may have a secret: mode 600 on Mac and Linux.
  const write = (store: Store) => writeJson(ctx.disabledMcp, store, { mode: 0o600 })

  const salt = randomBytes(16)
  /**
   * What tells one connector from another of the same name, on or stored: its name and its whole configuration. Keyed with
   * a secret of this run, so it says nothing about a token in it, and an action on a connector that changed finds nothing.
   */
  const markOf = (name: string, config: unknown) => createHmac('sha256', salt).update(JSON.stringify([name, config])).digest('hex').slice(0, 12)

  /** Everything stored, to show: a file that cannot be read gives none. */
  const list = (): Stashed[] => entries(readJson<Store | null>(ctx.disabledMcp, {}) || {})

  /** The stored one with that name and mark; without a mark, only when the name has exactly one. Throws when the file cannot be read. */
  function find(name: string, mark?: string): Stashed | undefined {
    const all = entries(toChange()).filter((s) => s.name === name)
    if (mark === undefined) return all.length === 1 ? all[0] : undefined
    return all.find((s) => markOf(s.name, s.config) === mark)
  }

  /** Stores a configuration beside the ones already there; one that is already stored is not repeated (null). Returns what was added. */
  function add(name: string, config: McpConfig): Stashed | null {
    const store = toChange()
    if (entries(store).some((s) => s.name === name && isDeepStrictEqual(s.config, config))) return null
    const slot = has(store, name) ? `${name}-same-name-${randomBytes(4).toString('hex')}` : name
    write({ ...store, [slot]: config })
    return { name, slot, config }
  }

  /** Takes one stored configuration out, and only it. */
  function drop({ slot, config }: Stashed): void {
    const store = toChange()
    if (!has(store, slot) || !isDeepStrictEqual(store[slot], config)) return
    delete store[slot]
    write(store)
  }

  /** The key of a stored connector's entry: its own from the moment it is stored, never the one of the connector that is on. */
  const keyOf = (s: Stashed) => `mcp:${s.name}@${homeTilde(ctx.disabledMcp, ctx.home).replace(/\\/g, '/')}#${markOf(s.name, s.config)}`

  return { list, find, add, drop, markOf, keyOf }
}
