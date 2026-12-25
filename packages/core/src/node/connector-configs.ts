// A connector's own configuration, from the AI's file or from the library, for the policy to judge what it runs
// (core/team-policy.md R21), and the place that tells it from another one of the same name: some AIs read more than one
// file, and OpenCode two keys of one file (manager/manage-cursor-and-codex.md R1).
import { isAbsolute, relative } from 'node:path'
import { readJson, type Adapter, type ContextItem, type Lever, type McpConfig } from 'specialist-context'

/** The configuration of a stored connector, as its AI writes it. */
export const storedConfig = (file: string): McpConfig | null => readJson<McpConfig | null>(file, null)

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** Whether two items are the same registration: the same file and the same key in it. */
export const samePlace = (a: Lever | undefined, b: Lever | undefined): boolean => !!a && !!b && JSON.stringify(a) === JSON.stringify(b)

/** A connector kept in the library, out of its AI's file: `path` is its copy there. */
const isKept = (i: ContextItem) => !!i.inLibrary && i.lever?.mode === 'json'

/** The configuration of a connector of the inventory (never a plugin's): by its own place, never by its name alone. */
export function configsOf(base: Adapter) {
  const all = base.allServers?.() ?? base.servers()
  return (i: ContextItem): McpConfig | null => {
    if (isKept(i)) return storedConfig(i.path)
    if (i.lever?.mode === 'json' && base.serverConfig) {
      let at: unknown = readJson<unknown>(i.lever.file, null)
      for (const k of i.lever.key) at = isObj(at) && Object.hasOwn(at, k) ? at[k] : undefined
      if (isObj(at)) return base.serverConfig(at)
    }
    return all.find((s) => !s.plugin && s.name === i.name && s.scope === i.scope && (!s.file || s.file === i.path))?.config ?? null
  }
}

/** The file a connector is in, or goes back to, as a person reads it: `~/.copilot/mcp-config.json`; OpenCode's second key goes with it. */
export function connectorFile(i: Pick<ContextItem, 'lever'>, home: string): string | null {
  const l = i.lever
  if (!l || (l.mode !== 'json' && l.mode !== 'toml')) return null
  const r = relative(home, l.file)
  const file = r && !isAbsolute(r) && !r.startsWith('..') ? `~/${r.replace(/\\/g, '/')}` : l.file
  return l.mode === 'json' && l.key.length > 2 ? `${file} (${l.key.slice(0, -1).join('.')})` : file
}

/** `yyyymmdd-hhmmss` in local time, like the library's copies of removed servers. */
export const stamp = (d: Date) => {
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}
