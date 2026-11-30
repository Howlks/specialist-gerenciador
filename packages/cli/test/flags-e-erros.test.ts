// Opções e erros dos comandos do terminal: --versao junto de um comando, --projeto fora do roteador,
// erro do agente no voltar e o conector MCP com os alvos do núcleo. Nada roda de verdade.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UsageError } from '../src/args.ts'
import { biblioteca } from '../src/commands/biblioteca.ts'
import { cmdVoltar, rpcDoAgente, voltar } from '../src/commands/voltar.ts'
import { run } from '../src/run.ts'

let saida: string[]
let erros: string[]

beforeEach(() => {
  saida = []
  erros = []
  vi.spyOn(console, 'log').mockImplementation((l = '') => void saida.push(String(l)))
  vi.spyOn(console, 'error').mockImplementation((l = '') => void erros.push(String(l)))
})

afterEach(() => vi.restoreAllMocks())

describe('--versao junto de um comando', () => {
  it('catalogo -v mostra só a versão e não lista o catálogo', async () => {
    expect(await run(['catalogo', '-v'])).toBe(0)
    expect(saida).toHaveLength(1)
    expect(saida[0]).toMatch(/^Specialist Agent \S+$/)
  })

  it('instalar <alvo> --version mostra a versão sem conferir o alvo nem instalar', async () => {
    expect(await run(['instalar', 'nao-existe', '--version'])).toBe(0)
    expect(saida.join('\n')).toMatch(/^Specialist Agent \S+$/)
    expect(erros).toEqual([])
  })

  it('--ajuda vence --versao', async () => {
    expect(await run(['catalogo', '-v', '-h'])).toBe(0)
    expect(saida.length).toBeGreaterThan(1)
  })
})

describe('biblioteca --projeto', () => {
  // O controlador falso não tem nada: a recusa vem antes de qualquer leitura ou mudança.
  const vazio = {} as never

  it.each([['guardar', 'x'], ['devolver', 'x'], ['listar'], []])('recusa --projeto em "%s", que não lê a opção', async (...rest) => {
    await expect(biblioteca(vazio, rest as string[], { projeto: true })).rejects.toThrow(UsageError)
    await expect(biblioteca(vazio, rest as string[], { projeto: true })).rejects.toThrow('--projeto só serve para')
  })

  it('aceita --projeto no roteador', async () => {
    const pedidos: unknown[] = []
    const ctl = { presentes: () => ['claude'], garantirRoteador: (_ia: string, o: unknown) => (pedidos.push(o), []) } as never
    expect(await biblioteca(ctl, ['roteador'], { projeto: true })).toBe(0)
    expect(pedidos).toEqual([{ projeto: true }])
  })
})

describe('voltar: erros do agente, ordem da confirmação e uso', () => {
  const entry = { key: 'skill:roblox-game', itemId: 'roblox', name: 'Roblox', version: '2.0.0' }
  const boot = { state: { entries: [entry], previous: { [entry.key]: { version: '1.0.0', at: '2026-11-06T12:00:00Z', how: 'git' } } } }
  const fetchFalso = (fazer: () => Promise<Response>) => (async () => fazer()) as unknown as typeof fetch

  it.each([
    ['tempo esgotado', () => Promise.reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), 'não respondeu em 30 s'],
    ['rede', () => Promise.reject(new TypeError('fetch failed')), 'não consegui falar com o agente'],
    ['resposta que não é JSON', () => Promise.resolve(new Response('<html>', { status: 502 })), 'respondeu 502'],
    ['resposta com erro', () => Promise.resolve(new Response(JSON.stringify({ ok: false, erro: 'sessão vencida' }), { status: 401 })), 'sessão vencida'],
  ])('%s: mensagem para a pessoa e saída 1, sem exceção', async (_nome, fazer, frase) => {
    const linhas: string[] = []
    const falhas: string[] = []
    const abertos: string[] = []
    const r = await voltar({ alvo: 'roblox', chamar: rpcDoAgente(1, 'x', fetchFalso(fazer as () => Promise<Response>)), abrir: async (ir) => (abertos.push(ir), 0), dizer: (l = '') => void linhas.push(l), falhar: (l) => void falhas.push(l) })
    expect(r).toBe(1)
    expect(falhas.join('\n')).toContain(frase)
    expect(falhas.join('\n')).toContain('agente status')
    expect(abertos).toEqual([])
  })

  it('a resposta boa do agente segue para a confirmação', async () => {
    const chamar = rpcDoAgente(1, 'x', fetchFalso(async () => new Response(JSON.stringify({ ok: true, valor: boot }))))
    expect(await voltar({ alvo: 'roblox', chamar, abrir: async () => 0, dizer: () => undefined })).toBe(0)
  })

  it('só pede para confirmar depois que a janela abriu', async () => {
    const linhas: string[] = []
    const abrir = async (r: number) => {
      linhas.push('<abriu>')
      return r
    }
    expect(await voltar({ alvo: 'roblox', chamar: async () => boot, abrir: () => abrir(0), dizer: (l = '') => void linhas.push(l) })).toBe(0)
    expect(linhas.findIndex((l) => l.includes('Confirme'))).toBeGreaterThan(linhas.indexOf('<abriu>'))
    linhas.length = 0
    expect(await voltar({ alvo: 'roblox', chamar: async () => boot, abrir: () => abrir(1), dizer: (l = '') => void linhas.push(l) })).toBe(1)
    expect(linhas.join('\n')).not.toContain('Confirme')
  })

  it('a mensagem de uso cita o id do catálogo e a chave', async () => {
    await expect(cmdVoltar([], {})).rejects.toThrow('<id do catálogo ou chave>')
  })
})
