/** @vitest-environment jsdom */
// Installed, Discover and Settings screens (#136): notification permission on the click of every action that starts a job, the
// notifications switch with the browser blocking, the affiliate warning that does not go away, the "novos" chip and the agent
// failure in the actions becoming a warning, "Atualizar tudo", the popular ones in the suggestions and the queue cleared in another window.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry, Job, Settings } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AgentError } from '../../src/interface/src/api/http'
import { DiscoverBody } from '../../src/interface/src/features/discover/DiscoverScreen'
import { InstalledTop } from '../../src/interface/src/features/installed/InstalledScreen'
import { suggestions } from '../../src/interface/src/features/installed/suggestion-rules'
import { CloudOffer } from '../../src/interface/src/features/pc/CloudOffer'
import { SettingsBody } from '../../src/interface/src/features/settings/SettingsScreen'
import { translator } from '../../src/interface/src/i18n'
import { createActions } from '../../src/interface/src/state/actions'
import { AppProvider } from '../../src/interface/src/state/context'
import { connectEvents } from '../../src/interface/src/state/events'
import { createRequestActions } from '../../src/interface/src/state/request-actions'
import { createStore, initialState, type UiState } from '../../src/interface/src/state/store'

const can = { toggle: true, update: true, remove: true, open: true }
const ent = (key: string, over: Partial<Entry> = {}): Entry => ({ key, source: 'skill', id: key, name: key, itemId: null, kind: 'skill', enabled: true, can, ...over })
const job = (id: string, targets: string[]): Job => ({
  id, kind: 'disable', title: id, targets, state: 'running', createdAt: '2026-11-30T00:00:00Z', steps: [], log: [], approval: null, results: {},
})

/** Fake Notification: the current permission and how many times the browser was asked. */
let permission: NotificationPermission = 'default'
let response: NotificationPermission = 'granted'
const ask = vi.fn(async () => {
  permission = response
  return response
})
class FakeNotification {
  static get permission() {
    return permission
  }
  static requestPermission = ask
}

beforeEach(() => {
  permission = 'default'
  response = 'granted'
  ask.mockClear()
  vi.stubGlobal('Notification', FakeNotification)
  Object.defineProperty(window, 'Notification', { value: FakeNotification, configurable: true, writable: true })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  delete (window as { Notification?: unknown }).Notification
})

async function setup(over: Partial<UiState> = {}, api: Partial<SaApi> = {}) {
  const demo = createDemoApi()
  const initial = initialState(await demo.boot())
  const store = createStore({ ...initial, lang: 'pt', ...over })
  const toasts: string[] = []
  const all = { ...demo, ...api } as SaApi
  const a = createActions(store, all)
  const r = createRequestActions(store, all, (t) => toasts.push(t))
  return { store, api: all, a, r, toasts }
}

const late = <T,>(v: T) => new Promise<T>((ok) => setTimeout(() => ok(v), 5))

describe('notification permission on the click (item 1)', () => {
  const withNotify = (initial: UiState, notify = true, extra: Partial<UiState> = {}): Partial<UiState> => ({
    settings: { ...initial.settings, notify },
    scan: { ...initial.scan, entries: [ent('k'), ent('x', { itemId: 'x' })], statuses: {}, previous: { k: { version: '1.0.0' } as never } },
    ...extra,
  })

  test('enable/disable, disable idle items, remove, roll back version and confirm the batch ask before the first await', async () => {
    const demo = createDemoApi()
    const initial = initialState(await demo.boot())
    const api: Partial<SaApi> = {
      toggle: (key) => late(job('j-' + key, [key])),
      remove: (key) => late(job('r-' + key, [key])),
      rollback: (key) => late(job('b-' + key, [key])),
      dismissRequest: () => late(undefined as never),
    }
    const usage = { 7: null, 30: { days: 30, from: '', count: {}, last: {}, perDay: {}, updatedAt: null, files: 1 }, 90: null } as never
    const cases: [string, (m: Awaited<ReturnType<typeof setup>>) => Promise<unknown>, Partial<UiState>][] = [
      ['toggle', (m) => m.a.toggle('k'), {}],
      ['disableIdle', (m) => m.a.disableIdle(), { usage, usageDays: 30 }],
      ['remove', (m) => m.a.remove('k'), {}],
      ['confirmRollback', (m) => m.r.confirmRollback('ok'), { modal: { type: 'rollback', key: 'k' } }],
      ['confirmBulk', (m) => m.r.confirmBulk('ok'), { modal: { type: 'bulk', action: 'disable', ids: ['x'], from: 'link', request: true } }],
    ]
    for (const [name, action, extra] of cases) {
      ask.mockClear()
      permission = 'default'
      const m = await setup(withNotify(initial, true, extra), api)
      const p = action(m)
      // Still within the gesture: the action did not wait for anything before asking.
      expect(ask, name).toHaveBeenCalledTimes(1)
      await p
    }
  })

  test('with notifications off in the settings, no action asks', async () => {
    const demo = createDemoApi()
    const initial = initialState(await demo.boot())
    const m = await setup(withNotify(initial, false), { toggle: (key) => late(job('j-' + key, [key])), remove: (key) => late(job('r-' + key, [key])) })
    await m.a.toggle('k')
    await m.a.remove('k')
    expect(ask).not.toHaveBeenCalled()
  })
})

