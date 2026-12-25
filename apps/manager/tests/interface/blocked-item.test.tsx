/** @vitest-environment jsdom */
// An item curation blocked (security-phase-2 R13): Instalar is disabled with the reason in the drawer and on the Discover
// cards, the Packs screen leaves it out, and the plan shows it skipped with the reason. Items are marked blocked here only.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { isBlockedItem } from '@specialist-agent/core/filters'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Plan } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { CatalogInstall } from '../../src/interface/src/features/drawer/CatalogDetails'
import { DiscoverBody } from '../../src/interface/src/features/discover/DiscoverScreen'
import { PacksBody } from '../../src/interface/src/features/packs/PacksScreen'
import { ChosenOnSite } from '../../src/interface/src/features/installed/ChosenOnSite'
import { suggestions } from '../../src/interface/src/features/installed/suggestion-rules'
import { PlanModal } from '../../src/interface/src/features/plan/PlanModal'
import { AppProvider } from '../../src/interface/src/state/context'
import { installedIds } from '../../src/interface/src/state/derived'
import { createStore, initialState } from '../../src/interface/src/state/store'

afterEach(cleanup)

type Boot = Awaited<ReturnType<ReturnType<typeof createDemoApi>['boot']>>
const block = (m: CatalogItem) => Object.assign(m, { security: { ...(m.security || { level: 'ok', checks: [], findings: [] }), reviewed: { blocked: true, note: 'motivo', noteEn: 'reason' } } })

/** Mounts `ui` with the demo catalog, after `mark` blocks some of its items. */
async function mount(lang: 'pt' | 'en', mark: (boot: Boot) => void, ui: (boot: Boot) => React.ReactElement) {
  const api = createDemoApi()
  const boot = await api.boot()
  mark(boot)
  const store = createStore({ ...initialState(boot), lang })
  render(
    <AppProvider store={store} api={api}>
      {ui(boot)}
    </AppProvider>,
  )
  return { boot, store }
}

