/** @vitest-environment jsdom */
// The team policy in the window (core/team-policy.md R14, R15): the marks, the plan that does not install, the settings
// section and the reason in the toast. Demo data of the `team` scenario, which follows the same rules as the agent.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type { Entry, PolicyInfo } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { Toasts } from '../../src/interface/src/components/Toasts'
import { ItemDrawer } from '../../src/interface/src/features/drawer/ItemDrawer'
import { EntryRow } from '../../src/interface/src/features/installed/EntryRow'
import { PlanModal } from '../../src/interface/src/features/plan/PlanModal'
import { ProfileModal } from '../../src/interface/src/features/profiles/ProfileModal'
import { TeamSection } from '../../src/interface/src/features/team/Policy'
import { counts } from '../../src/interface/src/state/derived'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

beforeEach(() => history.replaceState(null, '', '/?scenario=team'))
afterEach(cleanup)

async function mount(lang: 'pt' | 'en', ui: React.ReactElement, policy?: PolicyInfo | null) {
  const api = createDemoApi()
  const boot = await api.boot()
  if (policy !== undefined) boot.state.policy = policy
  const store = createStore({ ...initialState(boot), lang })
  render(
    <AppProvider store={store} api={api}>
      {ui}
      <Toasts />
    </AppProvider>,
  )
  return { api, boot, store }
}

const row = (entry: Entry) => <EntryRow entry={entry} name={entry.name} kindLabel="Skill" busy={false} />

