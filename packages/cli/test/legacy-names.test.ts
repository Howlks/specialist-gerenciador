// The Portuguese names of earlier versions stay accepted, as hidden aliases of the English commands and flags:
// installed 3.2.0 agents (shortcuts, autostart, the Apps entry), the installers published on 2026-11-20 and old notes
// still call them. Each one must keep mapping to its English name, and none may show up in the help or in a message.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COMMANDS, flagName, lookUp, parseArgs, UsageError, type Command } from '../src/args.ts'
import { AGENT_ACTIONS } from '../src/commands/agent.ts'
import { LIBRARY_ACTIONS, library } from '../src/commands/library.ts'
import { PROFILE_ACTIONS } from '../src/commands/profile.ts'
import { PRO_ACTIONS } from '../src/commands/pro.ts'
import { readAi } from '../src/context-controller.ts'
import { printHelp } from '../src/help.ts'
import { LEGACY_AGENT_ACTIONS, LEGACY_AI_VALUES, LEGACY_COMMANDS, LEGACY_FLAGS, LEGACY_LIBRARY_ACTIONS, LEGACY_PROFILE_ACTIONS, LEGACY_PRO_ACTIONS } from '../src/legacy-names.ts'
import { run } from '../src/run.ts'

// The full list, written out: removing or changing an old name has to change this test too.
const OLD_COMMANDS = { abrir: 'open', gerenciador: 'open', agente: 'agent', catalogo: 'catalog', 'catálogo': 'catalog', pacotes: 'combos', instalar: 'install', voltar: 'rollback', conector: 'mcp', contexto: 'context', biblioteca: 'library', perfil: 'profile', perfis: 'profile', ajuda: 'help', versao: 'version', 'versão': 'version' }
const OLD_AGENT_ACTIONS = { iniciar: 'start', ligar: 'start', parar: 'stop', desligar: 'stop', estado: 'status', configurar: 'setup', remover: 'uninstall', desinstalar: 'uninstall' }
const OLD_LIBRARY_ACTIONS = { guardar: 'store', adicionar: 'store', devolver: 'return', roteador: 'router', listar: 'list' }
const OLD_PROFILE_ACTIONS = { fixar: 'pin', soltar: 'unpin' }
const OLD_PRO_ACTIONS = { instalar: 'install' }
const OLD_FLAGS = {
  todos: '--all', atualizar: '--update', sim: '--yes', simular: '--dry-run', ajuda: '--help', versao: '--version', 'versão': '--version',
  fundo: '--background', tudo: '--all-data', 'sem-inicio': '--no-autostart', 'sem-início': '--no-autostart', 'sem-janela': '--no-window',
  'sem-atalho': '--no-desktop', 'sem-protocolo': '--no-protocol', tipo: '--type', categoria: '--category', onde: '--where', placa: '--gpu',
  sistema: '--os', avancado: '--advanced', 'avançado': '--advanced', ia: '--ai', medir: '--measure', restaurar: '--restore', compacto: '--compact', projeto: '--project',
}

const OLD_WORDS = [...Object.keys(OLD_COMMANDS), ...Object.keys(OLD_AGENT_ACTIONS), ...Object.keys(OLD_LIBRARY_ACTIONS), ...Object.keys(OLD_PROFILE_ACTIONS)]
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Old names in the places where a command or a flag goes: after the CLI name, at the start of a help row, in [a|b] lists, in the alias column. */
function oldNamesIn(text: string): string[] {
  const found: string[] = []
  for (const w of OLD_WORDS) {
    const n = escape(w)
    const where = [new RegExp(`specialist-agent(?: [a-z]+)? ${n}(?![\\w-])`, 'iu'), new RegExp(`^ {4}${n}(?![\\w-])`, 'imu'), new RegExp(`[[|]${n}[\\]|]`, 'iu'), new RegExp(` {2,}${n}$`, 'imu')]
    if (where.some((re) => re.test(text))) found.push(w)
  }
  for (const f of Object.keys(OLD_FLAGS)) if (new RegExp(`--${escape(f)}(?![\\w-])`, 'iu').test(text)) found.push('--' + f)
  return found
}

let lines: string[]
beforeEach(() => {
  lines = []
  const store = (l: unknown = '') => void lines.push(String(l))
  vi.spyOn(console, 'log').mockImplementation(store)
  vi.spyOn(console, 'error').mockImplementation(store)
})
afterEach(() => vi.restoreAllMocks())

