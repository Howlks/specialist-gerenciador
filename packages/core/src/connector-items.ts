// Which catalog items a connector is by what it runs, whatever its name (core/team-policy.md R21): the same npm or PyPI
// package, the same address, the same repository or the same command as the item registers. Exact matches only: a package
// with a name alike is another package. Pure: the callers give the configuration and the catalog.
import { commandRuns, readSpec, runnerAt, simpleCommands, words } from './command-runs.ts'
import { githubRepoOf } from './github-repo.ts'
import { installLines } from './pinning.ts'
import type { CatalogItem } from './types.ts'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

/** A connector as any AI writes it, in one shape: every address and the command with its arguments. */
export interface ConnectorShape {
  /** The program and its arguments; empty without a command. */
  command: string[]
  urls: string[]
}

/**
 * Reads a connector's configuration, whatever AI wrote it: `command` with `args`, or OpenCode's one list; `url`, `httpUrl` or
 * `serverUrl`. With a command and an address together, both count: which one runs depends on the AI.
 */
export function connectorShape(config: unknown): ConnectorShape {
  if (!isObj(config)) return { command: [], urls: [] }
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : [])
  const command = Array.isArray(config.command) ? list(config.command) : typeof config.command === 'string' && config.command.trim() ? [config.command] : []
  return {
    command: command.length ? [...command, ...list(config.args)] : [],
    urls: [config.url, config.httpUrl, config.serverUrl].filter((x): x is string => typeof x === 'string' && x.trim() !== ''),
  }
}

/** The place an address points to: host, port and path, without what does not change the server (http or https, case of the host, `/` at the end, query). */
function placeOf(url: string): string | null {
  try {
    const u = new URL(url.trim())
    if (!/^https?:$/.test(u.protocol)) return null
    const port = u.port && u.port !== '443' && u.port !== '80' ? `:${u.port}` : ''
    let path = u.pathname
    try {
      path = decodeURIComponent(path)
    } catch {
      // An address with a loose `%` stays as it is.
    }
    return u.hostname.toLowerCase().replace(/\.$/, '') + port + path.replace(/\/{2,}/g, '/').replace(/\/$/, '')
  } catch {
    return null
  }
}

interface Keys {
  /** `npm:<name>`, `PyPI:<name>`, `repo:<owner/repo>` and `url:<place>`. */
  exact: Set<string>
  /** Commands of no package runner: the program and its arguments. */
  programs: string[][]
}

function keysOf({ command, urls }: ConnectorShape, { mainOnly = false } = {}): Keys {
  const runs = commandRuns(command)
  const place = (u: string) => {
    const repo = githubRepoOf(u)
    return [placeOf(u)].flatMap((p) => (p ? [`url:${p}`] : [])).concat(repo && mainOnly ? [`repo:${repo.toLowerCase()}`] : [])
  }
  // Of what an item registers, only the first package is the item: the others may be common ones.
  const packages = mainOnly ? runs.packages.slice(0, 1) : runs.packages
  return { exact: new Set([...packages.map((p) => `${p.eco}:${p.name}`), ...runs.repos.map((r) => `repo:${r}`), ...[...urls, ...runs.urls].flatMap(place)]), programs: runs.programs }
}

type Item = Pick<CatalogItem, 'id' | 'repo' | 'i'> & { kind?: string; mcp?: unknown }

