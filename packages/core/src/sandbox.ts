// The limits of a sandboxed connector: what each list accepts, and the command that starts the connector behind the
// launcher (`core/sandboxed-connector.md`). No disk access: the plan also runs in the browser. The folder checks that
// need the disk are in `node/sandbox.ts`.
import { npmPinned, words } from './pinning.ts'

export interface Limits {
  /** `host` or `host:port`. Empty: no network at all. */
  network: string[]
  /** Absolute paths, links resolved. Empty: no folder of the computer. */
  folders: string[]
  /** Names of variables copied from the launcher's environment. Empty: none beyond the basic ones. */
  env: string[]
}

export const NO_LIMITS_OPEN: Limits = { network: [], folders: [], env: [] }

export type LimitProblemCode = 'network' | 'port' | 'localhost' | 'env' | 'reserved' | 'missing' | 'root' | 'home' | 'protected' | 'system' | 'link' | 'comma' | 'socket'
export interface LimitProblem {
  code: LimitProblemCode
  value: string
}

/** A comma-separated list as typed, without blanks and repeats. */
export const splitList = (text: string | undefined): string[] => [...new Set((text ?? '').split(',').map((x) => x.trim()).filter(Boolean))]

export interface Destination {
  host: string
  /** null: any port of the host. */
  port: number | null
}

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

/**
 * A host name in lower case, or null. The last label needs a letter and no `0x`: the system would read `127.1`,
 * `2130706433` and `0x7f.1` as addresses.
 */
export function hostName(text: string): string | null {
  const host = text.toLowerCase()
  const labels = host.split('.')
  const last = labels.at(-1)!
  return host.length <= 253 && labels.every((l) => LABEL.test(l)) && /[a-z]/.test(last) && !/^0x/.test(last) ? host : null
}

/** One entry of the network list. `localhost` needs a port: every local program answers there, the manager's agent included. */
export function parseDestination(entry: string): Destination | LimitProblemCode {
  const m = /^([^:]*)(?::(.*))?$/.exec(entry)
  const host = m && hostName(m[1]!)
  if (!host) return 'network'
  if (m[2] === undefined) return host === 'localhost' ? 'localhost' : { host, port: null }
  const port = /^\d{1,5}$/.test(m[2]) ? Number(m[2]) : 0
  return port >= 1 && port <= 65535 ? { host, port } : 'port'
}

export function checkNetwork(list: readonly string[]): LimitProblem[] {
  return list.flatMap((value) => {
    const d = parseDestination(value)
    return typeof d === 'string' ? [{ code: d, value }] : []
  })
}

/** Whether the list lets the program reach that host and port. */
export function allowsDestination(list: readonly string[], host: string, port: number): boolean {
  const name = hostName(host)
  return !!name && list.some((entry) => {
    const d = parseDestination(entry)
    return typeof d !== 'string' && d.host === name && (d.port === null || d.port === port)
  })
}

/** Set by the launcher, whatever the list says. `LD_*` would change the program that builds the sandbox. */
const RESERVED = /^(?:PATH|HOME|TMPDIR|LANG|PWD|NODE_USE_ENV_PROXY|LD_.*|(?:HTTPS?|ALL|NO)_PROXY)$/i

export function checkEnv(list: readonly string[]): LimitProblem[] {
  return list.flatMap((value): LimitProblem[] => (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value) ? [{ code: 'env', value }] : RESERVED.test(value) ? [{ code: 'reserved', value }] : []))
}

/** The options of `specialist-agent sandbox`, only for the lists that have something. */
export function limitFlags(l: Limits): string[] {
  return [...(l.network.length ? ['--network', l.network.join(',')] : []), ...(l.folders.length ? ['--folder', l.folders.join(',')] : []), ...(l.env.length ? ['--env', l.env.join(',')] : [])]
}

export interface NpxCommand {
  name: string
  version: string
  /** What goes to the program. */
  args: string[]
}

/** `npx [-y] <package>@<exact version> [arguments]`. Any other shape is null: the launcher runs only what it can prepare. */
export function npxCommand(command: readonly string[]): NpxCommand | null {
  if (command[0] !== 'npx') return null
  const from = command[1] === '-y' || command[1] === '--yes' ? 2 : 1
  const spec = command[from] ?? ''
  const at = spec.lastIndexOf('@')
  const name = spec.slice(0, at)
  if (!npmPinned(spec) || !/^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/.test(name)) return null
  return { name, version: spec.slice(at + 1), args: command.slice(from + 1) }
}

/** The folder of a prepared package, inside `CONNECTORS_DIR`: one per package and version. */
export const packageFolder = (p: Pick<NpxCommand, 'name' | 'version'>): string => `${p.name.replace('/', '+')}@${p.version}`

/** Below the home folder. */
export const CONNECTORS_DIR = ['.specialist-agent', 'connectors'] as const

/** `npm` arguments that download the package outside the sandbox. No install script runs: it would run with no limit. */
export const prepareArgs = (dir: string, p: Pick<NpxCommand, 'name' | 'version'>): string[] => ['install', '--prefix', dir, '--ignore-scripts', '--no-audit', '--no-fund', '--no-save', `${p.name}@${p.version}`]

export type ConnectorCommand = { kind: 'remote' } | { kind: 'other' } | { kind: 'npx'; add: string[]; /** The names of the variables the line sets. */ env: string[]; command: string[]; npx: NpxCommand }

/**
 * The items that register this program: the same npm package at any version, or the very same command. A command in no
 * item gives none.
 */
export function itemsOfCommand<T extends { i?: { c?: readonly string[]; all?: readonly string[] } }>(command: readonly string[], items: readonly T[]): T[] {
  const name = npxCommand(command)?.name
  return items.filter(({ i }) =>
    [...(i?.c ?? []), ...(i?.all ?? [])].some((line) => {
      const w = words(line)
      const cut = w.indexOf('--')
      if (cut < 0 || !connectorCommand(line)) return false
      const own = w.slice(cut + 1)
      return name ? npxCommand(own)?.name === name : own.length === command.length && own.every((x, n) => x === command[n])
    }),
  )
}

/** What a `claude mcp add` line registers; null when the line is another command. */
export function connectorCommand(line: string): ConnectorCommand | null {
  const w = words(line)
  if (w[0] !== 'claude' || w[1] !== 'mcp' || w[2] !== 'add') return null
  const cut = w.indexOf('--')
  const head = cut < 0 ? w : w.slice(0, cut)
  if (head.some((x) => x === '--transport' || x === '-t' || x.startsWith('--transport=') || /^https?:\/\//.test(x))) return { kind: 'remote' }
  const command = cut < 0 ? [] : w.slice(cut + 1)
  const npx = npxCommand(command)
  return npx ? { kind: 'npx', add: head, env: head.flatMap((x, n) => (n && (head[n - 1] === '--env' || head[n - 1] === '-e') ? [x.split('=')[0]!] : [])), command, npx } : { kind: 'other' }
}