describe('the Portuguese names map to the English ones', () => {
  it('the alias tables hold exactly the old names', () => {
    expect(LEGACY_COMMANDS).toEqual(OLD_COMMANDS)
    expect(LEGACY_AGENT_ACTIONS).toEqual(OLD_AGENT_ACTIONS)
    expect(LEGACY_LIBRARY_ACTIONS).toEqual(OLD_LIBRARY_ACTIONS)
    expect(LEGACY_PROFILE_ACTIONS).toEqual(OLD_PROFILE_ACTIONS)
    expect(LEGACY_PRO_ACTIONS).toEqual(OLD_PRO_ACTIONS)
    expect(Object.fromEntries(Object.entries(LEGACY_FLAGS).map(([pt, key]) => [pt, flagName(key)]))).toEqual(OLD_FLAGS)
    expect(LEGACY_AI_VALUES).toEqual({ todas: 'all' })
  })

  it('every old command reaches its English command, and the English name is a command itself', () => {
    for (const [pt, en] of Object.entries(OLD_COMMANDS)) {
      expect(lookUp(COMMANDS, pt), pt).toBe(en)
      expect(lookUp(COMMANDS, pt.toUpperCase()), pt).toBe(en)
      expect(lookUp(COMMANDS, en), en).toBe(en)
    }
  })

  it('every old subcommand reaches its English one', () => {
    const tables: [Record<string, string>, Readonly<Record<string, string>>][] = [
      [OLD_AGENT_ACTIONS, AGENT_ACTIONS],
      [OLD_LIBRARY_ACTIONS, LIBRARY_ACTIONS],
      [OLD_PROFILE_ACTIONS, PROFILE_ACTIONS],
      [OLD_PRO_ACTIONS, PRO_ACTIONS],
    ]
    for (const [old, table] of tables) {
      for (const [pt, en] of Object.entries(old)) {
        expect(lookUp(table, pt), pt).toBe(en)
        expect(lookUp(table, en), en).toBe(en)
      }
    }
  })

  it('every old flag reads as its English flag, with and without a value', () => {
    for (const [pt, en] of Object.entries(OLD_FLAGS)) {
      expect(parseArgs([`--${pt}`, 'x']).flags, pt).toEqual(parseArgs([en, 'x']).flags)
      expect(Object.keys(parseArgs([`--${pt}`, 'x']).flags), pt).toHaveLength(1)
    }
    expect(parseArgs(['--tipo=mod']).flags).toEqual({ type: 'mod' })
  })

  it('--ai todas is --ai all', () => {
    expect(readAi('todas')).toBe('all')
    expect(readAi('TODAS')).toBe('all')
  })

  it('what the 3.2.0 shortcuts and installers run still parses: abrir, agente iniciar --fundo, agente configurar --sem-inicio, abrir --sem-janela, agente remover --tudo', () => {
    const calls: [string[], Command, string | undefined, Record<string, unknown>][] = [
      [['abrir'], 'open', undefined, {}],
      [['abrir', '--sem-janela'], 'open', undefined, { noWindow: true }],
      [['agente', 'iniciar', '--fundo'], 'agent', 'start', { background: true }],
      [['agente', 'configurar', '--sem-inicio'], 'agent', 'setup', { noAutostart: true }],
      [['agente', 'remover', '--tudo'], 'agent', 'uninstall', { allData: true }],
      [['agente', 'status'], 'agent', 'status', {}],
    ]
    for (const [argv, command, action, flags] of calls) {
      const p = parseArgs(argv)
      expect(lookUp(COMMANDS, p.positional[0]!), argv.join(' ')).toBe(command)
      if (action) expect(lookUp(AGENT_ACTIONS, p.positional[1]!), argv.join(' ')).toBe(action)
      expect(p.flags, argv.join(' ')).toEqual(flags)
    }
  })

  it('the old names run the command: versão, ajuda instalar', async () => {
    expect(await run(['versão'])).toBe(0)
    expect(lines.join('\n')).toMatch(/^Specialist Agent \S+$/)
    lines = []
    expect(await run(['ajuda', 'instalar'])).toBe(0)
    expect(lines.join('\n')).toContain('specialist-agent install <alvos...>')
  })
})

describe('the Portuguese names are hidden', () => {
  it('neither the general help nor the help of any command shows them', () => {
    const topics: (Command | null)[] = [null, ...new Set(Object.values(COMMANDS))]
    for (const topic of topics) {
      lines = []
      printHelp(topic, { version: '9.9.9', catalog: null })
      expect(oldNamesIn(lines.join('\n')), String(topic)).toEqual([])
    }
  })

  it('error messages and suggestions show the English names, even when the old name was typed', async () => {
    const typed: string[][] = [
      ['catalogo', '--simular'],
      ['instalar', '--fundo'],
      ['catalogo', '--tipo'],
      ['contexto', 'x'],
      ['agente', 'xyz'],
      ['pro', 'xpto'],
      ['ollama'],
      ['xyz'],
      ['--xyz'],
    ]
    for (const argv of typed) {
      lines = []
      expect(await run(argv), argv.join(' ')).toBe(1)
      expect(oldNamesIn(lines.join('\n')), argv.join(' ')).toEqual([])
    }
    // The library refuses an unknown action before reading anything: the fake controller is empty.
    const refusal = await library({} as never, ['xyz'], {}).catch((e: unknown) => e)
    expect(refusal).toBeInstanceOf(UsageError)
    expect(oldNamesIn((refusal as Error).message)).toEqual([])
  })

  it('the check finds an old name where one would show', () => {
    expect(oldNamesIn('  Veja: specialist-agent abrir')).toEqual(['abrir'])
    expect(oldNamesIn('    remover [--tudo]   tira o agente')).toEqual(['remover', '--tudo'])
    expect(oldNamesIn('  specialist-agent library [guardar|return]')).toEqual(['guardar'])
  })
})