describe('a blocked item in the manager (security-phase-2 R13)', () => {
  test('the drawer: Instalar disabled, with the reason it points to, in both languages', async () => {
    for (const [lang, name, reason] of [['pt', 'Instalar', 'Bloqueado pela curadoria: motivo'], ['en', 'Install', 'Blocked by curation: reason']] as const) {
      let item: CatalogItem | null = null
      await mount(lang, (b) => void (item = block(b.catalog.items[0] as CatalogItem)), () => <CatalogInstall item={item!} installed={false} manageKey={null} />)
      const button = screen.getByRole('button', { name }) as HTMLButtonElement
      expect(button.disabled).toBe(true)
      expect(document.getElementById(button.getAttribute('aria-describedby')!)!.textContent).toBe(reason)
      cleanup()
    }
  })

  test('Discover: the card button says it is blocked and is disabled', async () => {
    for (const [lang, label] of [['pt', 'Bloqueado pela curadoria'], ['en', 'Blocked by curation']] as const) {
      await mount(lang, (b) => b.catalog.items.forEach((m) => block(m as CatalogItem)), () => <DiscoverBody />)
      const buttons = screen.getAllByRole('button', { name: new RegExp(`: ${label}: `) }) as HTMLButtonElement[]
      expect(buttons.length).toBeGreaterThan(0)
      for (const b of buttons) expect([b.disabled, b.textContent]).toEqual([true, label])
      cleanup()
    }
  })

  test('Discover community and trending: no install for a blocked item, and the community pack names it', async () => {
    await mount('pt', (b) => b.catalog.items.forEach((m) => block(m as CatalogItem)), () => <DiscoverBody />)
    const community = screen.getByRole('region', { name: 'Da comunidade' })
    expect(within(community).queryByRole('button', { name: /^Instalar o que falta/ })).toBeNull()
    expect(within(community).getAllByText(/^Bloqueado pela curadoria, fica fora da instalação: /).length).toBeGreaterThan(0)
    const trending = within(screen.getByRole('region', { name: 'Em alta esta semana' })).getAllByRole('button', { name: /: Bloqueado pela curadoria: motivo$/ }) as HTMLButtonElement[]
    expect(trending.length).toBeGreaterThan(0)
    for (const b of trending) expect(b.disabled).toBe(true)
  })

  test('Packs: the install leaves the blocked item out and names it; the plan asks only for the rest', async () => {
    let pack: Boot['catalog']['packs'][number] | null = null
    let blocked: CatalogItem | null = null
    let rest: string[] = []
    const { store } = await mount(
      'pt',
      (b) => {
        // A pack with at least two items missing on the demo computer: the first missing one is blocked.
        const have = installedIds(initialState(b).scan.entries, 'claude')
        pack = b.catalog.packs.find((p) => p.mods.filter((id) => !have.has(id)).length >= 2)!
        const missing = pack.mods.filter((id) => !have.has(id))
        blocked = block(b.catalog.items.find((m) => m.id === missing[0])! as CatalogItem)
        rest = missing.slice(1)
      },
      () => <PacksBody />,
    )
    const card = screen.getByRole('heading', { name: pack!.name }).closest('article')!
    expect(within(card).getByText(`Bloqueado pela curadoria, fica fora da instalação: ${blocked!.name}.`)).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: new RegExp(`^Instalar o que falta \\(${rest.length}\\)`) }))
    const modal = store.get().modal
    expect(modal?.type === 'plan' && modal.ids).toEqual(rest)
  })

  test('Packs in English, and a pack whose only missing item is blocked has a disabled button', async () => {
    let pack: Boot['catalog']['packs'][number] | null = null
    await mount(
      'en',
      (b) => {
        const have = installedIds(initialState(b).scan.entries, 'claude')
        pack = b.catalog.packs.find((p) => p.mods.some((id) => !have.has(id)))!
        for (const id of pack.mods) block(b.catalog.items.find((m) => m.id === id)! as CatalogItem)
      },
      () => <PacksBody />,
    )
    const card = screen.getByRole('heading', { name: pack!.en?.name || pack!.name }).closest('article')!
    expect(within(card).getByText(/^Blocked by curation, left out of the install: /)).toBeTruthy()
    expect((within(card).getByRole('button', { name: 'Install the pack' }) as HTMLButtonElement).disabled).toBe(true)
  })

  test('the plan shows it skipped with curation\'s reason, in the window language', async () => {
    for (const [lang, reason] of [['pt', 'Bloqueado pela curadoria: motivo'], ['en', 'Blocked by curation: reason']] as const) {
      await mount(
        lang,
        (b) => void block(b.catalog.items[0] as CatalogItem),
        (b) => {
          const [a, c] = b.catalog.items
          const plan: Plan = {
            steps: [],
            items: [
              { id: a!.id, name: a!.name, status: 'skip', reason: 'bloqueado pela curadoria', why: null },
              { id: c!.id, name: c!.name, status: 'install', reason: null, why: null },
            ],
            prereqs: [],
            warnings: [],
            torch: 'cpu',
            base: '/casa/SpecialistAgent',
          }
          return <PlanModal plan={plan} from="app" />
        },
      )
      expect(screen.getByText(reason)).toBeTruthy()
      cleanup()
    }
  })

  test('My setup chosen on the site: the blocked row button is disabled with the reason, and "install all" leaves it out', async () => {
    let ids: string[] = []
    const { store } = await mount(
      'pt',
      (b) => {
        const have = installedIds(initialState(b).scan.entries, 'claude')
        ids = b.catalog.items.filter((m) => !have.has(m.id)).slice(0, 3).map((m) => m.id)
        block(b.catalog.items.find((m) => m.id === ids[0])! as CatalogItem)
        Object.assign(b.account, { user: { email: 'voce@exemplo.com', name: 'Você' }, chosen: ids })
      },
      () => <ChosenOnSite />,
    )
    const blocked = screen.getByRole('button', { name: /: Bloqueado pela curadoria: motivo$/ }) as HTMLButtonElement
    expect([blocked.disabled, blocked.textContent]).toEqual([true, 'Bloqueado pela curadoria'])
    fireEvent.click(screen.getByRole('button', { name: 'Instalar os 2' }))
    const modal = store.get().modal
    expect(modal?.type === 'plan' && modal.ids).toEqual(ids.slice(1))
  })

  test('suggestions never name a blocked item, and a pack suggestion leaves it out of what is missing', async () => {
    const api = createDemoApi()
    const b = await api.boot()
    const byId = Object.fromEntries(b.catalog.items.map((m) => [m.id, m as CatalogItem]))
    const pack = b.catalog.packs.find((p) => p.mods.length >= 3)!
    const have = new Set([pack.mods[0]!])
    block(byId[pack.mods[1]!]!)
    const list = suggestions(b.catalog as never, byId, have, () => true)
    expect(list.some((x) => x.item.id === pack.mods[1] || x.ids.includes(pack.mods[1]!))).toBe(false)
    for (const x of list) expect(x.ids.some((id) => isBlockedItem(byId[id]))).toBe(false)
  })
})