/** The connectors an item registers, as an AI would start them. */
function registered(m: Item): ConnectorShape[] {
  const lines = installLines(m.i).flatMap((line): ConnectorShape[] => {
    const w = words(line)
    const add = w.findIndex((x, n) => x === 'add' && w[n - 1] === 'mcp')
    if (add < 0) return []
    const cut = w.indexOf('--')
    const urls = (cut < 0 ? w.slice(add + 1) : []).filter((x) => /^https?:\/\//i.test(x))
    return [{ command: cut < 0 ? [] : w.slice(cut + 1), urls }]
  })
  return [...lines, ...(m.mcp === undefined ? [] : [connectorShape(m.mcp)])]
}

/** What each registration of an item runs: its `mcp add` lines, its `mcp` field and, for a connector, what it installs as a tool and its repository. */
function itemKeys(m: Item): Keys[] {
  const out = registered(m).map((c) => keysOf(c, { mainOnly: true }))
  if (m.kind === 'mcp') for (const w of installLines(m.i).map(words)) if (runnerAt(w, 0)?.runner === 'uv tool install') out.push(keysOf({ command: w, urls: [] }, { mainOnly: true }))
  if (m.kind === 'mcp' && m.repo) out.push({ exact: new Set([`repo:${m.repo.toLowerCase()}`]), programs: [] })
  return out
}

const cache = new WeakMap<readonly Item[], { exact: Map<string, string[]>; programs: { id: string; words: string[] }[] }>()

function indexOf(items: readonly Item[]) {
  const known = cache.get(items)
  if (known) return known
  const index = { exact: new Map<string, string[]>(), programs: [] as { id: string; words: string[] }[] }
  for (const m of items)
    for (const k of itemKeys(m)) {
      for (const x of k.exact) index.exact.set(x, [...new Set([...(index.exact.get(x) ?? []), m.id])])
      for (const p of k.programs) if (p.length) index.programs.push({ id: m.id, words: p })
    }
  cache.set(items, index)
  return index
}

/** Programs that run any other thing: only with the same arguments are two of their commands the same. */
const GENERAL = /^(?:node|deno|bun|npm|pnpm|yarn|uv|python[\d.]*|py|ruby|java|dotnet|docker|podman|go|cargo|php|perl)$/

/** The same program with the arguments the item gives it first: what comes after them is only how it starts. */
const sameProgram = (item: readonly string[], command: readonly string[]) => item.length <= command.length && item.every((x, n) => x === command[n]) && (item.length > 1 || command.length === 1 || !GENERAL.test(item[0]!))

/**
 * The catalog ids a connector is by what it runs. A repository it downloads from that is in no item comes as `owner/repo`,
 * for the policy to judge its owner (`refusedItems`).
 */
export const connectorItems = (config: unknown, items: readonly Item[]): string[] => itemsOfShape(connectorShape(config), items)

/** The other items of the catalog that an item's own connectors are: a private item may run what a public one does. */
export const itemsRunBy = (m: Item, items: readonly Item[]): string[] => [...new Set(registered(m).flatMap((c) => itemsOfShape(c, items)))].filter((id) => id !== m.id)

function itemsOfShape(shape: ConnectorShape, items: readonly Item[]): string[] {
  if (!shape.command.length && !shape.urls.length) return []
  const keys = keysOf(shape)
  const index = indexOf(items)
  const out = new Set<string>()
  for (const k of keys.exact) {
    const ids = index.exact.get(k)
    if (ids) for (const id of ids) out.add(id)
    else if (k.startsWith('repo:')) out.add(k.slice(5))
  }
  for (const p of keys.programs) for (const x of index.programs) if (sameProgram(x.words, p)) out.add(x.id)
  return [...out]
}

/** What of the controller's items the policy judges: the catalog items it runs, when its name does not say them (`context-controller.ts`). */
export interface RunsItems {
  catalogId?: string | null | undefined
  runs?: readonly string[] | null | undefined
}

/** Every catalog item something installed is: by its name and by what it runs. */
export const itemsBehind = (i: RunsItems): string[] => [...new Set([...(i.catalogId ? [i.catalogId] : []), ...(i.runs ?? [])])]

/**
 * What a connector runs in a few words, without its arguments, for when a summary would show something else: an address
 * beside a command (the AI starts the command), or a package only an option names (`npx --package=x y`). Null when `shown` is right.
 */
export function connectorSummary(config: unknown, shown: string): string | null {
  const { command, urls } = connectorShape(config)
  if (!command.length) return null
  const parts = simpleCommands(command).map((w) => {
    const call = runnerAt(w, 0)
    if (!call) return { text: w[0]!.split(/[\\/]/).pop()!, names: [] as string[] }
    const names = call.packages.map((p) => {
      const { pkg, repo } = readSpec(p)
      return pkg ? pkg.written + (pkg.version ? `@${pkg.version}` : '') : (repo ?? '')
    }).filter(Boolean)
    return { text: [call.runner, ...names].join(' '), names }
  })
  const all = parts.every((p) => p.names.every((n) => shown.includes(n)))
  if (all && !urls.length) return null
  const origin = urls.flatMap((u) => placeOf(u)?.split('/')[0] ?? [])
  return [...parts.map((p) => p.text), ...origin.map((o) => `(url: ${o})`)].join(' ')
}