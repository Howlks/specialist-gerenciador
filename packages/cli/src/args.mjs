// Leitura dos argumentos: comandos em português com apelidos em inglês.
export class UsageError extends Error {}

export const COMMANDS = {
  catalogo: 'catalogo', 'catálogo': 'catalogo', catalog: 'catalogo',
  combos: 'combos', combo: 'combos', packs: 'combos', pacotes: 'combos',
  instalar: 'instalar', install: 'instalar',
  pc: 'pc', doctor: 'pc',
  pro: 'pro',
  mcp: 'mcp', conector: 'mcp',
  ajuda: 'ajuda', help: 'ajuda',
  versao: 'versao', 'versão': 'versao', version: 'versao',
}

const FLAGS = {
  todos: ['todos', 'all'],
  atualizar: ['atualizar', 'update'],
  sim: ['sim', 'yes', 'y'],
  simular: ['simular', 'dry-run'],
  ajuda: ['ajuda', 'help', 'h'],
  versao: ['versao', 'versão', 'version', 'v'],
  tipo: ['tipo', 'type'],
  categoria: ['categoria', 'category'],
  onde: ['onde', 'where'],
  gpu: ['gpu', 'placa'],
  vram: ['vram'],
  ram: ['ram'],
  sistema: ['sistema', 'os'],
}
const VALUE_FLAGS = { tipo: 'app', categoria: 'voz', onde: 'ccpc', gpu: 'nvidia', vram: '8', ram: '16', sistema: 'win' }
const LOOKUP = Object.fromEntries(Object.entries(FLAGS).flatMap(([key, names]) => names.map((n) => [n, key])))

// Opções que cada comando aceita (ajuda e versão valem para todos).
export const ALLOWED = {
  catalogo: ['todos', 'atualizar', 'tipo', 'categoria', 'onde', 'sistema'],
  combos: ['atualizar'],
  instalar: ['sim', 'simular', 'atualizar', 'gpu', 'vram', 'ram', 'sistema'],
  pc: ['gpu', 'vram', 'ram'],
  pro: ['sim'],
  mcp: [],
  ajuda: [],
  versao: [],
}

export function parseArgs(argv) {
  const positional = []
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    const a = String(argv[i])
    if (a === '--') {
      positional.push(...argv.slice(i + 1))
      break
    }
    let name
    let value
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

export function checkFlags(command, flags) {
  const ok = new Set([...(ALLOWED[command] || []), 'ajuda', 'versao'])
  const bad = Object.keys(flags).filter((k) => !ok.has(k))
  if (bad.length) throw new UsageError(`A opção --${bad[0]} não serve para o comando ${command}.`)
}
