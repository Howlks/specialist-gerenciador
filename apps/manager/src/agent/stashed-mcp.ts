// The Claude Code connectors that are turned off (install-update-toggle-remove.md R11), in `disabled/mcp.json`: name to
// configuration, the format every version reads. A stored configuration is never replaced: when the name is taken by a
// different one, the next goes to the same file as `<name>__same-name-<id>`. A version older than this format shows that entry
// as a connector with that whole name, valid for Claude Code, so it can be seen, turned on and counted before an uninstall there too.
import { randomBytes } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { homeTilde } from '@specialist-agent/core/node/security-report'
import type { McpConfig } from './claude.ts'
import type { Ctx } from './env.ts'
import { readJson, readJsonStrict, writeJson } from './files.ts'

/** One stored configuration. `id`: only when the plain name was already taken. */
export interface Stashed {
  name: string
  config: McpConfig
  id?: string
}

type Store = Record<string, McpConfig>

export const has = (o: object, name: string) => Object.hasOwn(o, name)

const SAME_NAME = /^(.+)__same-name-([0-9a-f]{8})$/
const slot = (name: string, id?: string) => (id === undefined ? name : `${name}__same-name-${id}`)
const read = (key: string, config: McpConfig): Stashed => {
  const m = SAME_NAME.exec(key)
  return m ? { name: m[1]!, config, id: m[2]! } : { name: key, config }
}

export function createStashedMcp(ctx: Pick<Ctx, 'disabledMcp' | 'home'>) {
  // To change: a file that cannot be read stops the change, with the path in the error (never overwrites it).
  const toChange = () => readJsonStrict(ctx.disabledMcp) as Store
  // A connector's stored configuration may have a secret: mode 600 on Mac and Linux.
  const write = (store: Store) => writeJson(ctx.disabledMcp, store, { mode: 0o600 })

  /** Everything stored, to show: a file that cannot be read gives none. */
  const list = (): Stashed[] => Object.entries(readJson<Store | null>(ctx.disabledMcp, {}) || {}).map(([key, config]) => read(key, config))

  /** One stored configuration. Throws when the file cannot be read. */
  function find(name: string, id?: string): McpConfig | undefined {
    const store = toChange()
    return has(store, slot(name, id)) ? store[slot(name, id)] : undefined
  }

  /** Stores a configuration beside the ones already there; one that is already stored is not repeated (null). Returns what was added. */
  function add(name: string, config: McpConfig): Stashed | null {
    const store = toChange()
    if (Object.entries(store).some(([key, c]) => read(key, c).name === name && isDeepStrictEqual(c, config))) return null
    const added: Stashed = has(store, name) ? { name, config, id: randomBytes(4).toString('hex') } : { name, config }
    write({ ...store, [slot(name, added.id)]: config })
    return added
  }

  /** Takes one stored configuration out, and only it. */
  function drop(name: string, id?: string): void {
    const store = toChange()
    if (!has(store, slot(name, id))) return
    delete store[slot(name, id)]
    write(store)
  }

  /** What tells a stored one apart in the key of its entry, when the name alone does not; `idOf` reads the id back. */
  const mark = (id?: string) => homeTilde(ctx.disabledMcp, ctx.home).replace(/\\/g, '/') + (id === undefined ? '' : `#${id}`)
  const idOf = (m?: string) => (m?.includes('#') ? m.slice(m.lastIndexOf('#') + 1) : undefined)

  return { list, find, add, drop, mark, idOf }
}
