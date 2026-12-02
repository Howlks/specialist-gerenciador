// Flags and errors of the terminal commands: --versao together with a command, --projeto outside the router,
// an agent error in voltar and the MCP connector with the core targets. Nothing really runs.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { advancedPacksFor, indexCatalog } from '@specialist-agent/core/catalog'
import { encodeSetup } from '@specialist-agent/core/codes'
import { UsageError } from '../src/args.ts'
import { biblioteca } from '../src/commands/biblioteca.ts'
import { cmdRollback, agentRpc, rollback } from '../src/commands/rollback.ts'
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

describe('--versao together with a command', () => {
  it('catalogo -v only shows the version and does not list the catalog', async () => {
    expect(await run(['catalogo', '-v'])).toBe(0)
    expect(output).toHaveLength(1)
    expect(output[0]).toMatch(/^Specialist Agent \S+$/)
  })

  it('instalar <target> --version shows the version without checking the target or installing', async () => {
    expect(await run(['instalar', 'nao-existe', '--version'])).toBe(0)
    expect(output.join('\n')).toMatch(/^Specialist Agent \S+$/)
    expect(errors).toEqual([])
  })

  it('link <url> -v only shows the version and does not open the link', async () => {
    expect(await run(['link', 'specialist-agent://instalar?ids=ollama', '-v'])).toBe(0)
    expect(output).toHaveLength(1)
    expect(output[0]).toMatch(/^Specialist Agent \S+$/)
    expect(errors).toEqual([])
  })

  it('--ajuda beats --versao', async () => {
    expect(await run(['catalogo', '-v', '-h'])).toBe(0)
    expect(output.length).toBeGreaterThan(1)
  })
})

describe('biblioteca --projeto', () => {
  // The fake controller has nothing: the refusal comes before any read or change.
  const empty = {} as never

  it.each([['guardar', 'x'], ['devolver', 'x'], ['listar'], []])('refuses --projeto in "%s", which does not read the flag', async (...rest) => {
    await expect(biblioteca(empty, rest as string[], { projeto: true })).rejects.toThrow(UsageError)
    await expect(biblioteca(empty, rest as string[], { projeto: true })).rejects.toThrow('--projeto só serve para')
  })

  it('accepts --projeto in the router', async () => {
    const requests: unknown[] = []
    const ctl = { presentes: () => ['claude'], garantirRoteador: (_ai: string, o: unknown) => (requests.push(o), []) } as never
    expect(await biblioteca(ctl, ['roteador'], { projeto: true })).toBe(0)
    expect(requests).toEqual([{ projeto: true }])
  })
})

describe('voltar: agent errors, confirmation order and usage', () => {
  const entry = { key: 'skill:roblox-game', itemId: 'roblox', name: 'Roblox', version: '2.0.0' }
  const boot = { state: { entries: [entry], previous: { [entry.key]: { version: '1.0.0', at: '2026-11-06T12:00:00Z', how: 'git' } } } }
  const fakeFetch = (respond: () => Promise<Response>) => (async () => respond()) as unknown as typeof fetch

  it.each([
    ['tempo esgotado', () => Promise.reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), 'não respondeu em 30 s'],
    ['rede', () => Promise.reject(new TypeError('fetch failed')), 'não consegui falar com o agente'],
    ['resposta que não é JSON', () => Promise.resolve(new Response('<html>', { status: 502 })), 'respondeu 502'],
    ['resposta com erro', () => Promise.resolve(new Response(JSON.stringify({ ok: false, erro: 'sessão vencida' }), { status: 401 })), 'sessão vencida'],
    // The agent sends the 200 and hangs before the data: the deadline runs out while reading the response.
    ['tempo esgotado na leitura da resposta', () => Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })) } as unknown as Response), 'não respondeu em 30 s'],
  ])('%s: a message for the user and exit 1, without an exception', async (_name, respond, sentence) => {
    const lines: string[] = []
    const failures: string[] = []
    const opened: string[] = []
    const r = await rollback({ alvo: 'roblox', chamar: agentRpc(1, 'x', fakeFetch(respond as () => Promise<Response>)), abrir: async (goTo) => (opened.push(goTo), 0), dizer: (l = '') => void lines.push(l), falhar: (l) => void failures.push(l) })
    expect(r).toBe(1)
    expect(failures.join('\n')).toContain(sentence)
    expect(failures.join('\n')).toContain('agente status')
    expect(opened).toEqual([])
  })

  it('a good agent answer goes on to the confirmation', async () => {
    const chamar = agentRpc(1, 'x', fakeFetch(async () => new Response(JSON.stringify({ ok: true, valor: boot }))))
    expect(await rollback({ alvo: 'roblox', chamar, abrir: async () => 0, dizer: () => undefined })).toBe(0)
  })

  it('only asks to confirm after the window opened', async () => {
    const lines: string[] = []
    const open = async (r: number) => {
      lines.push('<abriu>')
      return r
    }
    expect(await rollback({ alvo: 'roblox', chamar: async () => boot, abrir: () => open(0), dizer: (l = '') => void lines.push(l) })).toBe(0)
    expect(lines.findIndex((l) => l.includes('Confirme'))).toBeGreaterThan(lines.indexOf('<abriu>'))
    lines.length = 0
    expect(await rollback({ alvo: 'roblox', chamar: async () => boot, abrir: () => open(1), dizer: (l = '') => void lines.push(l) })).toBe(1)
    expect(lines.join('\n')).not.toContain('Confirme')
  })

  it('the usage message cites the catalog id and the key', async () => {
    await expect(cmdRollback([], {})).rejects.toThrow('<id do catálogo ou chave>')
  })

  it('the voltar help and the general help cite the id and the key', async () => {
    expect(await run(['voltar', '-h'])).toBe(0)
    expect(output.join('\n')).toContain('voltar <id ou chave>')
    expect(output.join('\n')).toContain('voltar skill:')
    output.length = 0
    expect(await run(['--ajuda'])).toBe(0)
    expect(output.join('\n')).toContain('voltar <id ou chave>')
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
    const tools = createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: '', vram: null, ram: null }), pedir: async () => true, ...noLookups })
    const plan = (await tools.install_plan!({ ids: ['pacote:reversa-ctf'] })) as any
    expect(plan.error).toBeUndefined()
    expect(plan.advancedUse.packs.some((p: any) => p.id === 'reversa-ctf')).toBe(true)
    expect(indexCatalog(catalog).packById['reversa-ctf']).toBeTruthy()
  })

  it('install_plan warns about an advanced-use pack requested by pacote: even when its items are also in a regular pack', async () => {
    // With the items in a regular pack, the warning does not come through the items (advancedPacksFor): only through the requested pack.
    const base = loadCliCatalog().catalog
    const ctf = base.pacotes.find((p) => p.id === 'reversa-ctf')!
    const regular = { ...ctf, id: 'comum-ctf', avancado: 0 } as typeof ctf
    const catalog = { ...base, pacotes: [...base.pacotes, regular] }
    expect(advancedPacksFor(ctf.mods, catalog.pacotes).map((p) => p.id)).not.toContain('reversa-ctf')
    const tools = createTools({ catalog, os: 'win', lang: 'en', detect: () => ({ os: 'win', brand: '', vram: null, ram: null }), pedir: async () => true, ...noLookups })
    const plan = (await tools.install_plan!({ ids: ['pacote:reversa-ctf'] })) as any
    expect(plan.error).toBeUndefined()
    expect(plan.advancedUse.packs.map((p: any) => p.id)).toContain('reversa-ctf')
  })
})
