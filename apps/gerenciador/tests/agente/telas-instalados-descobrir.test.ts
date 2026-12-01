// Queue (#136): "Limpar" sends the new list to every window, through the `jobs` event.
import { describe, expect, test } from 'vitest'
import { criarRpc } from '../../src/agente/rpc'
import type { Job } from '../../src/shared/types'

const job = (id: string, state: Job['state']): Job => ({
  id, kind: 'install', title: id, targets: [], state, createdAt: '2026-11-30T00:00:00Z', steps: [], log: [], approval: null, results: {},
})

describe('limpar a fila', () => {
  test('clearJobs tira as terminadas e manda o evento jobs com a lista que sobrou', async () => {
    let lista = [job('a', 'done'), job('b', 'running'), job('c', 'error')]
    const enviados: { ev: string; data: unknown }[] = []
    const c = {
      jobs: {
        clearFinished: () => void (lista = lista.filter((j) => j.state === 'running')),
        list: () => lista,
      },
      send: (ev: string, data: unknown) => void enviados.push({ ev, data }),
    }
    const rpc = criarRpc({ c, ctx: { base: '/base', home: '/casa' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    const r = await rpc.chamar('clearJobs', [], { idiomas: [], confirmado: true })
    expect(r).toEqual([lista[0]])
    expect(enviados).toEqual([{ ev: 'jobs', data: [lista[0]] }])
  })

  test('sem a chave da janela, nada sai e nenhum evento vai', async () => {
    const enviados: unknown[] = []
    let limpou = false
    const c = { jobs: { clearFinished: () => void (limpou = true), list: () => [] }, send: (...a: unknown[]) => void enviados.push(a) }
    const rpc = criarRpc({ c, ctx: { base: '/base', home: '/casa' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, atualizacao: {}, account: {}, sistema: {}, autoLang: () => 'pt' } as never)
    await rpc.chamar('clearJobs', [], { idiomas: [], confirmado: false }).catch(() => undefined)
    expect(limpou).toBe(false)
    expect(enviados).toEqual([])
  })
})
