/** @vitest-environment jsdom */
// Base folder and item removal (#132), in the window. Fake agent.
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { Entry } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AgentError } from '../../src/interface/src/api/http'
import { translator } from '../../src/interface/src/i18n'
import { createActions } from '../../src/interface/src/state/actions'
import { AppProvider } from '../../src/interface/src/state/context'
import { OwnTrashRow } from '../../src/interface/src/features/settings/OwnTrashRow'
import { removeNote } from '../../src/interface/src/state/derived'
import { createStore, initialState } from '../../src/interface/src/state/store'

describe('confirm the removal of a system program', () => {
  const prog = { key: 'program:ollama', source: 'program', id: 'ollama', itemId: 'ollama', kind: 'app', name: 'Ollama', enabled: null, can: { toggle: false, update: false, remove: true, open: true } } as Entry
  test('only Windows promises to open the list; Mac and Linux say how, and npm says the command', () => {
    for (const lang of ['pt', 'en'] as const) {
      const { tl: t } = translator(lang)
      expect(t(removeNote(prog, 'win'))).toMatch(lang === 'pt' ? /Eu abro/ : /open it/)
      for (const os of ['mac', 'linux'] as const) expect(t(removeNote(prog, os))).not.toMatch(/Eu abro|open it/)
      expect(t(removeNote(prog, 'mac'))).toMatch(lang === 'pt' ? /Lixo/ : /Trash/)
      expect(t(removeNote({ ...prog, npm: 'yt-dlp' }, 'mac'))).toContain('npm uninstall -g')
    }
    expect(removeNote({ ...prog, source: 'skill' }, 'mac')).toBe('rm.skill')
  })

  test("removing a skill or a folder says it goes to the app's trash and how it comes back (R16)", () => {
    for (const lang of ['pt', 'en'] as const) {
      const { tl: t } = translator(lang)
      for (const source of ['skill', 'folder'] as const) {
        expect(t(removeNote({ ...prog, source, kind: source === 'skill' ? 'skill' : 'app' }, 'linux'))).toMatch(lang === 'pt' ? /lixeira do app.*specialist-agent remove --undo/ : /app's trash.*specialist-agent remove --undo/)
      }
    }
  })
})

describe("the app's own trash in Settings", () => {
  afterEach(cleanup)

  test('shows the size, asks before emptying and empties only after the confirmation (files on disk R15)', async () => {
    const demo = createDemoApi()
    let emptied = 0
    const api = { ...demo, trashInfo: async () => ({ items: 2, bytes: 5 * 1024 * 1024 }), emptyTrash: async () => (emptied++, { items: 0, bytes: 0 }) } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    render(createElement(AppProvider, { store, api, children: createElement(OwnTrashRow) }))
    expect(await screen.findByText(/em 2 itens/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Esvaziar/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Esvaziar a lixeira do app?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Esvaziar/ }))
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(emptied).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: /Esvaziar/ }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Esvaziar/ }))
    await waitFor(() => expect(emptied).toBe(1))
    expect(await screen.findByText(/^Vazia\./)).toBeTruthy()
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Pronto: a lixeira do app está vazia.'])
  })
})

describe('pick the base folder', () => {
  test('a folder the agent refuses (400 argument) changes nothing and the window says why', async () => {
    const demo = createDemoApi()
    let answer: Error = new AgentError('error', 'argument')
    const api = { ...demo, pickFolder: async () => '/somente-leitura', settings: async () => Promise.reject(answer) } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    const before = store.get().paths.base
    const a = createActions(store, api)
    await a.pickBase()
    expect(store.get().paths.base).toBe(before)
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Não troquei a pasta: ela não existe ou não aceita gravação. Escolha outra.'])
    // Another failure (the agent dropped) is the usual warning, not a word about the folder.
    answer = new AgentError('no-agent')
    await a.pickBase()
    expect(store.get().toasts.at(-1)!.text).not.toContain('Não troquei a pasta')
  })
})

describe('open folder or file', () => {
  test('a path that does not exist (base folder before the first install, deleted .zip) warns', async () => {
    const demo = createDemoApi()
    const requests: unknown[] = []
    const api = { ...demo, open: async (t: unknown) => (requests.push(t), false) } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    const a = createActions(store, api)
    await a.open({ path: '/casa/SpecialistAgent' })
    await a.open({ reveal: '/casa/SpecialistAgent/Para a web/x.zip' })
    expect(requests).toHaveLength(2)
    expect(store.get().toasts.map((t) => t.text)).toEqual([
      'Não achei para abrir: foi apagado ou ainda não existe. A pasta dos programas é criada na primeira instalação.',
      'Não achei para abrir: foi apagado ou ainda não existe. A pasta dos programas é criada na primeira instalação.',
    ])
  })

  test('opened, or the window key was missing: no "não achei" warning', async () => {
    const demo = createDemoApi()
    const responses = [true, null]
    const api = { ...demo, open: async () => responses.shift() } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    const a = createActions(store, api)
    await a.open({ path: '/casa' })
    await a.open({ path: '/casa' })
    expect(store.get().toasts).toEqual([])
  })

  test('the call failed (agent down or with an error): generic warning, without saying the path is gone', async () => {
    const demo = createDemoApi()
    const api = { ...demo, open: async () => Promise.reject(new Error('no-agent')) } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    await createActions(store, api).open({ path: '/casa/SpecialistAgent/open-webui' })
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Não consegui fazer isso agora.'])
  })
})
