// Which catalog items a connector is by what it runs, whatever its name (core/team-policy.md R21): the same npm or PyPI
// package, the same address, the same image, the same repository or the same command as the item registers or declares in its
// `connector` field. Exact matches only: a package with a name alike is another package. Pure: the callers give the
// configuration and the catalog.
import { commandRuns, containerRun, imageName, readSpec, runnerAt, simpleCommands, words } from './command-runs.ts'
import { githubRepoOf } from './github-repo.ts'
import { installLines } from './pinning.ts'
import type { CatalogItem, ConnectorIdentity } from './types.ts'

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)

/** A connector as any AI writes it, in one shape: every address and the command with its arguments. */
export interface ConnectorShape {
  /** The program and its arguments; empty without a command. */
  command: string[]
  urls: string[]
  /** Its name in the AI, when known: an address on this computer is only a port, and it counts with the item's own name. */
  name?: string | undefined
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
    urls: [config.url, config.httpUrl, config.serverUrl, config.serverURL].filter((x): x is string => typeof x === 'string' && x.trim() !== ''),
  }
}

/** This computer, however it is written: any program may be on the port. */
const LOOPBACK = /^(?:localhost|127(?:\.\d+){3}|0\.0\.0\.0|\[::1?\])(?=[:/]|$)/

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
  /** `npm:<name>`, `PyPI:<name>`, `image:<name>`, `repo:<owner/repo>`, `url:<place>` and `local:<connector name>:<port and path>`. */
  exact: Set<string>
  /** Commands of no package runner: the program and its arguments. */
  programs: string[][]
}

const squash = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** The keys of an address: its place or, on this computer, its port and path with each name. */
function addressKeys(url: string, names: readonly string[]): string[] {
  const place = placeOf(url)
  if (!place) return []
  return LOOPBACK.test(place) ? names.flatMap((n) => (squash(n) ? [`local:${squash(n)}${place.replace(LOOPBACK, '')}`] : [])) : [`url:${place}`]
}

/** An image of a registry, by its owner; `node` or `my-server` is anybody's. */
const imageKeys = (images: readonly string[]) => images.flatMap((x) => (x.includes('/') ? [`image:${x}`] : []))

function keysOf({ command, urls, name }: ConnectorShape, { mainOnly = false, names = name ? [name] : [] }: { mainOnly?: boolean; names?: readonly string[] } = {}): Keys {
  const runs = commandRuns(command)
  const place = (u: string) => {
    const repo = githubRepoOf(u)
    return addressKeys(u, names).concat(repo && mainOnly ? [`repo:${repo.toLowerCase()}`] : [])
  }
  // Of what an item registers, only the first package is the item: the others may be common ones.
  const packages = mainOnly ? runs.packages.slice(0, 1) : runs.packages
  // With a package inside, the image is only where it runs.
  const images = imageKeys(mainOnly && (runs.packages.length || runs.repos.length) ? [] : runs.images)
  const exact = new Set([...packages.map((p) => `${p.eco}:${p.name}`), ...images, ...runs.repos.map((r) => `repo:${r}`), ...[...urls, ...runs.urls].flatMap(place)])
  // An item known by its image is not also its whole `docker run` line.
  return { exact, programs: mainOnly && runs.images.length && exact.size ? runs.programs.filter((p) => !containerRun(p)) : runs.programs }
}

type Item = Pick<CatalogItem, 'id' | 'repo' | 'i'> & { kind?: string; mcp?: unknown; connector?: unknown }

