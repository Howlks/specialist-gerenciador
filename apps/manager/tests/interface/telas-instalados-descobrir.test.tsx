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
import { ErroAgente } from '../../src/interface/src/api/http'
import { DiscoverBody } from '../../src/interface/src/features/discover/DiscoverScreen'
import { InstalledTop } from '../../src/interface/src/features/installed/InstalledScreen'
import { suggestions } from '../../src/interface/src/features/installed/suggestion-rules'
import { CloudOffer } from '../../src/interface/src/features/pc/CloudOffer'
import { SettingsBody } from '../../src/interface/src/features/settings/SettingsScreen'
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
let permissao: NotificationPermission = 'default'
let resposta: NotificationPermission = 'granted'
const pedir = vi.fn(async () => {
  permissao = resposta
  return resposta
})
class NotificacaoFalsa {
  static get permission() {
    return permissao
  }
  static requestPermission = pedir
}

beforeEach(() => {
  permissao = 'default'
  resposta = 'granted'
  pedir.mockClear()
  vi.stubGlobal('Notification', NotificacaoFalsa)
  Object.defineProperty(window, 'Notification', { value: NotificacaoFalsa, configurable: true, writable: true })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  delete (window as { Notification?: unknown }).Notification
})

async function montar(over: Partial<UiState> = {}, api: Partial<SaApi> = {}) {
  const demo = createDemoApi()
  const inicial = initialState(await demo.boot())
  const store = createStore({ ...inicial, lang: 'pt', ...over })
  const toasts: string[] = []
  const tudo = { ...demo, ...api } as SaApi
  const a = createActions(store, tudo)
  const r = createRequestActions(store, tudo, (t) => toasts.push(t))
  return { store, api: tudo, a, r, toasts }
}

const tarde = <T,>(v: T) => new Promise<T>((ok) => setTimeout(() => ok(v), 5))

describe('permissão dos avisos no clique (item 1)', () => {
  const comNotify = (inicial: UiState, notify = true, extra: Partial<UiState> = {}): Partial<UiState> => ({
    settings: { ...inicial.settings, notify },
    scan: { ...inicial.scan, entries: [ent('k'), ent('x', { itemId: 'x' })], statuses: {}, previous: { k: { version: '1.0.0' } as never } },
    ...extra,
  })

  test('ligar/desligar, desativar os ociosos, remover, voltar versão e confirmar o lote pedem antes do primeiro await', async () => {
    const demo = createDemoApi()
    const inicial = initialState(await demo.boot())
    const api: Partial<SaApi> = {
      toggle: (key) => tarde(job('j-' + key, [key])),
      remove: (key) => tarde(job('r-' + key, [key])),
      rollback: (key) => tarde(job('b-' + key, [key])),
      dismissRequest: () => tarde(undefined as never),
    }
    const usage = { 7: null, 30: { days: 30, from: '', count: {}, last: {}, perDay: {}, updatedAt: null, files: 1 }, 90: null } as never
    const casos: [string, (m: Awaited<ReturnType<typeof montar>>) => Promise<unknown>, Partial<UiState>][] = [
      ['toggle', (m) => m.a.toggle('k'), {}],
      ['disableIdle', (m) => m.a.disableIdle(), { usage, usageDays: 30 }],
      ['remove', (m) => m.a.remove('k'), {}],
      ['confirmRollback', (m) => m.r.confirmRollback('ok'), { modal: { type: 'rollback', key: 'k' } }],
      ['confirmBulk', (m) => m.r.confirmBulk('ok'), { modal: { type: 'bulk', action: 'disable', ids: ['x'], from: 'link', pedido: true } }],
    ]
    for (const [nome, acao, extra] of casos) {
      pedir.mockClear()
      permissao = 'default'
      const m = await montar(comNotify(inicial, true, extra), api)
      const p = acao(m)
      // Still within the gesture: the action did not wait for anything before asking.
      expect(pedir, nome).toHaveBeenCalledTimes(1)
      await p
    }
  })

  test('com os avisos desligados nos ajustes, nenhuma ação pergunta', async () => {
    const demo = createDemoApi()
    const inicial = initialState(await demo.boot())
    const m = await montar(comNotify(inicial, false), { toggle: (key) => tarde(job('j-' + key, [key])), remove: (key) => tarde(job('r-' + key, [key])) })
    await m.a.toggle('k')
    await m.a.remove('k')
    expect(pedir).not.toHaveBeenCalled()
  })
})

