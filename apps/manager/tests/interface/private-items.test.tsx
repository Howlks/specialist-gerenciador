/** @vitest-environment jsdom */
// The private catalog in the window (core/private-catalog.md R14, R16, R17): the mark on the item and the pack, no security
// tab, no public tip form, and the notice of a catalog that was left out. Demo data of the `team` scenario.
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type { CatalogItem } from '../../src/shared/catalog'
import type { PrivateCatalogInfo } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { LibraryBackup } from '../../src/interface/src/features/account/LibraryBackup'
import { DiscoverBody } from '../../src/interface/src/features/discover/DiscoverScreen'
import { CatalogFacts, CatalogOverview } from '../../src/interface/src/features/drawer/CatalogDetails'
import { drawerTabs } from '../../src/interface/src/features/drawer/ItemDrawer'
import { PacksBody } from '../../src/interface/src/features/packs/PacksScreen'
import { isNewItem } from '../../src/interface/src/lib/catalog'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

beforeEach(() => history.replaceState(null, '', '/?scenario=team'))
afterEach(cleanup)

type Boot = Awaited<ReturnType<ReturnType<typeof createDemoApi>['boot']>>
async function mount(lang: 'pt' | 'en', ui: (boot: Boot, own: CatalogItem) => React.ReactElement, info?: PrivateCatalogInfo) {
  const api = createDemoApi()
  const boot = await api.boot()
  if (info) boot.state.privateCatalog = info
  const own = boot.catalog.items.find((m) => m.private)!
  render(
    <AppProvider store={createStore({ ...initialState(boot), lang })} api={api}>
      {ui(boot, own)}
    </AppProvider>,
  )
  return { boot, own }
}

describe('private items in the window', () => {
  test('the Discover card is marked, with no "novo" and no seal, in both languages (R14, R17)', async () => {
    for (const [lang, name, tag] of [['pt', 'Revisão do time', 'Privado'], ['en', 'Team review', 'Private']] as const) {
      const { boot, own } = await mount(lang, () => <DiscoverBody />)
      const card = screen.getByRole('article', { name })
      expect(within(card).getByText(tag)).toBeTruthy()
      expect(within(card).queryByText(/^(Novo|New)$/i)).toBeNull()
      expect(card.textContent).not.toMatch(/analisad|analyzed/i)
      expect(isNewItem(own, boot.catalog)).toBe(false)
      cleanup()
    }
  })

  test('the pack is marked too', async () => {
    await mount('pt', () => <PacksBody />)
    expect(within(screen.getByRole('heading', { name: 'Começo do time' }).closest('article')!).getByText('Privado')).toBeTruthy()
  })

  test('the drawer says nobody checked it, has no security tab and offers no public tip (R16, R17)', async () => {
    const { boot, own } = await mount('pt', (_b, m) => (
      <>
        <CatalogOverview item={m} />
        <CatalogFacts item={m} />
      </>
    ))
    expect(screen.getByText(/não verifica itens privados/)).toBeTruthy()
    expect(screen.queryByText('Dicas da comunidade')).toBeNull()
    expect(drawerTabs({ entry: null, item: own, lang: 'pt', scan: boot.state }).map((x) => x.id)).toEqual(['overview', 'install', 'details'])
  })

  test('a catalog with a problem: the notice and the reasons, as plain text (R9)', async () => {
    const problem = { pt: 'item 1: <b>x</b> falta o nome', en: 'item 1: <b>x</b> the name is missing' }
    for (const [lang, title] of [['pt', /ficou de fora; o público segue normal/], ['en', /was left out; the public one is not affected/]] as const) {
      await mount(lang, () => <DiscoverBody />, { url: null, items: 0, packs: 0, problems: [problem] })
      expect(screen.getByText(title)).toBeTruthy()
      expect(screen.getByText(problem[lang])).toBeTruthy()
      cleanup()
    }
    await mount('pt', () => <LibraryBackup />)
    expect(screen.queryByText(/ficou de fora/)).toBeNull()
  })
})
