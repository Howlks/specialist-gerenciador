// Argument parsing: commands in Portuguese with English aliases.
export class UsageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UsageError'
  }
}

export type Command = 'app' | 'agente' | 'catalogo' | 'combos' | 'instalar' | 'link' | 'voltar' | 'pc' | 'pro' | 'mcp' | 'contexto' | 'biblioteca' | 'perfil' | 'ajuda' | 'versao'

export const COMMANDS: Record<string, Command> = {
  app: 'app', gerenciador: 'app', manager: 'app', abrir: 'app', open: 'app',
  agente: 'agente', agent: 'agente',
  catalogo: 'catalogo', 'catálogo': 'catalogo', catalog: 'catalogo',
  combos: 'combos', combo: 'combos', packs: 'combos', pacotes: 'combos',
  instalar: 'instalar', install: 'instalar',
  link: 'link',
  voltar: 'voltar', rollback: 'voltar',
  pc: 'pc', doctor: 'pc',
  pro: 'pro',
  mcp: 'mcp', conector: 'mcp',
  contexto: 'contexto', context: 'contexto',
  biblioteca: 'biblioteca', library: 'biblioteca',
  perfil: 'perfil', perfis: 'perfil', profile: 'perfil',
  ajuda: 'ajuda', help: 'ajuda',
  versao: 'versao', 'versão': 'versao', version: 'versao',
}

export type Flag =
  | 'todos' | 'atualizar' | 'sim' | 'simular' | 'ajuda' | 'versao'
  | 'fundo' | 'tudo' | 'semInicio' | 'semJanela' | 'semAtalho' | 'semProtocolo'
  | 'tipo' | 'categoria' | 'onde' | 'gpu' | 'vram' | 'ram' | 'sistema' | 'avancado'
  | 'ia' | 'medir' | 'restaurar' | 'compacto' | 'projeto'

const FLAGS: Record<Flag, string[]> = {
  todos: ['todos', 'all'],
  atualizar: ['atualizar', 'update'],
  sim: ['sim', 'yes', 'y'],
  simular: ['simular', 'dry-run'],
  ajuda: ['ajuda', 'help', 'h'],
  versao: ['versao', 'versão', 'version', 'v'],
  fundo: ['fundo', 'background'],
  tudo: ['tudo', 'all-data'],
  semInicio: ['sem-inicio', 'sem-início', 'no-autostart'],
  semJanela: ['sem-janela', 'no-window'],
  semAtalho: ['sem-atalho', 'no-desktop'],
  semProtocolo: ['sem-protocolo', 'no-protocol'],
  tipo: ['tipo', 'type'],
  categoria: ['categoria', 'category'],
  onde: ['onde', 'where'],
  gpu: ['gpu', 'placa'],
  vram: ['vram'],
  ram: ['ram'],
  sistema: ['sistema', 'os'],
  avancado: ['avancado', 'avançado', 'advanced'],
  ia: ['ia', 'ai'],
  medir: ['medir', 'measure'],
  restaurar: ['restaurar', 'restore'],
  compacto: ['compacto', 'compact'],
  projeto: ['projeto', 'project'],
}
const VALUE_FLAGS: Partial<Record<Flag, string>> = { tipo: 'app', categoria: 'voz', onde: 'ccpc', gpu: 'nvidia', vram: '8', ram: '16', sistema: 'win', ia: 'claude' }
const LOOKUP: Record<string, Flag> = Object.fromEntries(
  (Object.entries(FLAGS) as [Flag, string[]][]).flatMap(([key, names]) => names.map((n) => [n, key])),
)

/** Flags each command accepts (help and version apply to all). */
const ALLOWED: Record<Command, Flag[]> = {
  app: ['semJanela'],
  agente: ['fundo', 'tudo', 'semInicio', 'semAtalho', 'semProtocolo'],
  catalogo: ['todos', 'atualizar', 'tipo', 'categoria', 'onde', 'sistema'],
  combos: ['atualizar'],
  instalar: ['sim', 'simular', 'atualizar', 'gpu', 'vram', 'ram', 'sistema', 'avancado'],
  // The link comes from the system (browser): no flags of its own and no leftover; run.ts handles --ajuda and --versao first (-v: only the version).
  link: [],
  voltar: [],
  pc: ['gpu', 'vram', 'ram'],
  pro: ['sim'],
  mcp: ['compacto'],
  contexto: ['ia', 'medir', 'todos'],
  biblioteca: ['ia', 'todos', 'simular', 'projeto'],
  perfil: ['ia', 'simular', 'restaurar'],
  ajuda: [],
  versao: [],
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
    const key = LOOKUP[name.toLowerCase()]
    if (!key) throw new UsageError(`Opção desconhecida: ${a}`)
    if (key in VALUE_FLAGS) {
      if (value === undefined) {
        value = argv[i + 1]
        if (value === undefined || String(value).startsWith('--')) throw new UsageError(`Falta o valor de ${a}. Exemplo: ${a} ${VALUE_FLAGS[key]}`)
        i++
      }
      flags[key] = String(value)
    } else {
      if (value !== undefined) throw new UsageError(`A opção --${name} não recebe valor.`)
      flags[key] = true
    }
  }
  return { positional, flags }
}

export function checkFlags(command: Command, flags: Flags): void {
  const ok = new Set<string>([...(ALLOWED[command] || []), 'ajuda', 'versao'])
  const bad = Object.keys(flags).filter((k) => !ok.has(k))
  if (bad.length) throw new UsageError(`A opção --${bad[0]} não serve para o comando ${command}.`)
}

/** Value of a flag that takes text (or undefined). */
export const flagText = (flags: Flags, key: Flag): string | undefined => {
  const v = flags[key]
  return typeof v === 'string' ? v : undefined
}