describe('aviso de afiliado da nuvem (item 3)', () => {
  async function oferta(afiliados: Record<string, unknown>, lang: 'pt' | 'en' = 'pt') {
    const m = await montar({ lang, feed: { afiliados } as never })
    render(
      <AppProvider store={m.store} api={m.api}>
        <CloudOffer />
      </AppProvider>,
    )
  }
  const nuvem = { url: 'https://exemplo.com', nome: 'Nuvem' }

  test('aviso em branco no feed: entra o texto padrão', async () => {
    await oferta({ nuvem, aviso: '   ', avisoEn: ' ' })
    expect(screen.getByText(/Link de afiliado: podemos ganhar uma comissão/)).toBeTruthy()
  })

  test('em inglês, avisoEn em branco cai no aviso do feed; os dois em branco, no padrão', async () => {
    await oferta({ nuvem, aviso: 'Aviso do feed', avisoEn: '  ' }, 'en')
    expect(screen.getByText('Aviso do feed')).toBeTruthy()
    cleanup()
    await oferta({ nuvem, aviso: ' ', avisoEn: '  ' }, 'en')
    expect(screen.getByText(/Affiliate link: we may earn a commission/)).toBeTruthy()
  })
})

describe('filtro "novos" no Descobrir (item 4)', () => {
  afterEach(() => history.replaceState(null, '', '/'))

  test('o link com novos=1 mostra o chip, que desliga o filtro e tira a contagem', async () => {
    const m = await montar()
    m.store.set({ filters: { ...m.store.get().filters, discover: { ...m.store.get().filters.discover, novos: true } } })
    render(
      <AppProvider store={m.store} api={m.api}>
        <DiscoverBody />
      </AppProvider>,
    )
    expect(screen.getByRole('button', { name: /^Filtros \(1\)/ })).toBeTruthy()
    const chip = screen.getByRole('button', { name: /Mostrar projetos novos/, pressed: true })
    fireEvent.click(chip)
    expect(m.store.get().filters.discover.novos).toBe(false)
    expect(screen.queryByRole('button', { name: /Mostrar projetos novos/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Filtros$/ })).toBeTruthy()
  })
})

describe('falha do agente nas ações (item 5)', () => {
  test('atualizar, atualizar tudo, ligar/desligar, remover, marcar e limpar avisam e não deixam rejeição nem pendente', async () => {
    const falha = async () => {
      throw new ErroAgente('sem-agente')
    }
    const demo = createDemoApi()
    const inicial = initialState(await demo.boot())
    const entries = [ent('k', { itemId: 'x' })]
    const m = await montar(
      { scan: { ...inicial.scan, entries, statuses: { k: { status: 'atualizar' } as never } }, modal: { type: 'remove', key: 'k' } },
      { update: falha, toggle: falha, remove: falha, mark: falha, clearJobs: falha, cancel: falha, answer: falha },
    )
    const erro = 'Não consegui fazer isso agora.'
    const avisos = () => m.store.get().toasts.filter((x) => x.text === erro).length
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
    expect(avisos()).toBe(8)
  })
})

describe('"Atualizar tudo" conta só o que pode atualizar (item 6)', () => {
  async function topo(entries: Entry[]) {
    const m = await montar()
    const statuses = Object.fromEntries(entries.map((e) => [e.key, { status: 'atualizar' }]))
    m.store.set({ scan: { ...m.store.get().scan, entries, statuses: statuses as never } })
    render(
      <AppProvider store={m.store} api={m.api}>
        <InstalledTop />
      </AppProvider>,
    )
  }
  const sem = { ...can, update: false }

  test('item sem can.update fica fora do número', async () => {
    await topo([ent('a'), ent('b'), ent('c', { can: sem })])
    expect(screen.getByRole('button', { name: 'Atualizar tudo (2)' })).toBeTruthy()
  })

  test('nenhum pode atualizar: o botão não aparece', async () => {
    await topo([ent('a', { can: sem }), ent('b', { can: sem })])
    expect(screen.queryByRole('button', { name: /Atualizar tudo/ })).toBeNull()
  })
})

describe('sugestões populares (item 7)', () => {
  const item = (id: string, gh: Record<string, unknown> = {}) => ({ id, cats: [], gh: { estrelas: 1000, ...gh } }) as unknown as CatalogItem
  test('popular arquivado ou que não roda no PC não é sugerido', () => {
    const itens = [item('superpowers', { arquivado: true }), item('frontend-design'), item('anthropic-skills'), item('claude-hud')]
    const byId = Object.fromEntries(itens.map((m) => [m.id, m]))
    const r = suggestions({ itens, pacotes: [] } as never, byId, new Set(), (m) => m.id !== 'frontend-design')
    expect(r.map((s) => s.item.id)).toEqual(['anthropic-skills', 'claude-hud'])
    expect(r.every((s) => s.why === 'popular')).toBe(true)
  })
})