describe('cloud affiliate notice (item 3)', () => {
  async function offer(affiliates: Record<string, unknown>, lang: 'pt' | 'en' = 'pt') {
    const m = await setup({ lang, feed: { affiliates } as never })
    render(
      <AppProvider store={m.store} api={m.api}>
        <CloudOffer />
      </AppProvider>,
    )
  }
  const cloud = { url: 'https://exemplo.com', name: 'Nuvem' }

  test('blank notice in the feed: the default text goes in', async () => {
    await offer({ cloud, notice: '   ', noticeEn: ' ' })
    expect(screen.getByText(/Link de afiliado: podemos ganhar uma comissão/)).toBeTruthy()
  })

  test('in English, a blank noticeEn falls back to the feed notice; both blank, to the default', async () => {
    await offer({ cloud, notice: 'Aviso do feed', noticeEn: '  ' }, 'en')
    expect(screen.getByText('Aviso do feed')).toBeTruthy()
    cleanup()
    await offer({ cloud, notice: ' ', noticeEn: '  ' }, 'en')
    expect(screen.getByText(/Affiliate link: we may earn a commission/)).toBeTruthy()
  })
})

describe('"novos" filter in Descobrir (item 4)', () => {
  afterEach(() => history.replaceState(null, '', '/'))

  test('the link with new=1 shows the chip, which turns the filter off and removes the count', async () => {
    const m = await setup()
    m.store.set({ filters: { ...m.store.get().filters, discover: { ...m.store.get().filters.discover, newProjects: true } } })
    render(
      <AppProvider store={m.store} api={m.api}>
        <DiscoverBody />
      </AppProvider>,
    )
    expect(screen.getByRole('button', { name: /^Filtros \(1\)/ })).toBeTruthy()
    const chip = screen.getByRole('button', { name: /Mostrar projetos novos/, pressed: true })
    fireEvent.click(chip)
    expect(m.store.get().filters.discover.newProjects).toBe(false)
    expect(screen.queryByRole('button', { name: /Mostrar projetos novos/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Filtros$/ })).toBeTruthy()
  })
})

describe('agent failure in the actions (item 5)', () => {
  test('update, update all, enable/disable, remove, mark and clear warn and leave no rejection or pending state', async () => {
    const failure = async () => {
      throw new AgentError('no-agent')
    }
    const demo = createDemoApi()
    const initial = initialState(await demo.boot())
    const entries = [ent('k', { itemId: 'x' })]
    const m = await setup(
      { scan: { ...initial.scan, entries, statuses: { k: { status: 'update' } as never } }, modal: { type: 'remove', key: 'k' } },
      { update: failure, toggle: failure, remove: failure, mark: failure, clearJobs: failure, cancel: failure, answer: failure },
    )
    const error = 'Não consegui fazer isso agora.'
    const warnings = () => m.store.get().toasts.filter((x) => x.text === error).length
    await expect(m.a.update(['k'])).resolves.toBeUndefined()
    await expect(m.a.updateAll()).resolves.toBeUndefined()
    expect(m.store.get().view).not.toBe('activity')
    await expect(m.a.toggle('k')).resolves.toBeUndefined()
    expect(m.store.get().pending.size).toBe(0)
    await expect(m.a.remove('k')).resolves.toBeUndefined()
    // The remove modal stays: nothing got into the queue.
    expect(m.store.get().modal).toEqual({ type: 'remove', key: 'k' })
    await expect(m.a.mark('x')).resolves.toBeUndefined()
    await expect(m.a.clearJobs()).resolves.toBeUndefined()
    m.a.cancel('j')
    m.a.answer('j', null)
    await new Promise((r) => setTimeout(r, 0))
    expect(warnings()).toBe(8)
  })
})

describe('"Atualizar tudo" counts only what can update (item 6)', () => {
  async function renderTop(entries: Entry[]) {
    const m = await setup()
    const statuses = Object.fromEntries(entries.map((e) => [e.key, { status: 'update' }]))
    m.store.set({ scan: { ...m.store.get().scan, entries, statuses: statuses as never } })
    render(
      <AppProvider store={m.store} api={m.api}>
        <InstalledTop />
      </AppProvider>,
    )
  }
  const without = { ...can, update: false }

  test('an item without can.update stays out of the number', async () => {
    await renderTop([ent('a'), ent('b'), ent('c', { can: without })])
    expect(screen.getByRole('button', { name: 'Atualizar tudo (2)' })).toBeTruthy()
  })

  test('none can update: the button does not show', async () => {
    await renderTop([ent('a', { can: without }), ent('b', { can: without })])
    expect(screen.queryByRole('button', { name: /Atualizar tudo/ })).toBeNull()
  })
})

