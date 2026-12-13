// Argument parsing. Commands, subcommands and flags are in English; the Portuguese names of earlier versions are
// hidden aliases, listed only in legacy-names.ts.
import { LEGACY_COMMANDS, LEGACY_FLAGS } from './legacy-names.ts'

export class UsageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UsageError'
  }
}

export type Command = 'open' | 'agent' | 'catalog' | 'combos' | 'install' | 'remove' | 'link' | 'rollback' | 'pc' | 'pro' | 'mcp' | 'context' | 'library' | 'profile' | 'project' | 'report' | 'geo' | 'skill' | 'help' | 'version'

/** The English names: each command and the English aliases the help shows. */
const ENGLISH_COMMANDS: Record<string, Command> = {
  open: 'open', app: 'open', manager: 'open',
  agent: 'agent',
  catalog: 'catalog',
  combos: 'combos', combo: 'combos', packs: 'combos',
  install: 'install',
  remove: 'remove',
  link: 'link',
  rollback: 'rollback',
  pc: 'pc', doctor: 'pc',
  pro: 'pro',
  mcp: 'mcp',
  context: 'context',
  library: 'library',
  profile: 'profile',
  project: 'project',
  report: 'report',
  geo: 'geo',
  skill: 'skill',
  help: 'help',
  version: 'version',
}

/** Every name the parser accepts: the English ones and the hidden Portuguese aliases. */
export const COMMANDS: Readonly<Record<string, Command>> = { ...LEGACY_COMMANDS, ...ENGLISH_COMMANDS }

/** A name in a table of names, case-insensitive, without reaching the object's own properties (`constructor`, `toString`). */
export const lookUp = <T>(table: Readonly<Record<string, T>>, name: string): T | undefined => {
  const key = name.toLowerCase()
  return Object.hasOwn(table, key) ? table[key] : undefined
}

export type Flag =
  | 'all' | 'update' | 'yes' | 'dryRun' | 'help' | 'version'
  | 'background' | 'allData' | 'noAutostart' | 'noWindow' | 'noDesktop' | 'noProtocol'
  | 'type' | 'category' | 'where' | 'gpu' | 'vram' | 'ram' | 'os' | 'advanced'
  | 'ai' | 'measure' | 'restore' | 'compact' | 'project' | 'format' | 'check' | 'write'
  | 'json' | 'file' | 'overwrite' | 'noFail' | 'from'

/** The English names of each flag, without the dashes. The first one is the name messages show. */
const FLAGS: Record<Flag, readonly string[]> = {
  all: ['all'],
  update: ['update'],
  yes: ['yes', 'y'],
  dryRun: ['dry-run'],
  help: ['help', 'h'],
  version: ['version', 'v'],
  background: ['background'],
  allData: ['all-data'],
  noAutostart: ['no-autostart'],
  noWindow: ['no-window'],
  noDesktop: ['no-desktop'],
  noProtocol: ['no-protocol'],
  type: ['type'],
  category: ['category'],
  where: ['where'],
  gpu: ['gpu'],
  vram: ['vram'],
  ram: ['ram'],
  os: ['os'],
  advanced: ['advanced'],
  ai: ['ai'],
  measure: ['measure'],
  restore: ['restore'],
  compact: ['compact'],
  project: ['project'],
  format: ['format'],
  check: ['check'],
  write: ['write'],
  json: ['json'],
  file: ['file'],
  overwrite: ['overwrite'],
  noFail: ['no-fail'],
  from: ['from'],
}
const VALUE_FLAGS: Partial<Record<Flag, string>> = { type: 'app', category: 'voice', where: 'ccpc', gpu: 'nvidia', vram: '8', ram: '16', os: 'win', ai: 'claude', format: 'sa', file: 'security-report.md', from: 'respostas.json' }
const LOOKUP: Readonly<Record<string, Flag>> = {
  ...LEGACY_FLAGS,
  ...Object.fromEntries((Object.entries(FLAGS) as [Flag, readonly string[]][]).flatMap(([key, names]) => names.map((n) => [n, key]))),
}

/** The flag as messages show it: always the English name (`--dry-run`), whatever name was typed. */
export const flagName = (key: Flag): string => '--' + FLAGS[key][0]

/** Flags each command accepts (help and version apply to all). */
const ALLOWED: Record<Command, Flag[]> = {
  open: ['noWindow'],
  agent: ['background', 'allData', 'noAutostart', 'noDesktop', 'noProtocol'],
  catalog: ['all', 'update', 'type', 'category', 'where', 'os'],
  combos: ['update'],
  install: ['yes', 'dryRun', 'update', 'gpu', 'vram', 'ram', 'os', 'advanced', 'ai'],
  remove: ['ai', 'yes', 'dryRun'],
  // The link comes from the system (browser): no flags of its own and no leftover; run.ts handles --help and --version first (-v: only the version).
  link: [],
  rollback: [],
  pc: ['gpu', 'vram', 'ram'],
  pro: ['yes'],
  mcp: ['compact'],
  context: ['ai', 'measure', 'all'],
  library: ['ai', 'all', 'dryRun', 'project'],
  profile: ['ai', 'dryRun', 'restore', 'update', 'format'],
  project: ['yes', 'dryRun', 'advanced', 'update', 'check', 'write'],
  report: ['ai', 'file', 'overwrite', 'json', 'noFail', 'update'],
  // geo reads its own arguments (commands/geo.ts): run.ts sends it there before this parser, so nothing typed is shown back.
  geo: [],
  skill: ['yes', 'dryRun', 'ai', 'project', 'from'],
  help: [],
  version: [],
}

export type Flags = Partial<Record<Flag, string | true>>

export function parseArgs(argv: readonly string[]): { positional: string[]; flags: Flags } {
  const positional: string[] = []
  const flags: Flags = {}
  for (let i = 0; i < argv.length; i++) {
    const a = String(argv[i])
    if (a === '--') {
      positional.push(...argv.slice(i + 1).map(String))
      break
    }
    let name: string
    let value: string | undefined
    if (a.startsWith('--')) {
      const eq = a.indexOf('=')
      name = eq > 2 ? a.slice(2, eq) : a.slice(2)
      if (eq > 2) value = a.slice(eq + 1)
    } else if (/^-[A-Za-z]$/.test(a)) name = a.slice(1)
    else {
      positional.push(a)
      continue
    }
    const key = lookUp(LOOKUP, name)
    if (!key) throw new UsageError(`Opção desconhecida: ${a}`)
    if (key in VALUE_FLAGS) {
      if (value === undefined) {
        value = argv[i + 1]
        if (value === undefined || String(value).startsWith('--')) throw new UsageError(`Falta o valor de ${flagName(key)}. Exemplo: ${flagName(key)} ${VALUE_FLAGS[key]}`)
        i++
      }
      flags[key] = String(value)
    } else {
      if (value !== undefined) throw new UsageError(`A opção ${flagName(key)} não recebe valor.`)
      flags[key] = true
    }
  }
  return { positional, flags }
}

export function checkFlags(command: Command, flags: Flags): void {
  const ok = new Set<string>([...(ALLOWED[command] || []), 'help', 'version'])
  const bad = (Object.keys(flags) as Flag[]).filter((k) => !ok.has(k))
  if (bad.length) throw new UsageError(`A opção ${flagName(bad[0]!)} não serve para o comando ${command}.`)
}

/** Value of a flag that takes text (or undefined). */
export const flagText = (flags: Flags, key: Flag): string | undefined => {
  const v = flags[key]
  return typeof v === 'string' ? v : undefined
}