describe('fila limpa em outra janela (item 8)', () => {
  test('o evento jobs troca a lista de tarefas da janela', async () => {
    const ouvintes = new Map<string, (d: unknown) => void>()
    const m = await montar({ jobs: [job('a', ['x']), job('b', ['y'])] })
    const api = { ...m.api, on: (ev: string, fn: (d: unknown) => void) => (ouvintes.set(ev, fn), () => undefined) } as unknown as SaApi
    const desligar = connectEvents(m.store, api, {} as never)
    ouvintes.get('jobs')?.([job('b', ['y'])])
    expect(m.store.get().jobs.map((j) => j.id)).toEqual(['b'])
    desligar()
  })
})

describe('interruptor de avisos nos Ajustes (item 2)', () => {
  async function tela(notify: boolean) {
    const salvos: Partial<Settings>[] = []
    const m = await montar({}, {})
    const inicial = m.store.get()
    m.store.set({ settings: { ...inicial.settings, notify } })
    const api = {
      ...m.api,
      settings: async (patch: Partial<Settings>) => {
        salvos.push(patch)
        return { settings: { ...m.store.get().settings, ...patch }, lang: 'pt' as const, paths: m.store.get().paths }
      },
    } as SaApi
    render(
      <AppProvider store={m.store} api={api}>
        <SettingsBody />
      </AppProvider>,
    )
    const chave = () => screen.getByRole('switch', { name: 'Avisar quando uma tarefa terminar' })
    return { salvos, chave, store: m.store }
  }

  test('com o navegador bloqueando, não liga e diz onde liberar', async () => {
    permissao = 'denied'
    const { salvos, chave } = await tela(false)
    expect(screen.getByText(/O navegador bloqueou os avisos/)).toBeTruthy()
    fireEvent.click(chave())
    expect(pedir).not.toHaveBeenCalled()
    expect(salvos).toEqual([])
    expect(chave().getAttribute('aria-checked')).toBe('false')
  })

  test('ligado mas bloqueado no navegador: aparece desligado, com o motivo', async () => {
    permissao = 'denied'
    const { chave } = await tela(true)
    expect(chave().getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText(/clique no cadeado/)).toBeTruthy()
  })

  test('a pessoa recusa o pedido: o interruptor fica desligado e a tela explica', async () => {
    resposta = 'denied'
    const { salvos, chave } = await tela(false)
    await act(async () => {
      fireEvent.click(chave())
    })
    expect(pedir).toHaveBeenCalledTimes(1)
    expect(salvos).toEqual([])
    expect(chave().getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText(/O navegador bloqueou os avisos/)).toBeTruthy()
  })

  test('a pessoa permite: o ajuste liga', async () => {
    const { salvos, chave } = await tela(false)
    await act(async () => {
      fireEvent.click(chave())
    })
    expect(pedir).toHaveBeenCalledTimes(1)
    expect(salvos).toEqual([{ notify: true }])
    expect(chave().getAttribute('aria-checked')).toBe('true')
  })

  test('ligado e bloqueado, a pessoa libera pelo cadeado: o primeiro clique liga, sem gravar desligado', async () => {
    permissao = 'denied'
    const { salvos, chave } = await tela(true)
    expect(chave().getAttribute('aria-checked')).toBe('false')
    permissao = 'granted'
    await act(async () => {
      fireEvent.click(chave())
    })
    expect(salvos).not.toContainEqual({ notify: false })
    expect(pedir).not.toHaveBeenCalled()
    expect(chave().getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByText(/O navegador bloqueou os avisos/)).toBeNull()
  })

  test('ligado e bloqueado, a permissão volta a "perguntar": o clique pergunta e liga se a pessoa permitir', async () => {
    permissao = 'denied'
    const { salvos, chave } = await tela(true)
    permissao = 'default'
    await act(async () => {
      fireEvent.click(chave())
    })
    expect(pedir).toHaveBeenCalledTimes(1)
    expect(salvos).not.toContainEqual({ notify: false })
    expect(chave().getAttribute('aria-checked')).toBe('true')
  })
})