describe('popular suggestions (item 7)', () => {
  const item = (id: string, gh: Record<string, unknown> = {}) => ({ id, cats: [], gh: { stars: 1000, ...gh } }) as unknown as CatalogItem
  test('an archived popular item or one that does not run on the PC is not suggested', () => {
    const items = [item('superpowers', { archived: true }), item('frontend-design'), item('anthropic-skills'), item('claude-hud')]
    const byId = Object.fromEntries(items.map((m) => [m.id, m]))
    const r = suggestions({ items, packs: [] } as never, byId, new Set(), (m) => m.id !== 'frontend-design')
    expect(r.map((s) => s.item.id)).toEqual(['anthropic-skills', 'claude-hud'])
    expect(r.every((s) => s.why === 'popular')).toBe(true)
  })

  test('the label of the fixed list says it is a curated pick, not an install count (installed-screen R19)', () => {
    expect(translator('pt').t('sug.popular')).toBe('Escolhas da curadoria')
    expect(translator('en').t('sug.popular')).toBe('Curated picks')
    for (const lang of ['pt', 'en'] as const) expect(translator(lang).t('sug.popular')).not.toMatch(/instal/i)
  })
})

describe('queue cleared in another window (item 8)', () => {
  test('the jobs event replaces the window\'s job list', async () => {
    const listeners = new Map<string, (d: unknown) => void>()
    const m = await setup({ jobs: [job('a', ['x']), job('b', ['y'])] })
    const api = { ...m.api, on: (ev: string, fn: (d: unknown) => void) => (listeners.set(ev, fn), () => undefined) } as unknown as SaApi
    const disconnect = connectEvents(m.store, api, {} as never)
    listeners.get('jobs')?.([job('b', ['y'])])
    expect(m.store.get().jobs.map((j) => j.id)).toEqual(['b'])
    disconnect()
  })
})

describe('notifications switch in Ajustes (item 2)', () => {
  async function renderScreen(notify: boolean) {
    const saved: Partial<Settings>[] = []
    const m = await setup({}, {})
    const initial = m.store.get()
    m.store.set({ settings: { ...initial.settings, notify } })
    const api = {
      ...m.api,
      settings: async (patch: Partial<Settings>) => {
        saved.push(patch)
        return { settings: { ...m.store.get().settings, ...patch }, lang: 'pt' as const, paths: m.store.get().paths }
      },
    } as SaApi
    render(
      <AppProvider store={m.store} api={api}>
        <SettingsBody />
      </AppProvider>,
    )
    const notifySwitch = () => screen.getByRole('switch', { name: 'Avisar quando uma tarefa terminar' })
    return { saved, notifySwitch, store: m.store }
  }

  test('with the browser blocking, does not turn on and says where to allow it', async () => {
    permission = 'denied'
    const { saved, notifySwitch } = await renderScreen(false)
    expect(screen.getByText(/O navegador bloqueou os avisos/)).toBeTruthy()
    fireEvent.click(notifySwitch())
    expect(ask).not.toHaveBeenCalled()
    expect(saved).toEqual([])
    expect(notifySwitch().getAttribute('aria-checked')).toBe('false')
  })

  test('on but blocked in the browser: shows off, with the reason', async () => {
    permission = 'denied'
    const { notifySwitch } = await renderScreen(true)
    expect(notifySwitch().getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText(/clique no cadeado/)).toBeTruthy()
  })

  test('the person refuses the request: the switch stays off and the screen explains', async () => {
    response = 'denied'
    const { saved, notifySwitch } = await renderScreen(false)
    await act(async () => {
      fireEvent.click(notifySwitch())
    })
    expect(ask).toHaveBeenCalledTimes(1)
    expect(saved).toEqual([])
    expect(notifySwitch().getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText(/O navegador bloqueou os avisos/)).toBeTruthy()
  })

  test('the person allows: the setting turns on', async () => {
    const { saved, notifySwitch } = await renderScreen(false)
    await act(async () => {
      fireEvent.click(notifySwitch())
    })
    expect(ask).toHaveBeenCalledTimes(1)
    expect(saved).toEqual([{ notify: true }])
    expect(notifySwitch().getAttribute('aria-checked')).toBe('true')
  })

  test('on and blocked, the person allows through the padlock: the first click turns on, without saving off', async () => {
    permission = 'denied'
    const { saved, notifySwitch } = await renderScreen(true)
    expect(notifySwitch().getAttribute('aria-checked')).toBe('false')
    permission = 'granted'
    await act(async () => {
      fireEvent.click(notifySwitch())
    })
    expect(saved).not.toContainEqual({ notify: false })
    expect(ask).not.toHaveBeenCalled()
    expect(notifySwitch().getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByText(/O navegador bloqueou os avisos/)).toBeNull()
  })

  test('on and blocked, the permission goes back to "ask": the click asks and turns on if the person allows', async () => {
    permission = 'denied'
    const { saved, notifySwitch } = await renderScreen(true)
    permission = 'default'
    await act(async () => {
      fireEvent.click(notifySwitch())
    })
    expect(ask).toHaveBeenCalledTimes(1)
    expect(saved).not.toContainEqual({ notify: false })
    expect(notifySwitch().getAttribute('aria-checked')).toBe('true')
  })
})
