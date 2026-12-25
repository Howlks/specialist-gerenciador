/** @vitest-environment jsdom */
// Usability review 2: the screens review 1 did not cover (Fila, Uso, Meu PC, Ajustes, the menu and "Copiar").
// job-queue.md R31; usage.md R29; my-pc.md R12, R17; settings.md R21; app-window-pwa-no-agent.md R26, R28.
// The CSS rules (the idle row, the section title and the arrow) are in tests/agent/ux-audit-styles.test.ts.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Job } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { createActions } from '../../src/interface/src/state/actions'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState, type UiState } from '../../src/interface/src/state/store'

async function mount(over: Partial<SaApi> = {}, state: (s: UiState) => Partial<UiState> = () => ({}), lang: 'pt' | 'en' = 'pt') {
  const api = { ...createDemoApi(), ...over } as SaApi
  const initial = { ...initialState(await api.boot()), lang }
  const store = createStore({ ...initial, ...state(initial) })
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={null} />
    </AppProvider>,
  )
  return { store, api }
}

const nav = (name: RegExp) => fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name }))
const texts = (store: { get: () => UiState }) => store.get().toasts.map((x) => x.text)

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
})

describe('the menu and "Copiar" (app-window-pwa-no-agent.md)', () => {
  test('in a narrow window the menu row scrolls to the current screen (R26)', async () => {
    await mount()
    const row = screen.getByRole('navigation')
    // jsdom has no layout: a 400 px row with eleven 90 px buttons, 100 px apart.
    let left = 0
    Object.defineProperties(row, {
      scrollWidth: { configurable: true, get: () => 1100 },
      clientWidth: { configurable: true, get: () => 400 },
      offsetLeft: { configurable: true, get: () => 0 },
      scrollLeft: { configurable: true, get: () => left, set: (v: number) => void (left = v) },
    })
    within(row)
      .getAllByRole('button')
      .forEach((b, i) => Object.defineProperties(b, { offsetLeft: { configurable: true, get: () => i * 100 }, offsetWidth: { configurable: true, get: () => 90 } }))
    nav(/Ajustes/)
    await screen.findByRole('heading', { level: 1, name: 'Ajustes' })
    // "Ajustes" is the eleventh (1000 px): centered in the row.
    expect(left).toBe(1000 - (400 - 90) / 2)
    // A screen already in view does not move the row.
    nav(/Meu PC/)
    await screen.findByRole('heading', { level: 1, name: 'Meu PC' })
    expect(left).toBe(845)
  })

  test('"Copiado" only when the copy went; otherwise it says to copy by hand, in both languages (R28)', async () => {
    for (const [lang, ok, fail] of [
      ['pt', 'Copiado.', 'Não deu para copiar: o navegador não deixou. Selecione o texto e copie à mão.'],
      ['en', 'Copied.', "Couldn't copy: the browser didn't allow it. Select the text and copy it yourself."],
    ] as const) {
      const demo = createDemoApi()
      const store = createStore({ ...initialState(await demo.boot()), lang })
      let answer: Promise<boolean> = Promise.resolve(true)
      const a = createActions(store, { ...demo, copy: () => answer })
      await a.copy('x')
      answer = Promise.resolve(false)
      await a.copy('x')
      answer = Promise.reject(new Error('down'))
      await a.copy('x')
      expect(texts(store)).toEqual([ok, fail, fail])
    }
  })
})

describe('Ajustes (settings.md)', () => {
  test('a setting the agent did not save warns, and the switch keeps what was saved (R21)', async () => {
    const { store } = await mount({ settings: () => Promise.reject(new Error('down')) })
    nav(/Ajustes/)
    const before = store.get().settings.autoCheck
    fireEvent.click(await screen.findByRole('switch', { name: 'Verificar atualizações sozinho' }))
    await waitFor(() => expect(texts(store)).toContain('Não consegui fazer isso agora.'))
    expect(store.get().settings.autoCheck).toBe(before)
  })
})

describe('Fila (job-queue.md)', () => {
  const job: Job = {
    id: 'j1',
    kind: 'update',
    title: 'Atualizar 2 itens',
    targets: [],
    state: 'running',
    createdAt: new Date().toISOString(),
    steps: [{ k: 'cmd', label: 'git pull', state: 'running' }],
    log: ['$ git pull'],
    approval: null,
    results: {},
  } as never

  test('the arrow is its own button with the job in its name, "Cancelar" is never inside another button, and the log is named (R31)', async () => {
    const { store } = await mount({}, () => ({ jobs: [job] }))
    nav(/Fila/)
    const toggle = await screen.findByRole('button', { name: 'Passos e log: Atualizar 2 itens' })
    // The first job starts open.
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('region', { name: 'Log da tarefa' })).toBeTruthy()
    const cancel = screen.getByRole('button', { name: 'Cancelar: Atualizar 2 itens' })
    expect(cancel.parentElement?.closest('button, [role="button"]')).toBeNull()
    expect(toggle.parentElement?.closest('button, [role="button"]')).toBeNull()
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('region', { name: 'Log da tarefa' })).toBeNull()
    expect(store.get().closedJobs.has('j1')).toBe(true)
    // A click on the head still opens it, like before.
    fireEvent.click(screen.getByText('Atualizar 2 itens'))
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
  })

  test('the names in English (R31)', async () => {
    await mount({}, () => ({ jobs: [job] }), 'en')
    nav(/Activity/)
    expect(await screen.findByRole('button', { name: 'Steps and log: Atualizar 2 itens' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancel: Atualizar 2 itens' })).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Task log' })).toBeTruthy()
  })
})

describe('Uso (usage.md)', () => {
  test('the chart by day says what it is and for how many days (R29)', async () => {
    const { store } = await mount()
    nav(/Uso/)
    expect(await screen.findByText('Usos por dia · 30 dias')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Usos por dia · 30 dias' })).toBeTruthy()
    store.set({ usageDays: 7 })
    expect(await screen.findByText('Usos por dia · 7 dias')).toBeTruthy()
  })
})

describe('Meu PC (my-pc.md)', () => {
  test('saving and going back to the detected card each say so; a memory out of range says why Save is off (R17)', async () => {
    const { store } = await mount()
    nav(/Meu PC/)
    const field = await screen.findByLabelText('Memória da placa em GB')
    expect(field.getAttribute('placeholder')).toBe('GB')
    fireEvent.change(field, { target: { value: '2000' } })
    expect(screen.getByRole('alert').textContent).toBe('Use um número de 0 a 1024.')
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(field.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id)
    expect((screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(field, { target: { value: '16' } })
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(texts(store)).toContain('Salvei. O que roda no seu PC já usa o que você informou.'))
    fireEvent.click(await screen.findByRole('button', { name: 'Usar a detectada' }))
    await waitFor(() => expect(texts(store)).toContain('Voltei para a placa detectada.'))
  })

  test('a save the agent refused says nothing was saved instead of "Salvei" (R17)', async () => {
    const { store } = await mount({ settings: () => Promise.reject(new Error('down')) })
    nav(/Meu PC/)
    fireEvent.change(await screen.findByLabelText('Memória da placa em GB'), { target: { value: '16' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(texts(store)).toEqual(['Não consegui fazer isso agora.']))
  })

  test('the programs folder here only opens, and the text points to Ajustes to change it (R12)', async () => {
    await mount()
    nav(/Meu PC/)
    expect(await screen.findByText('Onde ficam os programas e modelos que o app instala. Para trocar a pasta, vá em Ajustes.')).toBeTruthy()
    expect(screen.queryByText(/Trocar não move nada/)).toBeNull()
  })
})
