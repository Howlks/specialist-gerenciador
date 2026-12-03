/** @vitest-environment jsdom */
// "Na web" screen: a skill or plugin disabled on this PC is still offered for the web, with the disabled mark (on-the-web.md R14).
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import type { Entry } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { WebBody } from '../../src/interface/src/features/web/WebScreen'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

afterEach(cleanup)

const can = { toggle: true, update: false, remove: true, open: true }
const skill = (id: string, enabled: boolean): Entry => ({ key: 'skill:' + id, source: 'skill', id, name: id, itemId: null, kind: 'skill', enabled, can })

test('a disabled skill shows in both lists with the disabled mark, and an enabled one without it (R14)', async () => {
  for (const lang of ['pt', 'en'] as const) {
    const api = createDemoApi()
    const base = initialState(await api.boot())
    const entries = [skill('desligada', false), skill('ligada', true), skill('levada', false)]
    const web = [{ key: 'skill:levada', name: 'levada', at: new Date().toISOString(), files: [] }]
    const store = createStore({ ...base, lang, scan: { ...base.scan, entries }, web: web as never })
    render(
      <AppProvider store={store} api={api}>
        <WebBody />
      </AppProvider>,
    )
    const mark = lang === 'pt' ? 'desativado' : 'disabled'
    const row = (name: string) => screen.getByText(name).closest('b') as HTMLElement
    expect(within(row('desligada')).getByText(mark).getAttribute('title')).toMatch(lang === 'pt' ? /outra conta/ : /separate account/)
    expect(within(row('levada')).getByText(mark)).toBeTruthy()
    expect(within(row('ligada')).queryByText(mark)).toBeNull()
    // The disabled one is still offered: it has the build button like the others.
    expect(screen.getAllByRole('button', { name: lang === 'pt' ? /Gerar arquivo/ : /Build file/ }).length).toBe(2)
    cleanup()
  }
})
