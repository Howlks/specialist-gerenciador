/** @vitest-environment jsdom */
// The window with a catalog made for a newer app (core/catalog-validate-download.md R26, R27): Discover says how many items
// need a newer app, and what is installed of one keeps its row, its risk and its buttons, in both languages.
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { DiscoverBody } from '../../src/interface/src/features/discover/DiscoverScreen'
import { ItemDrawer } from '../../src/interface/src/features/drawer/ItemDrawer'
import { EntryOverview } from '../../src/interface/src/features/drawer/EntryDetails'
import { EntryRow } from '../../src/interface/src/features/installed/EntryRow'
import { translator } from '../../src/interface/src/i18n'
import { AppProvider } from '../../src/interface/src/state/context'
import { createRequestActions } from '../../src/interface/src/state/request-actions'
import { createStore, initialState } from '../../src/interface/src/state/store'

afterEach(cleanup)

const holo = { id: 'hologram', name: 'Holograma', en: { name: 'Hologram' }, newer: true, i: { t: 'info', msg: '' } } as unknown as CatalogItem
const entry: Entry = { key: 'skill:hologram', source: 'skill', id: 'hologram', name: 'Holograma', itemId: 'hologram', kind: 'skill', enabled: true, can: { toggle: true, update: false, remove: true, open: true }, newer: { nameEn: 'Hologram', level: 'risk' } }

async function setup(lang: 'pt' | 'en', newer: CatalogItem[]) {
  const api = createDemoApi()
  const boot = await api.boot()
  const catalog = { ...boot.catalog, ...(newer.length ? { newer } : {}) }
  const store = createStore({ ...initialState({ ...boot, catalog, state: { ...boot.state, entries: [entry] } }), lang })
  const toasts: string[] = []
  return { api, store, toasts, r: createRequestActions(store, api, (t) => toasts.push(t)), show: (ui: React.ReactElement) => render(<AppProvider store={store} api={api}>{ui}</AppProvider>) }
}

describe('items of a newer app in the window', () => {
  test.each([
    ['pt', '2 itens do catálogo precisam de uma versão mais nova do app e não aparecem aqui. Atualize o app para ver tudo.'],
    ['en', '2 catalog items need a newer version of the app and are not shown here. Update the app to see everything.'],
  ] as const)('Discover says how many (%s)', async (lang, text) => {
    const { show } = await setup(lang, [holo, { ...holo, id: 'other' }])
    show(<DiscoverBody />)
    expect(document.body.textContent).toContain(text)
    expect(screen.queryByText(/^Hologram/)).toBeNull()
  })

  test('Discover says nothing when the catalog has none', async () => {
    const { show } = await setup('pt', [])
    show(<DiscoverBody />)
    expect(document.body.textContent).not.toContain('versão mais nova do app')
  })

  test.each([
    ['pt', 'Precisa de app mais novo', 'O que está instalado continua aqui'],
    ['en', 'Needs a newer app', 'What is installed stays here'],
  ] as const)('the row and the drawer of an installed one: the tag, the risk and why (%s)', async (lang, tag, why) => {
    const { show } = await setup(lang, [holo])
    const t = translator(lang).t
    show(<EntryRow entry={entry} name="Hologram" kindLabel="Skill" busy={false} />)
    expect(screen.getByText(tag)).toBeTruthy()
    expect(screen.getByText(t('security.risk'))).toBeTruthy()
    cleanup()
    show(<EntryOverview entry={entry} hasItem={false} />)
    expect(document.body.textContent).toContain(why)
    expect(screen.getByText(t('security.risk'))).toBeTruthy()
  })

  test('its drawer still shows what the analysis found, and offers no install', async () => {
    const judged = { ...holo, repo: 'acme/hologram', security: { level: 'risk', checks: [], findings: [{ id: 'envia-dados', level: 'risk', file: 'run.sh' }] } } as unknown as CatalogItem
    const { show, store } = await setup('en', [judged])
    store.set({ drawer: { key: entry.key } })
    show(<ItemDrawer />)
    fireEvent.click(screen.getByRole('tab', { name: 'Security' }))
    expect(document.body.textContent).toContain('run.sh')
    fireEvent.click(screen.getByRole('tab', { name: 'Install' }))
    expect(screen.queryByRole('button', { name: /^Install/ })).toBeNull()
  })

  test('a request removes the installed one, and says the reason when it is not here', async () => {
    const { r, store, toasts } = await setup('en', [holo, { ...holo, id: 'other', name: 'Outro', en: { name: 'Other' } } as unknown as CatalogItem])
    r.openRequest({ action: 'remove', ids: ['hologram', 'other', 'ghost'], from: 'link' }, () => undefined)
    expect(store.get().modal).toMatchObject({ type: 'bulk', action: 'remove', ids: ['hologram'] })
    expect(toasts.join()).toContain('Needs a newer version of the app: Other. Update the app and try again.')
    expect(toasts.join()).toContain('Not in the catalog: ghost.')
  })
})
