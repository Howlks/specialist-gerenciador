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

/** Why an entry of a list is refused, for the terminal and the window. */
export const LIMIT_PROBLEMS: Record<LimitProblemCode, { pt: string; en: string }> = {
  network: { pt: 'escreva host ou host:porta, sem https://, caminho, * ou número de IP', en: 'write host or host:port, with no https://, path, * or IP number' },
  port: { pt: 'a porta vai de 1 a 65535', en: 'the port goes from 1 to 65535' },
  localhost: { pt: 'localhost precisa da porta, como localhost:8188', en: 'localhost needs the port, like localhost:8188' },
  env: { pt: 'não é um nome de variável', en: 'is not a variable name' },
  reserved: { pt: 'essa variável é definida pelo isolamento', en: 'the sandbox sets this variable' },
  missing: { pt: 'essa pasta não existe', en: 'this folder does not exist' },
  root: { pt: 'a raiz do disco abriria tudo', en: 'the root of the disk would open everything' },
  home: { pt: 'abriria a sua pasta de usuário inteira; escolha uma pasta dentro dela', en: 'would open your whole home folder; choose a folder inside it' },
  protected: { pt: 'guarda ajustes ou programas que aplicam estes limites', en: 'holds settings or programs that apply these limits' },
  system: { pt: 'é uma pasta do sistema, usada por outros programas', en: 'is a system folder, used by other programs' },
  link: { pt: 'passa por um link; use o caminho real', en: 'goes through a link; use the real path' },
  comma: { pt: 'o caminho tem vírgula', en: 'the path has a comma' },
  socket: { pt: 'um programa aberto recebe conexões por este arquivo, e a rede não ficaria fechada', en: 'a running program takes connections through this file, and the network would not be closed' },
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
  // An address with its scheme or a path: the port is not what is wrong with it.
  if (entry.includes('/')) return 'network'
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

export type ConnectorCommand = { kind: 'remote' } | { kind: 'other' } | { kind: 'npx'; add: string[]; command: string[]; npx: NpxCommand }

/** Whether an item is a connector, and one that can have limits. Null: not a connector. */
export function limitKind(m: { kind: string; i: { c?: readonly string[] } }): 'npx' | 'remote' | 'other' | null {
  const found = (m.i.c ?? []).map(connectorCommand)
  if (m.kind !== 'mcp' && !found.some(Boolean)) return null
  if (found.some((x) => x?.kind === 'remote')) return 'remote'
  return found.length && found.every((x) => x?.kind === 'npx') ? 'npx' : 'other'
}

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
  return npx ? { kind: 'npx', add: head, command, npx } : { kind: 'other' }
}
