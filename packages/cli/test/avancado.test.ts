// Uso avançado no terminal: a trava do --sim roda aqui dentro, com o executePlan trocado por um falso.
// Nenhum comando de instalação de verdade roda neste teste, nem se a trava quebrar.
import { afterEach, describe, expect, it, vi } from 'vitest'

const executar = vi.hoisted(() => vi.fn(() => ({ ok: [], manual: [], skipped: [], failed: [] })))
vi.mock('../src/install/execute.ts', () => ({ executePlan: executar }))

const { cmdInstalar } = await import('../src/commands/instalar.ts')

const saida = () => {
  const linhas: string[] = []
  const guardar = (...a: unknown[]) => void linhas.push(a.map(String).join(' '))
  vi.spyOn(console, 'log').mockImplementation(guardar)
  vi.spyOn(console, 'error').mockImplementation(guardar)
  return () => linhas.join('\n')
}

afterEach(() => {
  vi.restoreAllMocks()
  executar.mockClear()
})

describe('uso avançado: --sim não basta', () => {
  it('item marcado com --sim e sem --avancado: recusa e não executa nada', async () => {
    const texto = saida()
    expect(await cmdInstalar(['universal-modder'], { sim: true })).toBe(1)
    expect(executar).not.toHaveBeenCalled()
    expect(texto()).toMatch(/Uso avançado: leia antes de instalar[\s\S]*--sim --avancado/)
  })
  it('item só de packs de uso avançado (Ghidra) também pede a confirmação, com o aviso do pack', async () => {
    const texto = saida()
    expect(await cmdInstalar(['ghidra'], { sim: true })).toBe(1)
    expect(executar).not.toHaveBeenCalled()
    expect(texto()).toMatch(/Pack Programas do PC por dentro/)
  })
  it('com --sim --avancado, segue para a instalação (aqui, o executePlan falso)', async () => {
    saida()
    expect(await cmdInstalar(['universal-modder'], { sim: true, avancado: true })).toBe(0)
    expect(executar).toHaveBeenCalledTimes(1)
  })
  it('item comum com --sim instala sem pedir --avancado', async () => {
    saida()
    expect(await cmdInstalar(['emil'], { sim: true })).toBe(0)
    expect(executar).toHaveBeenCalledTimes(1)
  })
})
