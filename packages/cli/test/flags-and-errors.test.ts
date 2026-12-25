// Flags and errors of the terminal commands: --version together with a command, the Portuguese names of earlier
// versions refused, --project outside the router, an error of the agent and the MCP connector with the core targets. Nothing really runs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { advancedPacksFor, indexCatalog } from '@specialist-agent/core/catalog'
import { encodeSetup } from '@specialist-agent/core/codes'
import { UsageError } from '../src/args.ts'
import { library } from '../src/commands/library.ts'
import { agentRpc } from '../src/agent/rpc.ts'
import { cmdRollback } from '../src/commands/rollback.ts'
import { loadCliCatalog } from '../src/context.ts'
import { createTools, expandIds } from '../src/mcp/tools.ts'
import { run } from '../src/run.ts'

let output: string[]
let errors: string[]

beforeEach(() => {
  output = []
  errors = []
  vi.spyOn(console, 'log').mockImplementation((l = '') => void output.push(String(l)))
  vi.spyOn(console, 'error').mockImplementation((l = '') => void errors.push(String(l)))
})

afterEach(() => vi.restoreAllMocks())

describe('--version together with a command', () => {
  it('catalog -v only shows the version and does not list the catalog', async () => {
    expect(await run(['catalog', '-v'])).toBe(0)
    expect(output).toHaveLength(1)
    expect(output[0]).toMatch(/^Specialist Agent \S+$/)
  })

  it('install <target> --version shows the version without checking the target or installing', async () => {
    expect(await run(['install', 'nao-existe', '--version'])).toBe(0)
    expect(output.join('\n')).toMatch(/^Specialist Agent \S+$/)
    expect(errors).toEqual([])
  })

  it('link <url> -v only shows the version and does not open the link', async () => {
    expect(await run(['link', 'specialist-agent://install?ids=ollama', '-v'])).toBe(0)
    expect(output).toHaveLength(1)
    expect(output[0]).toMatch(/^Specialist Agent \S+$/)
    expect(errors).toEqual([])
  })

  it('--help beats --version', async () => {
    expect(await run(['catalog', '-v', '-h'])).toBe(0)
    expect(output.length).toBeGreaterThan(1)
  })
})

describe('the Portuguese names of earlier versions are unknown (english-names.md R27)', () => {
  it('instalar is an unknown command and --sim an unknown flag, with nothing installed', async () => {
    expect(await run(['instalar', 'ollama'])).toBe(1)
    expect([...errors, ...output].join('\n')).toContain('Comando desconhecido: instalar')
    errors = []
    output = []
    expect(await run(['install', 'ollama', '--sim'])).toBe(1)
    expect([...errors, ...output].join('\n')).toContain('Opção desconhecida: --sim')
  })
})

describe('library --project', () => {
  // The fake controller has nothing: the refusal comes before any read or change.
  const empty = {} as never

  it.each([['store', 'x'], ['return', 'x'], ['list'], []])('refuses --project in "%s", which does not read the flag', async (...rest) => {
    await expect(library(empty, rest as string[], { project: true })).rejects.toThrow(UsageError)
    await expect(library(empty, rest as string[], { project: true })).rejects.toThrow('--project só serve para')
  })

  it('accepts --project in the router', async () => {
    const requests: unknown[] = []
    const ctl = { present: () => ['claude'], profilesConfig: () => ({}), ensureRouter: (_ai: string, o: unknown) => (requests.push(o), []) } as never
    expect(await library(ctl, ['router'], { project: true })).toBe(0)
    expect(requests).toEqual([{ project: true, simulate: false }])
  })
})

