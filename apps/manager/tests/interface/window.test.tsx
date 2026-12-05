/** @vitest-environment jsdom */
// The window trades the code after the # for its key, sends the key on every call and, without a key, warns and offers to open
// a window that can confirm. Fake network: nothing leaves the test.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { LEGACY_STORAGE_KEYS, STORAGE_KEYS } from '@specialist-agent/core/storage-keys'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AgentError, NO_KEY_EVENT, createHttpApi, claimWindow } from '../../src/interface/src/api/http'
import { AppProvider } from '../../src/interface/src/state/context'
import { createActions } from '../../src/interface/src/state/actions'
import { busyKeys } from '../../src/interface/src/state/derived'
import { createStore, initialState } from '../../src/interface/src/state/store'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('window key', () => {
  test('swaps the # code for the key, clears the URL and sends the key on every call', async () => {
    history.replaceState(null, '', '/?install=ollama#sa-window=' + 'c'.repeat(32))
    const requests: { url: string; init: RequestInit }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      requests.push({ url, init })
      if (url === '/api/window') return Response.json({ key: 'k'.repeat(43) })
      return Response.json({ ok: true, value: { id: '1' } })
    })
    expect(await claimWindow()).toBe(true)
    expect(location.hash).toBe('')
    expect(location.search).toBe('?install=ollama')
    expect(JSON.parse(String(requests[0]!.init.body))).toEqual({ code: 'c'.repeat(32) })
    await createHttpApi().install(['ollama'])
    expect((requests[1]!.init.headers as Record<string, string>)['x-sa-window']).toBe('k'.repeat(43))
    expect(localStorage.getItem(STORAGE_KEYS.windowKey)).toBe('k'.repeat(43))
  })

  test('a key a 3.2.0 window stored under its old name is sent, and moves to the English name (english-names R11)', async () => {
    vi.resetModules()
    const http = await import('../../src/interface/src/api/http')
    localStorage.setItem(LEGACY_STORAGE_KEYS[STORAGE_KEYS.windowKey]!, 'o'.repeat(43))
    const requests: RequestInit[] = []
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => (requests.push(init), Response.json({ ok: true, value: null })))
    await http.createHttpApi().install(['ollama'])
    expect((requests[0]!.headers as Record<string, string>)['x-sa-window']).toBe('o'.repeat(43))
    expect(localStorage.getItem(STORAGE_KEYS.windowKey)).toBe('o'.repeat(43))
    expect(localStorage.getItem(LEGACY_STORAGE_KEYS[STORAGE_KEYS.windowKey]!)).toBeNull()
  })

  test('without the key, the change does not run: the call comes back empty and the window warns', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ ok: false, error: 'confirm' }, { status: 403 }))
    let warned = false
    window.addEventListener(NO_KEY_EVENT, () => (warned = true), { once: true })
    expect(await createHttpApi().remove('plugin:x')).toBeNull()
    expect(warned).toBe(true)
  })

  test('a link opens in the browser only when it is http or https (app-window R5)', async () => {
    const opened: unknown[][] = []
    vi.stubGlobal('open', (...args: unknown[]) => (opened.push(args), null))
    const api = createHttpApi()
    for (const url of ['javascript:alert(1)', 'file:///c:/Windows', 'ms-settings:appsfeatures', '//evil.example/x', 'data:text/html,x']) expect(await api.open({ url }), url).toBe(false)
    expect(opened).toEqual([])
    expect(await api.open({ url: 'https://specialistagent.com.br/support' })).toBe(true)
    expect(await api.open({ url: 'HTTP://example.com' })).toBe(true)
    expect(opened).toEqual([
      ['https://specialistagent.com.br/support', '_blank', 'noopener,noreferrer'],
      ['HTTP://example.com', '_blank', 'noopener,noreferrer'],
    ])
  })

  test('the warning shows and the button asks the agent for a window that can confirm', async () => {
    const api = createDemoApi()
    let asked = 0
    api.requestWindow = async () => void asked++
    const store = createStore({ ...initialState(await api.boot()), lang: 'pt' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    window.dispatchEvent(new CustomEvent(NO_KEY_EVENT))
    expect(await screen.findByText(/não pode confirmar mudanças/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir o gerenciador' }))
    await waitFor(() => expect(asked).toBe(1))
  })

  test('Ajustes: "Desconectar as outras" asks the agent to keep only this window and says so', async () => {
    const api = createDemoApi()
    let asked = 0
    api.revokeWindows = async () => (asked++, 2)
    const store = createStore({ ...initialState(await api.boot()), lang: 'pt', view: 'settings' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    fireEvent.click(await screen.findByRole('button', { name: 'Desconectar as outras' }))
    expect(await screen.findByText(/só esta janela confirma mudanças/)).toBeTruthy()
    expect(asked).toBe(1)
  })
})

describe('403 "confirm": the window does not pretend the job went into the queue (R8)', () => {
  async function setup() {
    const demo = createDemoApi()
    const boot = await demo.boot()
    // Like the HTTP client: without the window key, the call comes back empty.
    const chamadas: string[] = []
    const empty = (name: string) => async () => (chamadas.push(name), null)
    const instalacoes: unknown[][] = []
    const api = { ...demo, update: empty('update'), toggle: empty('toggle'), remove: empty('remove'), install: async (...args: unknown[]) => (chamadas.push('install'), instalacoes.push(args), null) }
    const skill = { key: 'skill:parada', source: 'skill' as const, id: 'parada', itemId: null, kind: 'skill' as const, name: 'Parada', enabled: true, can: { toggle: true, update: true, remove: true, open: false } }
    const state = initialState(boot)
    const store = createStore({
      ...state,
      lang: 'pt',
      view: 'discover',
      scan: { ...state.scan, entries: [skill] },
      usage: { 30: { days: 30, from: '', count: {}, last: {}, perDay: {}, updatedAt: null, files: 1 } } as never,
    })
    return { store, chamadas, instalacoes, skill, a: createActions(store, api) }
  }

  test('update, updateAll, toggle, disableIdle and remove: no "Na fila", the screen stays and the item does not become busy', async () => {
    const { store, chamadas, skill, a } = await setup()
    await a.update([skill.key])
    await a.updateAll()
    await a.toggle(skill.key)
    await a.disableIdle()
    store.set({ modal: { type: 'remove', key: skill.key } })
    await a.remove(skill.key)
    expect(chamadas).toEqual(['update', 'update', 'toggle', 'toggle', 'remove'])
    expect(store.get().toasts).toEqual([])
    expect(store.get().view).toBe('discover')
    expect([...store.get().pending]).toEqual([])
    expect(busyKeys(store.get().jobs, store.get().pending).has(skill.key)).toBe(false)
  })

  test('confirmPlan: the plan stays open, without going to the Fila, and the call carries the "li os avisos" check', async () => {
    const { store, chamadas, instalacoes, a } = await setup()
    const plan = { type: 'plan' as const, ids: ['ollama'], from: 'app' as const, plan: null }
    store.set({ modal: plan })
    await a.confirmPlan(true)
    expect(chamadas).toEqual(['install'])
    // No plan read yet: no fingerprint goes with the call.
    expect(instalacoes).toEqual([[['ollama'], true, undefined, undefined]])
    expect(store.get().view).toBe('discover')
    expect(store.get().modal).toBe(plan)
    expect(store.get().toasts).toEqual([])
  })

  test('confirmPlan: a plan that changed since it opened comes back in the same modal, with a warning (install-plan R20)', async () => {
    const demo = createDemoApi()
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt', view: 'discover' })
    const shown = { ...(await demo.plan(['ollama'])), fingerprint: 'a'.repeat(64) }
    let now = { ...shown, fingerprint: 'b'.repeat(64) }
    const sent: unknown[][] = []
    // Like the agent: a fingerprint other than the plan built now is a 400.
    const install = async (...args: unknown[]) => {
      sent.push(args)
      throw new AgentError('error', 'argument')
    }
    const a = createActions(store, { ...demo, install, plan: async () => now })
    store.set({ modal: { type: 'plan', ids: ['ollama'], from: 'app', plan: shown } })
    await a.confirmPlan(true)
    expect(sent).toEqual([[['ollama'], true, 'a'.repeat(64), undefined]])
    expect(store.get().modal).toMatchObject({ type: 'plan', ids: ['ollama'], plan: now })
    expect(store.get().view).toBe('discover')
    expect(store.get().toasts.map((t) => t.text)).toEqual(['O plano mudou desde que abriu (catálogo ou PC). Confira o plano novo antes de instalar.'])
    // Refused again with the same plan (another reason): the generic warning, and the modal keeps that plan.
    now = { ...now }
    await a.confirmPlan(true)
    expect(sent.at(-1)).toEqual([['ollama'], true, 'b'.repeat(64), undefined])
    expect(store.get().toasts.at(-1)!.text).toBe('Não consegui fazer isso agora.')
    expect(store.get().modal).toMatchObject({ type: 'plan', plan: { fingerprint: 'b'.repeat(64) } })
  })

  test('with the agent answering, the usual flow goes on: says it went into the queue and goes to the Fila', async () => {
    const demo = createDemoApi()
    const boot = await demo.boot()
    const job = { id: 'j1', kind: 'update', title: 't', targets: [], state: 'queued', createdAt: '', steps: [], log: [], approval: null, results: {} } as never
    const store = createStore({ ...initialState(boot), lang: 'pt', view: 'discover' })
    const a = createActions(store, { ...demo, update: async () => job, install: async () => job })
    await a.update([])
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Na fila. Acompanhe em Fila.'])
    await a.updateAll()
    expect(store.get().view).toBe('activity')
  })
})

describe('403 "confirm": the warning and the actions without the key (#131)', () => {
  test('the event says whether the request was stored, and the "guardado" text only shows when it was', async () => {
    const api = createDemoApi()
    const store = createStore({ ...initialState(await api.boot()), lang: 'pt' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    window.dispatchEvent(new CustomEvent(NO_KEY_EVENT, { detail: { stored: false } }))
    expect(await screen.findByText(/Nada foi guardado/)).toBeTruthy()
    expect(screen.queryByText(/ficou guardado/)).toBeNull()
    window.dispatchEvent(new CustomEvent(NO_KEY_EVENT, { detail: { stored: true } }))
    expect(await screen.findByText(/O pedido ficou guardado/)).toBeTruthy()
  })

  test('the HTTP client passes the agent\'s "stored" on in the event', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ ok: false, error: 'confirm', stored: true }, { status: 403 }))
    const details: unknown[] = []
    window.addEventListener(NO_KEY_EVENT, (e) => details.push((e as CustomEvent).detail), { once: true })
    await createHttpApi().webForget('skill:x')
    expect(details).toEqual([{ stored: true }])
  })

  test('with empty calls (403), no action reads a field of null or pretends it worked', async () => {
    const demo = createDemoApi()
    const boot = await demo.boot()
    const empty = async () => null
    const api = { ...demo, webForget: empty, webExport: empty, webMarkSent: empty, settings: empty, accountErase: empty, accountLogin: empty, accountLogout: empty, accountDismiss: empty, accountSync: empty, mark: empty, clearJobs: empty, ignoreVersion: empty, rollback: empty, remove: empty, toggle: empty, update: empty } as never as typeof demo
    const entry = { key: 'skill:x', source: 'skill' as const, id: 'x', itemId: 'ollama', kind: 'skill' as const, name: 'X', enabled: true, can: { toggle: true, update: true, remove: true, open: false } }
    const base = initialState(boot)
    const store = createStore({ ...base, lang: 'pt', view: 'discover', web: [{ key: 'skill:x', name: 'X', at: '', files: [] }] as never, scan: { ...base.scan, entries: [entry] } })
    const a = createActions(store, api)
    const before = store.get()
    const { createSyncActions } = await import('../../src/interface/src/state/sync-actions')
    const { createRequestActions } = await import('../../src/interface/src/state/request-actions')
    const sync = createSyncActions(store, api, a.toast)
    const req = createRequestActions(store, api, a.toast)

    await a.webForget('skill:x')
    await a.webSend('skill:x', 'x')
    await a.webSendMany(['skill:x'])
    await a.webMarkSent('skill:x', ['x'])
    await a.saveSettings({ theme: 'dark' })
    await a.mark('ollama')
    await a.clearJobs()
    await sync.logout()
    await sync.login()
    await sync.dismissChosen('ollama')
    await sync.erase()
    await req.ignoreVersion('skill:x', '1', 'ok')
    store.set({ modal: { type: 'rollback', key: 'skill:x' } })
    await req.confirmRollback('feito')
    store.set({ modal: { type: 'bulk', action: 'remove', ids: ['ollama'], from: 'link' } })
    await req.confirmBulk('feito')

    const after = store.get()
    expect(after.web).toBe(before.web)
    expect(after.settings).toBe(before.settings)
    expect(after.account).toBe(before.account)
    expect(after.registry).toBe(before.registry)
    expect(after.jobs).toBe(before.jobs)
    expect(after.scan).toBe(before.scan)
    expect(after.view).toBe('discover')
    // Only a rollback with an empty return and no window bar warns, saying there is no previous version (no steps or no version).
    expect(after.toasts.map((t) => t.text)).toEqual(['Não há mais uma versão anterior para voltar.'])
  })

  test('an empty roll back version with the window banner already open does not warn again', async () => {
    const demo = createDemoApi()
    const api = { ...demo, rollback: async () => null } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt', needWindow: true })
    const a = createActions(store, api)
    const { createRequestActions } = await import('../../src/interface/src/state/request-actions')
    const req = createRequestActions(store, api, a.toast)
    store.set({ modal: { type: 'rollback', key: 'skill:x' } })
    await req.confirmRollback('feito')
    expect(store.get().toasts).toEqual([])
  })

  test('a 403 without a stored request does not undo the stored request warning', async () => {
    const api = createDemoApi()
    const store = createStore({ ...initialState(await api.boot()), lang: 'pt' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    window.dispatchEvent(new CustomEvent(NO_KEY_EVENT, { detail: { stored: true } }))
    expect(await screen.findByText(/O pedido ficou guardado/)).toBeTruthy()
    window.dispatchEvent(new CustomEvent(NO_KEY_EVENT, { detail: { stored: false } }))
    await waitFor(() => expect(store.get().needSaved).toBe(true))
    expect(screen.queryByText(/Nada foi guardado/)).toBeNull()
  })

  test('roll back version and bulk actions: a call error becomes a warning and nothing says it went into the queue', async () => {
    const demo = createDemoApi()
    const boot = await demo.boot()
    const failure = async () => {
      throw new Error('x')
    }
    const api = { ...demo, rollback: failure, remove: failure } as never as typeof demo
    const entry = { key: 'skill:x', source: 'skill' as const, id: 'x', itemId: 'ollama', kind: 'skill' as const, name: 'X', enabled: true, can: { toggle: true, update: true, remove: true, open: false } }
    const base = initialState(boot)
    const store = createStore({ ...base, lang: 'pt', view: 'discover', scan: { ...base.scan, entries: [entry] } })
    const a = createActions(store, api)
    const { createRequestActions } = await import('../../src/interface/src/state/request-actions')
    const req = createRequestActions(store, api, a.toast)
    store.set({ modal: { type: 'rollback', key: 'skill:x' } })
    await req.confirmRollback('feito')
    store.set({ modal: { type: 'bulk', action: 'remove', ids: ['ollama'], from: 'link' } })
    await req.confirmBulk('feito')
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Não consegui fazer isso agora.', 'Não consegui fazer isso agora.'])
    expect(store.get().view).toBe('discover')
  })
})
