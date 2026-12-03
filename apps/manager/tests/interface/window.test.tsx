/** @vitest-environment jsdom */
// The window trades the code after the # for its key, sends the key on every call and, without a key, warns and offers to open
// a window that can confirm. Fake network: nothing leaves the test.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { NO_KEY_EVENT, createHttpApi, claimWindow } from '../../src/interface/src/api/http'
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
    history.replaceState(null, '', '/?instalar=ollama#sa-janela=' + 'c'.repeat(32))
    const requests: { url: string; init: RequestInit }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      requests.push({ url, init })
      if (url === '/api/janela') return Response.json({ janela: 'k'.repeat(43) })
      return Response.json({ ok: true, valor: { id: '1' } })
    })
    expect(await claimWindow()).toBe(true)
    expect(location.hash).toBe('')
    expect(location.search).toBe('?instalar=ollama')
    expect(JSON.parse(String(requests[0]!.init.body))).toEqual({ codigo: 'c'.repeat(32) })
    await createHttpApi().install(['ollama'])
    expect((requests[1]!.init.headers as Record<string, string>)['x-sa-janela']).toBe('k'.repeat(43))
  })

  test('without the key, the change does not run: the call comes back empty and the window warns', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ ok: false, erro: 'confirmar' }, { status: 403 }))
    let warned = false
    window.addEventListener(NO_KEY_EVENT, () => (warned = true), { once: true })
    expect(await createHttpApi().remove('plugin:x')).toBeNull()
    expect(warned).toBe(true)
  })

  test('the warning shows and the button asks the agent for a window that can confirm', async () => {
    const api = createDemoApi()
    let asked = 0
    api.pedirJanela = async () => void asked++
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

describe('403 "confirmar": the window does not pretend the job went into the queue (R8)', () => {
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
    expect(instalacoes).toEqual([[['ollama'], true]])
    expect(store.get().view).toBe('discover')
    expect(store.get().modal).toBe(plan)
    expect(store.get().toasts).toEqual([])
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

describe('403 "confirmar": the warning and the actions without the key (#131)', () => {
  test('the event says whether the request was stored, and the "guardado" text only shows when it was', async () => {
    const api = createDemoApi()
    const store = createStore({ ...initialState(await api.boot()), lang: 'pt' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    window.dispatchEvent(new CustomEvent(NO_KEY_EVENT, { detail: { guardado: false } }))
    expect(await screen.findByText(/Nada foi guardado/)).toBeTruthy()
    expect(screen.queryByText(/ficou guardado/)).toBeNull()
    window.dispatchEvent(new CustomEvent(NO_KEY_EVENT, { detail: { guardado: true } }))
    expect(await screen.findByText(/O pedido ficou guardado/)).toBeTruthy()
  })

  test('the HTTP client passes the agent\'s "guardado" on in the event', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ ok: false, erro: 'confirmar', guardado: true }, { status: 403 }))
    const details: unknown[] = []
    window.addEventListener(NO_KEY_EVENT, (e) => details.push((e as CustomEvent).detail), { once: true })
    await createHttpApi().webForget('skill:x')
    expect(details).toEqual([{ guardado: true }])
  })

  test('with empty calls (403), no action reads a field of null or pretends it worked', async () => {
    const demo = createDemoApi()
    const boot = await demo.boot()
    const empty = async () => null
    const api = { ...demo, webForget: empty, webExport: empty, settings: empty, accountErase: empty, accountLogin: empty, accountLogout: empty, accountDismiss: empty, accountSync: empty, mark: empty, clearJobs: empty, ignoreVersion: empty, rollback: empty, remove: empty, toggle: empty, update: empty } as never as typeof demo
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
    await a.webExport('skill:x')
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
    // Only a rollback with an empty return and no window bar warns (no steps or no previous version).
    expect(after.toasts.map((t) => t.text)).toEqual(['Não consegui fazer isso agora.'])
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
    window.dispatchEvent(new CustomEvent(NO_KEY_EVENT, { detail: { guardado: true } }))
    expect(await screen.findByText(/O pedido ficou guardado/)).toBeTruthy()
    window.dispatchEvent(new CustomEvent(NO_KEY_EVENT, { detail: { guardado: false } }))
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