describe('rollback: agent errors and usage', () => {
  const answer = (respond: () => Promise<Response>) => (async () => respond()) as unknown as typeof fetch

  it.each([
    ['no answer in time', () => Promise.reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), 'não respondeu em 30 s'],
    ['no network', () => Promise.reject(new TypeError('fetch failed')), 'não consegui falar com o agente'],
    ['an answer that is not JSON', () => Promise.resolve(new Response('<html>', { status: 502 })), 'respondeu 502'],
    ['an answer with an error', () => Promise.resolve(new Response(JSON.stringify({ ok: false, error: 'sessão vencida' }), { status: 401 })), 'sessão vencida'],
    // The agent sends the 200 and hangs before the data: the deadline runs out while reading the response.
    ['no answer in time while reading', () => Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })) } as unknown as Response), 'não respondeu em 30 s'],
  ])('the call to the agent, %s: a message for the user', async (_name, respond, sentence) => {
    await expect(agentRpc(1, 'x', answer(respond as () => Promise<Response>))('boot', [])).rejects.toThrow(sentence)
  })

  it('a good answer gives its value', async () => {
    expect(await agentRpc(1, 'x', answer(async () => new Response(JSON.stringify({ ok: true, value: { a: 1 } }))))('boot', [])).toEqual({ a: 1 })
  })

  it('the usage message cites the catalog id and the key', async () => {
    await expect(cmdRollback([], {})).rejects.toThrow('<id do catálogo ou chave>')
  })

  it('the rollback help and the general help cite the id and the key', async () => {
    expect(await run(['rollback', '-h'])).toBe(0)
    expect(output.join('\n')).toContain('rollback <id ou chave>')
    expect(output.join('\n')).toContain('rollback skill:')
    output.length = 0
    expect(await run(['--help'])).toBe(0)
    expect(output.join('\n')).toContain('rollback <id ou chave>')
  })
})

describe('MCP connector: targets with the core rule', () => {
  const index = { byId: { ollama: {}, kokoro: {} }, packById: { canal: { id: 'canal', mods: ['ollama', 'kokoro'] } } } as never

  it('accepts pacote:, like the terminal', () => {
    const r = expandIds(['pacote:canal'], index)
    expect(r.ids).toEqual(['ollama', 'kokoro'])
    expect(r.unknown).toEqual([])
    expect(r.used.map((u) => [u.target, u.kind])).toEqual([['pacote:canal', 'combo']])
  })

  it('skips an empty and a null target, instead of looking for "null"', () => {
    expect(expandIds(['', null, '   ', 'ollama'], index)).toMatchObject({ ids: ['ollama'], unknown: [] })
  })

  it('what does not exist comes back with the kind and, from a code, with the code it came from', () => {
    const code = encodeSetup(['ollama', 'sumiu'])
    expect(expandIds(['pacote:nada', 'xpto', code], index).unknown).toEqual([
      { target: 'pacote:nada', kind: 'combo' },
      { target: 'xpto', kind: 'item' },
      { target: 'sumiu', kind: 'item', fromCode: code },
    ])
  })

  // Fake checks of the computer: the real ones run `where` for every command and take seconds on Windows.
  const noLookups = { has: () => false, hasPrereq: () => null }

  it('install_plan with pacote: builds the plan and brings the advanced-use pack warning', async () => {
    const catalog = loadCliCatalog().catalog
    const tools = createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: '', vram: null, ram: null }), request: async () => true, ...noLookups })
    const plan = (await tools.install_plan!({ ids: ['pacote:reversa-ctf'] })) as any
    expect(plan.error).toBeUndefined()
    expect(plan.advancedUse.packs.some((p: any) => p.id === 'reversa-ctf')).toBe(true)
    expect(indexCatalog(catalog).packById['reversa-ctf']).toBeTruthy()
  })

  it('install_plan warns about an advanced-use pack requested by pacote: even when its items are also in a regular pack', async () => {
    // With the items in a regular pack, the warning does not come through the items (advancedPacksFor): only through the requested pack.
    const base = loadCliCatalog().catalog
    const ctf = base.packs.find((p) => p.id === 'reversa-ctf')!
    const regular = { ...ctf, id: 'comum-ctf', advanced: 0 } as typeof ctf
    const catalog = { ...base, packs: [...base.packs, regular] }
    expect(advancedPacksFor(ctf.mods, catalog.packs).map((p) => p.id)).not.toContain('reversa-ctf')
    const tools = createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: '', vram: null, ram: null }), request: async () => true, ...noLookups })
    const plan = (await tools.install_plan!({ ids: ['pacote:reversa-ctf'] })) as any
    expect(plan.error).toBeUndefined()
    expect(plan.advancedUse.packs.map((p: any) => p.id)).toContain('reversa-ctf')
  })
})
