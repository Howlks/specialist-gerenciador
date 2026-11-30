// Opções e erros dos comandos do terminal: --versao junto de um comando, --projeto fora do roteador,
// erro do agente no voltar e o conector MCP com os alvos do núcleo. Nada roda de verdade.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UsageError } from '../src/args.ts'
import { biblioteca } from '../src/commands/biblioteca.ts'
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
