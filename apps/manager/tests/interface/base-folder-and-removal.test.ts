/** @vitest-environment jsdom */
// Base folder and item removal (#132), in the window. Fake agent.
import { describe, expect, test } from 'vitest'
import type { Entry } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { translator } from '../../src/interface/src/i18n'
import { createActions } from '../../src/interface/src/state/actions'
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

  test('removing a skill or a folder warns that it may stay in a folder of the app, and that the job says where (R16)', () => {
    for (const lang of ['pt', 'en'] as const) {
      const { tl: t } = translator(lang)
      for (const source of ['skill', 'folder'] as const) {
        expect(t(removeNote({ ...prog, source, kind: source === 'skill' ? 'skill' : 'app' }, 'linux'))).toMatch(lang === 'pt' ? /pasta do app, e a tarefa diz onde/ : /folder of the app, and the task says where/)
      }
    }
  })
})

describe('pick the base folder', () => {
  test('a folder the agent refuses (400 argumento) changes nothing and the window says why', async () => {
    const demo = createDemoApi()
    const api = { ...demo, pickFolder: async () => '/somente-leitura', settings: async () => Promise.reject(new Error('argumento')) } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    const before = store.get().paths.base
    const a = createActions(store, api)
    await a.pickBase()
    expect(store.get().paths.base).toBe(before)
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Não troquei a pasta: ela não existe ou não aceita gravação. Escolha outra.'])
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
    const api = { ...demo, open: async () => Promise.reject(new Error('sem-agente')) } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    await createActions(store, api).open({ path: '/casa/SpecialistAgent/open-webui' })
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Não consegui fazer isso agora.'])
  })
})