/** The connectors an item registers, as an AI would start them. */
function registered(m: Item): ConnectorShape[] {
  const lines = installLines(m.i).flatMap((line): ConnectorShape[] => {
    const w = words(line)
    const add = w.findIndex((x, n) => x === 'add' && w[n - 1] === 'mcp')
    if (add < 0) return []
    const cut = w.indexOf('--')
    const own = w.slice(add + 1, cut < 0 ? undefined : cut)
    const at = own.findIndex((x) => /^https?:\/\//i.test(x))
    // The name comes right before the address or, with a command, last of all.
    const name = cut < 0 ? own[at - 1] : own.at(-1)
    return [{ command: cut < 0 ? [] : w.slice(cut + 1), urls: cut < 0 ? own.filter((x) => /^https?:\/\//i.test(x)) : [], name }]
  })
  return [...lines, ...(m.mcp === undefined ? [] : [connectorShape(m.mcp)])]
}

/** The lists of the `connector` field that are well written; a list this version does not know, or a wrong one, is left out. */
function declared(m: Item): Required<ConnectorIdentity> {
  const f = isObj(m.connector) ? m.connector : {}
  const list = (k: string) => (Array.isArray(f[k]) ? f[k].filter((x): x is string => typeof x === 'string') : [])
  return { npm: list('npm'), pypi: list('pypi'), images: list('images'), urls: list('urls'), programs: list('programs'), names: list('names') }
}

/** The names an item's connector has when its own install registers it. */
const ownNames = (m: Item) => [...new Set([...declared(m).names, ...registered(m).flatMap((c) => c.name ?? [])])]

/** What the `connector` field of an item says. */
function declaredKeys(m: Item): Keys {
  const f = declared(m)
  const packages = (eco: 'npm' | 'PyPI', specs: string[]) => specs.flatMap((spec) => readSpec({ eco, spec }).pkg ?? []).map((p) => `${eco}:${p.name}`)
  const exact = new Set([...packages('npm', f.npm), ...packages('PyPI', f.pypi), ...imageKeys(f.images.map(imageName)), ...f.urls.flatMap((u) => addressKeys(u, ownNames(m)))])
  return { exact, programs: f.programs.map((p) => [p.toLowerCase()]) }
}

/** What each registration of an item runs: its `mcp add` lines, its `mcp` and `connector` fields, and what a connector installs as a tool. */
function itemRuns(m: Item): Keys[] {
  const names = ownNames(m)
  const out = [...registered(m).map((c) => keysOf(c, { mainOnly: true, names })), declaredKeys(m)]
  if (m.kind === 'mcp') for (const w of installLines(m.i).map(words)) if (runnerAt(w, 0)?.runner === 'uv tool install') out.push(keysOf({ command: w, urls: [] }, { mainOnly: true }))
  return out
}

/** The same, with the repository of a connector: somebody may run it from there. */
const itemKeys = (m: Item): Keys[] => [...itemRuns(m), ...(m.kind === 'mcp' && m.repo ? [{ exact: new Set([`repo:${m.repo.toLowerCase()}`]), programs: [] }] : [])]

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
 * for the policy to judge its owner (`refusedItems`). `name`: its name in the AI, for an address on this computer.
 */
export const connectorItems = (config: unknown, items: readonly Item[], name?: string): string[] => itemsOfShape({ ...connectorShape(config), name }, items)

/** The other items of the catalog that an item's own connectors are: a private item may run what a public one does. */
export const itemsRunBy = (m: Item, items: readonly Item[]): string[] => [...new Set([...registered(m).flatMap((c) => itemsOfShape(c, items)), ...itemsOfKeys(declaredKeys(m), items)])].filter((id) => id !== m.id)

function itemsOfShape(shape: ConnectorShape, items: readonly Item[]): string[] {
  return shape.command.length || shape.urls.length ? itemsOfKeys(keysOf(shape), items) : []
}

function itemsOfKeys(keys: Keys, items: readonly Item[]): string[] {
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

const IDENTITY = ['npm', 'pypi', 'images', 'urls', 'programs', 'names'] as const
const IDENTITY_TEXT: Record<(typeof IDENTITY)[number], (x: string) => boolean> = {
  npm: (x) => readSpec({ eco: 'npm', spec: x }).pkg?.written === x && x === x.toLowerCase(),
  pypi: (x) => readSpec({ eco: 'PyPI', spec: x }).pkg?.name === x,
  images: (x) => x.includes('/') && imageName(x) === x,
  urls: (x) => !!placeOf(x) && !/[?#@\s]/.test(x),
  programs: (x) => /^[a-z0-9][a-z0-9._-]*$/.test(x) && !GENERAL.test(x) && !runnerAt([x], 0),
  names: (x) => !!squash(x) && x.trim() === x,
}

/** What is wrong in a `connector` field (core/catalog-format.md R23), or ''. */
export function connectorProblem(f: unknown): string {
  if (!isObj(f) || !Object.keys(f).length || Object.keys(f).some((k) => !(IDENTITY as readonly string[]).includes(k))) return `"connector" must be an object with ${IDENTITY.join(', ')}`
  for (const k of IDENTITY) {
    const list = f[k]
    if (list === undefined) continue
    if (!Array.isArray(list) || !list.length || new Set(list).size !== list.length) return `"connector.${k}" must be a list with no repeated value`
    const bad = list.find((x) => typeof x !== 'string' || !IDENTITY_TEXT[k](x))
    if (bad !== undefined) return `"connector.${k}" does not take ${JSON.stringify(bad)}`
  }
  return ''
}

/**
 * Every problem of how the catalog's connectors are recognised: a wrong `connector` field, a connector that nothing would tell
 * by what it runs, one with only an address on this computer and no name, and two items that are the same thing.
 */
export function connectorItemProblems(items: readonly Item[]): string[] {
  const out: string[] = []
  const owner = new Map<string, string>()
  for (const m of items) {
    const at = `item ${m.id}`
    const problem = m.connector === undefined ? '' : m.kind !== 'mcp' && m.kind !== 'plugin' ? '"connector" is only for kind "mcp" or "plugin"' : connectorProblem(m.connector)
    if (problem) {
      out.push(`${at}: ${problem}`)
      continue
    }
    const keys = itemRuns(m)
    // A general program with its arguments (`docker run my-image`) is one way to write it, not what it is.
    if (m.kind === 'mcp' && !keys.some((k) => k.exact.size || k.programs.some((p) => p.length && !GENERAL.test(p[0]!)))) out.push(`${at}: nothing says what the connector runs, so it is not recognised under another name; fill in "connector" (npm, pypi, images, urls, programs, names)`)
    for (const k of new Set(keys.flatMap((x) => [...x.exact, ...x.programs.map((p) => `program:${p.join(' ')}`)]))) {
      const other = owner.get(k)
      if (other) out.push(`${at}: ${k} is already what ${other} runs`)
      else owner.set(k, m.id)
    }
  }
  return out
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