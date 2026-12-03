/** @vitest-environment jsdom */
// Skipping a version when the agent cannot write: the window warns and does not show the mark. Fake agent.
import { describe, expect, test } from 'vitest'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { createActions } from '../../src/interface/src/state/actions'
import { createRequestActions } from '../../src/interface/src/state/request-actions'
import { createStore, initialState } from '../../src/interface/src/state/store'

describe('skip version without being able to write', () => {
  test('the agent error becomes a warning, the status stays as it was and nothing says it was skipped', async () => {
    const demo = createDemoApi()
    const api = {
      ...demo,
      ignoreVersion: async () => {
        throw new Error('não consegui gravar versoes-anteriores.json (ENOSPC)')
      },
    } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    const before = store.get().scan
    const req = createRequestActions(store, api, createActions(store, api).toast)
    await req.ignoreVersion('skill:x', '2.0.0', 'Versão 2.0.0 ignorada')
    expect(store.get().scan).toBe(before)
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Não consegui fazer isso agora.'])
  })
})