describe('team policy in the window', () => {
  test('an installed item is marked, and a refused change says why in the toast, in both languages', async () => {
    for (const [lang, tag, why] of [['pt', 'Proibido', /A política não deixa usar .*: o item é proibido/], ['en', 'Forbidden', /The policy does not allow .*: the item is forbidden/]] as const) {
      const entry = (await createDemoApi().boot()).state.entries.find((e) => e.itemId === 'roblox')!
      const { store } = await mount(lang, row({ ...entry, enabled: false }))
      expect(screen.getByText(tag)).toBeTruthy()
      store.set((s) => ({ scan: { ...s.scan, entries: s.scan.entries.map((e) => (e.key === entry.key ? { ...e, enabled: false } : e)) } }))
      fireEvent.click(screen.getByRole('switch'))
      expect(await screen.findByText(why)).toBeTruthy()
      expect(store.get().jobs).toEqual([])
      expect(store.get().pending.size).toBe(0)
      cleanup()
    }
  })

  test('a forbidden item with a new version does not send to "Atualizar"', async () => {
    const { store, boot } = await mount('pt', <ItemDrawer />)
    const entry = boot.state.entries.find((e) => e.itemId === 'roblox')!
    expect(boot.state.statuses[entry.key]?.status).toBe('update')
    store.set({ drawer: { key: entry.key } })
    expect(await screen.findByText(/Saiu uma versão nova, mas ela não pode ser instalada\. A política não deixa usar .*: o item é proibido/)).toBeTruthy()
    expect(screen.queryByText(/Clique em Atualizar/)).toBeNull()
  })

  test('a forbidden item has no way to update, roll back or turn on, and says why; it can still leave', async () => {
    const { store, boot } = await mount('pt', <ItemDrawer />)
    const entry = boot.state.entries.find((e) => e.itemId === 'roblox')!
    expect(entry.can.update).toBe(true)
    store.set((s) => ({ scan: { ...s.scan, previous: { [entry.key]: { version: '0.9.0', at: '2026-12-01T00:00:00Z' } as never }, entries: s.scan.entries.map((e) => (e.key === entry.key ? { ...e, enabled: false, can: { ...e.can, toggle: true, remove: true } } : e)) }, drawer: { key: entry.key } }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Instalar' }))
    expect(screen.getByText(/não deixa usar este item: o item é proibido/)).toBeTruthy()
    for (const name of ['Atualizar', 'Ativar', 'Voltar versão']) expect(screen.queryByRole('button', { name }), String(name)).toBeNull()
    expect(screen.getByRole('button', { name: 'Remover' })).toBeTruthy()
    // The list and "Atualizar tudo" follow the same rule.
    const { scan } = store.get()
    expect(counts(scan).up - counts(scan).upAllowed).toBe(scan.entries.filter((e) => scan.statuses[e.key]?.status === 'update' && (!e.can.update || scan.policy?.refused[e.itemId ?? ''])).length)
    cleanup()
    await mount('pt', row(entry))
    expect(screen.queryByRole('button', { name: 'Atualizar' })).toBeNull()
    expect(screen.getByText('Proibido').closest('[title]')!.getAttribute('title')).toMatch(/não deixa usar: o item é proibido/)
  })

  test('what runs a forbidden item under another name has the same mark, the same reason and no way to update (R21)', async () => {
    const { store, boot } = await mount('pt', <ItemDrawer />)
    const entry = { ...boot.state.entries.find((e) => e.source === 'plugin' && e.can.update)!, itemId: null, runs: ['roblox'] }
    const status = { status: 'update', latest: '9.0.0' } as const
    const noUpdate = { [entry.key]: { pt: 'x', en: 'x' } }
    store.set((s) => ({ scan: { ...s.scan, noUpdate, statuses: { ...s.scan.statuses, [entry.key]: status }, entries: s.scan.entries.map((e) => (e.key === entry.key ? entry : e)) }, drawer: { key: entry.key } }))
    fireEvent.click(await screen.findByRole('tab', { name: 'Instalar' }))
    expect(screen.getByText(/não deixa usar este item: o item é proibido/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Atualizar' })).toBeNull()
    cleanup()
    const { store: list } = await mount('pt', row(entry))
    list.set((s) => ({ scan: { ...s.scan, noUpdate, statuses: { ...s.scan.statuses, [entry.key]: status } } }))
    expect(screen.getByText('Proibido')).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Atualizar' })).toBeNull())
  })

  test('what runs an item our review blocked under another name says so, in the list and in the drawer (security-phase-2.md R13)', async () => {
    const { store, boot } = await mount('pt', <ItemDrawer />)
    const entry = { ...boot.state.entries.find((e) => e.source === 'plugin' && e.can.update)!, itemId: null, runs: ['godot-mcp'] }
    const blocked = { ...boot.catalog.items.find((m) => m.id === 'godot-mcp')!, security: { reviewed: { level: 'risk', blocked: true, note: 'Motivo do bloqueio.', noteEn: 'Reason of the block.' } } } as never
    const set = (s: Pick<ReturnType<typeof store.get>, 'byId' | 'scan'>) => ({ byId: { ...s.byId, 'godot-mcp': blocked }, scan: { ...s.scan, entries: s.scan.entries.map((e) => (e.key === entry.key ? entry : e)) } })
    store.set((s) => ({ ...set(s), drawer: { key: entry.key } }))
    expect(await screen.findByText(/Bloqueado pela curadoria: Motivo do bloqueio/)).toBeTruthy()
    cleanup()
    const { store: list } = await mount('pt', row(entry))
    list.set(set)
    expect((await screen.findByText('Bloqueado pela curadoria')).closest('[title]')!.getAttribute('title')).toContain('Motivo do bloqueio')
  })

  test('the drawer of a required item says it cannot leave', async () => {
    const { store } = await mount('pt', <ItemDrawer />)
    store.set({ drawer: { id: 'superpowers' } })
    expect(await screen.findByText(/ele não pode ser desligado nem removido/)).toBeTruthy()
    expect(screen.getByText('Exigido')).toBeTruthy()
  })

  test('a refused plan lists the item and the reason, with "Instalar" disabled', async () => {
    const api = createDemoApi()
    const plan = await api.plan(['roblox', 'superpowers'])
    expect(plan.items).toEqual([])
    await mount('pt', <PlanModal plan={plan} from="app" />)
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('recusa este pedido')
    expect(alert.textContent).toContain('o item é proibido')
    expect((screen.getByRole('button', { name: 'Instalar' }) as HTMLButtonElement).disabled).toBe(true)
    cleanup()
    const problem = { pt: 'campo desconhecido: "<b>x</b>"', en: 'unknown field: "<b>x</b>"' }
    await mount('en', <PlanModal plan={{ ...plan, refused: [], policyProblem: { file: '~/.specialist-agent/policy.json', problems: [problem] } }} from="app" />)
    expect(within(screen.getByRole('alert')).getByText(problem.en)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Install' }) as HTMLButtonElement).disabled).toBe(true)
  })

  test('the settings show the catalog, the policy and what is missing, which opens the plan', async () => {
    const { store } = await mount('pt', <TeamSection />)
    expect(screen.getByText('1 item e 1 pacote, marcados como "Privado" nas telas.')).toBeTruthy()
    expect(screen.getByText(/Falta instalar: Revisão do time/)).toBeTruthy()
    expect(screen.getByText(/Instalado, mas proibido: /)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Instalar o que falta' }))
    await waitFor(() => expect(store.get().modal).toMatchObject({ type: 'plan', ids: ['time-revisao'] }))
  })

  test('without either, the section says how to start; an invalid policy says its problems', async () => {
    history.replaceState(null, '', '/')
    await mount('en', <TeamSection />)
    expect(screen.getByText(/None on this computer: any catalog item can be installed/)).toBeTruthy()
    cleanup()
    await mount('en', <TeamSection />, { file: '~/p.json', problems: [{ pt: 'x', en: 'is not valid JSON' }], refused: {}, required: [], missing: [], off: [], onlyAllowed: false })
    expect(screen.getByText('is not valid JSON')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Install what is missing' })).toBeNull()
  })

  test('a profile that would stash a required item cannot be applied, and the reason is there', async () => {
    const api = createDemoApi()
    const change = (await api.profilePreview('data', 'claude'))!
    expect(change.stops?.length).toBeGreaterThan(0)
    await mount('pt', <ProfileModal request={{ mode: 'apply', ai: 'claude', id: 'data' }} change={change} />)
    expect(screen.getByRole('alert').textContent).toMatch(/não deixa fazer esta troca.*A política exige/)
    expect((screen.getByRole('button', { name: /Aplicar/ }) as HTMLButtonElement).disabled).toBe(true)
  })
})
