// Argument parsing. Commands, subcommands and flags have only English names.
import { LANGS, say as tx } from './lang.ts'

export class UsageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UsageError'
  }
}

export type Command = 'open' | 'agent' | 'catalog' | 'combos' | 'install' | 'list' | 'update' | 'remove' | 'link' | 'rollback' | 'pc' | 'pro' | 'mcp' | 'context' | 'library' | 'profile' | 'project' | 'report' | 'geo' | 'skill' | 'policy' | 'private' | 'rules' | 'overlap' | 'backup' | 'analyze' | 'sandbox' | 'help' | 'version'

/** Every name the parser accepts: each command and the aliases the help shows. */
export const COMMANDS: Readonly<Record<string, Command>> = {
  open: 'open', app: 'open', manager: 'open',
  agent: 'agent',
  catalog: 'catalog',
  combos: 'combos', combo: 'combos', packs: 'combos',
  install: 'install',
  list: 'list',
  update: 'update',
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
  analyze: 'analyze',
  sandbox: 'sandbox',
  policy: 'policy',
  private: 'private',
  rules: 'rules',
  overlap: 'overlap',
  backup: 'backup',
  help: 'help',
  version: 'version',
}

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
  | 'tools' | 'json' | 'file' | 'overwrite' | 'noFail' | 'from' | 'explain' | 'connector' | 'folder' | 'lang' | 'offline'
  | 'sandbox' | 'network' | 'env' | 'undo' | 'different'

/** The names of each flag, without the dashes. The first one is the name messages show. */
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
  tools: ['tools'],
  json: ['json'],
  file: ['file'],
  overwrite: ['overwrite'],
  noFail: ['no-fail'],
  from: ['from'],
  explain: ['explain'],
  connector: ['connector'],
  folder: ['folder'],
  lang: ['lang'],
  offline: ['offline'],
  sandbox: ['sandbox'],
  network: ['network'],
  env: ['env'],
  undo: ['undo'],
  different: ['different'],
}
const VALUE_FLAGS: Partial<Record<Flag, string>> = { type: 'app', category: 'voice', where: 'ccpc', gpu: 'nvidia', vram: '8', ram: '16', os: 'win', ai: 'claude', tools: 'playwright', format: 'sa', file: 'security-report.md', from: 'answers.json', folder: './projects', lang: 'en', network: 'api.example.com', env: 'API_KEY' }
const LOOKUP: Readonly<Record<string, Flag>> = Object.fromEntries((Object.entries(FLAGS) as [Flag, readonly string[]][]).flatMap(([key, names]) => names.map((n) => [n, key])))

/** The flag as messages show it: its first name (`--dry-run`), whatever name was typed. */
export const flagName = (key: Flag): string => '--' + FLAGS[key][0]

/** Flags each command accepts (help, version and lang apply to all). */
const ALLOWED: Record<Command, Flag[]> = {
  open: ['noWindow'],
  agent: ['background', 'allData', 'noAutostart', 'noDesktop', 'noProtocol'],
  catalog: ['all', 'update', 'type', 'category', 'where', 'os'],
  combos: ['update'],
  install: ['yes', 'dryRun', 'update', 'gpu', 'vram', 'ram', 'os', 'advanced', 'ai', 'sandbox', 'network', 'folder', 'env'],
  list: ['ai', 'check', 'json'],
  update: ['all', 'ai', 'yes', 'dryRun', 'explain'],
  remove: ['ai', 'yes', 'dryRun', 'undo'],
  // The link comes from the system (browser): no flags of its own and no leftover; run.ts handles --help and --version first (-v: only the version).
  link: [],
  rollback: ['yes', 'dryRun'],
  pc: ['gpu', 'vram', 'ram'],
  pro: ['yes'],
  mcp: ['compact'],
  context: ['ai', 'measure', 'tools', 'all'],
  library: ['ai', 'all', 'dryRun', 'project'],
  profile: ['ai', 'dryRun', 'restore', 'update', 'format', 'explain'],
  project: ['yes', 'dryRun', 'advanced', 'update', 'check', 'write', 'json'],
  report: ['ai', 'file', 'overwrite', 'json', 'noFail', 'update'],
  // geo reads its own arguments (commands/geo.ts): run.ts sends it there before this parser, so nothing typed is shown back.
  geo: [],
  skill: ['yes', 'dryRun', 'ai', 'project', 'from'],
  analyze: ['yes', 'offline'],
  sandbox: ['network', 'folder', 'env'],
  policy: ['json', 'update'],
  private: ['yes', 'connector'],
  rules: ['ai', 'yes', 'dryRun', 'project', 'update', 'advanced'],
  overlap: ['ai', 'folder'],
  backup: ['yes', 'dryRun', 'all', 'different'],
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
    if (!key) throw new UsageError(tx(`Opção desconhecida: ${a}`, `Unknown option: ${a}`))
    if (key in VALUE_FLAGS) {
      if (value === undefined) {
        value = argv[i + 1]
        if (value === undefined || String(value).startsWith('--')) throw new UsageError(tx(`Falta o valor de ${flagName(key)}. Exemplo: ${flagName(key)} ${VALUE_FLAGS[key]}`, `Missing value for ${flagName(key)}. Example: ${flagName(key)} ${VALUE_FLAGS[key]}`))
        i++
      }
      if (key === 'lang' && !LANGS.some((l) => l === String(value).toLowerCase())) throw new UsageError(tx('Use --lang pt ou --lang en.', 'Use --lang pt or --lang en.'))
      flags[key] = String(value)
    } else {
      if (value !== undefined) throw new UsageError(tx(`A opção ${flagName(key)} não recebe valor.`, `The ${flagName(key)} option does not take a value.`))
      flags[key] = true
    }
  }
  return { positional, flags }
}

export function checkFlags(command: Command, flags: Flags): void {
  const ok = new Set<string>([...(ALLOWED[command] || []), 'help', 'version', 'lang'])
  const bad = (Object.keys(flags) as Flag[]).filter((k) => !ok.has(k))
  if (bad.length) throw new UsageError(tx(`A opção ${flagName(bad[0]!)} não serve para o comando ${command}.`, `The ${flagName(bad[0]!)} option does not work with the ${command} command.`))
}

/** Value of a flag that takes text (or undefined). */
export const flagText = (flags: Flags, key: Flag): string | undefined => {
  const v = flags[key]
  return typeof v === 'string' ? v : undefined
}
