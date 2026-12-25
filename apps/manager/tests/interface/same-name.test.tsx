/** @vitest-environment jsdom */
// The open details and the remove confirmation when two connectors have the same name (scan-installed.md R8): the real window
// over the real rpc. What is open follows the connector that was clicked, or closes; it never becomes the other one.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Lang, ScanState } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { Toasts } from '../../src/interface/src/components/Toasts'
import { ItemDrawer } from '../../src/interface/src/features/drawer/ItemDrawer'
import { ModalRoot } from '../../src/interface/src/features/modals/ModalRoot'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

beforeEach(() => vi.stubEnv('SA_NO_NET', '1'))
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

/** The agent side runs on Node, which this folder's type check does not know: only what is used here is named. */
interface Home {
  conn(name: string): Record<string, unknown>
  json(file: string): unknown
  put(file: string, value: unknown): void
  claudeHome(o: { lang: Lang }): { api: SaApi; ctx: { disabledMcp: string }; live(servers?: Record<string, unknown>): unknown; inTrash(): unknown[] }
}
const HOME: string = '../claude-home'
const { claudeHome, conn, json, put } = await vi.importActual<Home>(HOME)

const [A, B, C] = [conn('first'), conn('second'), conn('third')]

/** A is stored, B is on, and the details of B are open on "Instalar". */
async function open() {
  const s = claudeHome({ lang: 'en' })
  put(s.ctx.disabledMcp, { docs: A })
  s.live({ docs: B })
  const boot = await createDemoApi().boot()
  const state = (await s.api.scan()) as ScanState
  const store = createStore({ ...initialState({ ...boot, state }), lang: 'en' })
  s.api.on('state', (scan) => store.set({ scan }))
  s.api.on('job', (job) => store.set((st) => ({ jobs: [job, ...st.jobs.filter((j) => j.id !== job.id)], pending: ['done', 'error'].includes(job.state) ? new Set() : st.pending })))
  render(
    <AppProvider store={store} api={s.api}>
      <ItemDrawer />
      <ModalRoot />
      <Toasts />
    </AppProvider>,
  )
  const live = state.entries.find((e) => e.description === B.url)!
  store.set({ drawer: { key: live.key, mark: live.mark! } })
  const drawer = () => screen.getByRole('dialog')
  await screen.findByRole('dialog')
  const button = (name: string) => within(drawer()).findByRole('button', { name })
  const shows = async (url: unknown) => {
    fireEvent.click(within(drawer()).getByRole('tab', { name: 'Overview' }))
    expect(await within(drawer()).findByText(String(url))).toBeTruthy()
    fireEvent.click(within(drawer()).getByRole('tab', { name: 'Install' }))
  }
  await shows(B.url)
  return { ...s, store, button, shows }
}

test('clicked, switched off, switched on: the details stay on the same connector, and it comes back', async () => {
  const s = await open()
  fireEvent.click(await s.button('Disable'))
  expect(await s.button('Enable')).toBeTruthy()
  await s.shows(B.url)
  expect(s.live()).toEqual({})
  fireEvent.click(await s.button('Enable'))
  expect(await s.button('Disable')).toBeTruthy()
  await s.shows(B.url)
  expect(s.live()).toEqual({ docs: B })
  expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
})

test('clicked, switched off, removed: only that connector leaves, with a copy, and nothing else opens in its place', async () => {
  const s = await open()
  fireEvent.click(await s.button('Disable'))
  await s.button('Enable')
  fireEvent.click(await s.button('Remove'))
  const confirm = await waitFor(() => screen.getAllByRole('dialog').find((d) => d.textContent?.includes('the Specialist Agent folder'))!)
  fireEvent.click(within(confirm).getByRole('button', { name: 'Remove' }))
  await waitFor(() => expect(json(s.ctx.disabledMcp)).toEqual({ docs: A }))
  await waitFor(() => expect(s.store.get().scan.entries.filter((e) => e.source === 'mcp').map((e) => e.description)).toEqual([A.url]))
  expect(s.inTrash()).toEqual([B])
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('another program puts a third one in its place: the details close, and a confirmation left open removes nothing', async () => {
  const s = await open()
  fireEvent.click(await s.button('Remove'))
  await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(2))
  s.live({ docs: C })
  s.store.set({ scan: (await s.api.scan()) as ScanState })
  await waitFor(() => expect(screen.queryAllByRole('dialog')).toHaveLength(0))
  expect(s.store.get().drawer).toBeNull()
  expect(s.live()).toEqual({ docs: C })
})

test('an entry the agent no longer has: the window says so and reads the list again', async () => {
  const s = await open()
  const before = s.store.get().scan
  s.live({})
  await s.api.scan()
  await waitFor(() => expect(s.store.get().drawer).toBeNull())
  s.store.set({ scan: before, drawer: { key: 'mcp:docs' } })
  await screen.findByRole('dialog')
  fireEvent.click(screen.getByRole('tab', { name: 'Install' }))
  fireEvent.click(await s.button('Disable'))
  expect(await screen.findByText(/This item changed or is no longer here/)).toBeTruthy()
  await waitFor(() => expect(s.store.get().scan.entries.filter((e) => e.source === 'mcp').map((e) => e.description)).toEqual([A.url]))
  expect(s.store.get().pending.size).toBe(0)
})

test('the agent already read a third one under the same key: the click changes nothing, and the window shows the list of now', async () => {
  const s = await open()
  const before = s.store.get().scan
  s.live({ docs: C })
  await s.api.scan()
  await waitFor(() => expect(s.store.get().drawer).toBeNull())
  const b = before.entries.find((e) => e.description === B.url)!
  s.store.set({ scan: before, drawer: { key: b.key, mark: b.mark! } })
  await screen.findByRole('dialog')
  fireEvent.click(screen.getByRole('tab', { name: 'Install' }))
  fireEvent.click(await s.button('Disable'))
  expect(await screen.findByText(/This item changed or is no longer here/)).toBeTruthy()
  expect(s.live()).toEqual({ docs: C })
  expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
})
