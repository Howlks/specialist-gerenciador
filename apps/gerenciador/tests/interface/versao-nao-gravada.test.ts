/** @vitest-environment jsdom */
// Ignorar uma versão quando o agente não consegue gravar: a janela avisa e não mostra a marca. Agente falso.
import { describe, expect, test } from 'vitest'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { createActions } from '../../src/interface/src/state/actions'
import { createRequestActions } from '../../src/interface/src/state/request-actions'
import { createStore, initialState } from '../../src/interface/src/state/store'

describe('ignorar versão sem conseguir gravar', () => {
  test('o erro do agente vira aviso, a situação fica como estava e nada diz que ignorou', async () => {
    const demo = createDemoApi()
    const api = {
      ...demo,
      ignoreVersion: async () => {
        throw new Error('não consegui gravar versoes-anteriores.json (ENOSPC)')
      },
    } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    const antes = store.get().scan
    const req = createRequestActions(store, api, createActions(store, api).toast)
    await req.ignoreVersion('skill:x', '2.0.0', 'Versão 2.0.0 ignorada')
    expect(store.get().scan).toBe(antes)
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Não consegui fazer isso agora.'])
  })
})
