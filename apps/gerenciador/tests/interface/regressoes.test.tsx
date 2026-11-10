/** @vitest-environment jsdom */
// Defeitos já corrigidos na janela: cada um tem um teste para não voltar.
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { ActivityBody } from '../../src/interface/src/features/activity/ActivityScreen'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { Job } from '../../src/shared/types'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Fila', () => {
  test('o "há quanto tempo" de cada tarefa avança com a tela aberta', async () => {
    const api = createDemoApi()
    const boot = await api.boot()
    const inicio = Date.parse('2026-11-09T12:00:00Z')
    vi.useFakeTimers({ now: inicio + 10_000, toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    const job: Job = { id: 'j1', kind: 'install', title: 'Instalar Superpowers', targets: ['superpowers'], state: 'done', createdAt: new Date(inicio).toISOString(), startedAt: new Date(inicio).toISOString(), endedAt: new Date(inicio + 5000).toISOString(), steps: [], log: [], approval: null, results: {} }
    const store = createStore({ ...initialState(boot), lang: 'pt', jobs: [job] })
    render(
      <AppProvider store={store} api={api}>
        <ActivityBody />
      </AppProvider>,
    )
    expect(screen.getByText('há 10 segundos')).toBeTruthy()
    await act(async () => {
      vi.advanceTimersByTime(3 * 60_000)
    })
    expect(screen.queryByText('há 10 segundos')).toBeNull()
    expect(screen.getByText('há 3 minutos')).toBeTruthy()
  })
})
