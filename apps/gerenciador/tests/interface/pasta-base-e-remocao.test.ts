/** @vitest-environment jsdom */
// Base folder and item removal (#132), in the window. Fake agent.
import { describe, expect, test } from 'vitest'
import type { Entry } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { translator } from '../../src/interface/src/i18n'
import { createActions } from '../../src/interface/src/state/actions'
import { removeNote } from '../../src/interface/src/state/derived'
import { createStore, initialState } from '../../src/interface/src/state/store'

describe('confirmar remoção de programa do sistema', () => {
  const prog = { key: 'program:ollama', source: 'program', id: 'ollama', itemId: 'ollama', kind: 'app', name: 'Ollama', enabled: null, can: { toggle: false, update: false, remove: true, open: true } } as Entry
  test('só o Windows promete abrir a lista; Mac e Linux dizem como, e npm diz o comando', () => {
    for (const lang of ['pt', 'en'] as const) {
      const { tl: t } = translator(lang)
      expect(t(removeNote(prog, 'win'))).toMatch(lang === 'pt' ? /Eu abro/ : /open it/)
      for (const os of ['mac', 'linux'] as const) expect(t(removeNote(prog, os))).not.toMatch(/Eu abro|open it/)
      expect(t(removeNote(prog, 'mac'))).toMatch(lang === 'pt' ? /Lixo/ : /Trash/)
      expect(t(removeNote({ ...prog, npm: 'yt-dlp' }, 'mac'))).toContain('npm uninstall -g')
    }
    expect(removeNote({ ...prog, source: 'skill' }, 'mac')).toBe('rm.skill')
  })
})

describe('abrir pasta ou arquivo', () => {
  test('caminho que não existe (pasta base antes da primeira instalação, .zip apagado) avisa', async () => {
    const demo = createDemoApi()
    const pedidos: unknown[] = []
    const api = { ...demo, open: async (t: unknown) => (pedidos.push(t), false) } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    const a = createActions(store, api)
    await a.open({ path: '/casa/SpecialistAgent' })
    await a.open({ reveal: '/casa/SpecialistAgent/Para a web/x.zip' })
    expect(pedidos).toHaveLength(2)
    expect(store.get().toasts.map((t) => t.text)).toEqual([
      'Não achei para abrir: foi apagado ou ainda não existe. A pasta dos programas é criada na primeira instalação.',
      'Não achei para abrir: foi apagado ou ainda não existe. A pasta dos programas é criada na primeira instalação.',
    ])
  })

  test('abriu, ou faltou a chave da janela: nenhum aviso de "não achei"', async () => {
    const demo = createDemoApi()
    const respostas = [true, null]
    const api = { ...demo, open: async () => respostas.shift() } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    const a = createActions(store, api)
    await a.open({ path: '/casa' })
    await a.open({ path: '/casa' })
    expect(store.get().toasts).toEqual([])
  })

  test('a chamada falhou (agente fora ou com erro): aviso genérico, sem dizer que o caminho sumiu', async () => {
    const demo = createDemoApi()
    const api = { ...demo, open: async () => Promise.reject(new Error('sem-agente')) } as never as typeof demo
    const store = createStore({ ...initialState(await demo.boot()), lang: 'pt' })
    await createActions(store, api).open({ path: '/casa/SpecialistAgent/open-webui' })
    expect(store.get().toasts.map((t) => t.text)).toEqual(['Não consegui fazer isso agora.'])
  })
})
