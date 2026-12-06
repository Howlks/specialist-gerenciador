/** @vitest-environment jsdom */
// Defects already fixed in the window: each one has a test so it does not come back.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { ActivityBody } from '../../src/interface/src/features/activity/ActivityScreen'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { Job } from '../../src/shared/types'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Queue', () => {
  test('the "how long ago" of each job moves on with the screen open', async () => {
    const api = createDemoApi()
    const boot = await api.boot()
    const start = Date.parse('2026-11-09T12:00:00Z')
    vi.useFakeTimers({ now: start + 10_000, toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    const job: Job = { id: 'j1', kind: 'install', title: 'Instalar Superpowers', targets: ['superpowers'], state: 'done', createdAt: new Date(start).toISOString(), startedAt: new Date(start).toISOString(), endedAt: new Date(start + 5000).toISOString(), steps: [], log: [], approval: null, results: {} }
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

/** Heading levels in page order, without skipping (h1, then h2, then h3...). */
function headingJumps(root: ParentNode = document, base = 0): string[] {
  const hs = Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6'))
  const out: string[] = []
  hs.forEach((h, i) => {
    const level = Number(h.tagName[1])
    const before = i ? Number(hs[i - 1]!.tagName[1]) : base
    if (level > before + 1) out.push(`${hs[i - 1]?.tagName || 'início'} -> ${h.tagName} ${h.textContent}`)
  })
  return out
}

describe('headings', () => {
  test('no screen, drawer or window skips a heading level', async () => {
    const api = createDemoApi()
    const boot = await api.boot()
    const store = createStore({ ...initialState(boot), lang: 'pt' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    const menu = within(screen.getByRole('navigation'))
    for (const name of [/Instalados/, /Na web/, /Descobrir/, /Packs/, /Uso/, /Fila/, /Meu PC/, /Ajustes/]) {
      fireEvent.click(menu.getByRole('button', { name: name }))
      await screen.findByRole('heading', { level: 1 })
      expect(headingJumps(), String(name)).toEqual([])
    }
    fireEvent.click(menu.getByRole('button', { name: /Descobrir/ }))
    // The first item card (the community pack cards above the list open no drawer themselves, community.md R6).
    fireEvent.click(within(screen.getAllByRole('article').find((a) => a.querySelector('h2'))!).getByRole('heading', { level: 2 }))
    const drawer = await screen.findByRole('dialog')
    // The drawer is a window: it starts at h2, right below the screen's h1.
    expect(headingJumps(drawer, 1)).toEqual([])
  })
})
