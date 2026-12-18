/** @vitest-environment jsdom */
// My PC in the window: the reason when the detection fails.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Hardware, Progress, Settings, UsageByDays } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AgentError } from '../../src/interface/src/api/http'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

const ERROR: Hardware = { pc: { os: 'win', brand: '', vram: null, ram: null, name: '', source: 'error', note: 'o PowerShell não respondeu' }, prereqs: {}, freeDisk: null }

/** Opens My PC with the demo API, replacing the calls with `over` and the PC data that came at boot. */
async function openMyPc(over: Partial<SaApi> = {}, hw?: Hardware | null, lang: 'pt' | 'en' = 'pt', settings: Partial<Settings> = {}) {
  const api = { ...createDemoApi(), ...over } as SaApi
  const boot = await api.boot()
  const initial = initialState(boot)
  const store = createStore({ ...initial, settings: { ...initial.settings, ...settings }, lang, ...(hw !== undefined ? { hw } : {}) })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  const name = lang === 'pt' ? 'Meu PC' : 'My PC'
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: new RegExp(name) }))
  await screen.findByRole('heading', { level: 1, name: name })
  return { store, api }
}

/** Demo API in which `usage` sends progress halfway (like the thread before it crashes) and returns `end`. */
function failingUsage(end: () => Promise<UsageByDays | null>) {
  const demo = createDemoApi()
  const listeners: ((p: Progress) => void)[] = []
  const api = {
    ...demo,
    on: (ev, fn) => {
      if (ev === 'progress') listeners.push(fn as (p: Progress) => void)
      return demo.on(ev, fn)
    },
    usage: async () => {
      listeners.forEach((f) => f({ kind: 'usage', done: 1, total: 5 }))
      return end()
    },
  } as SaApi
  return { api, notify: (p: Progress) => listeners.forEach((f) => f(p)) }
}

async function openUsage(api: SaApi) {
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), usage: null, lang: 'pt' })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  return store
}

afterEach(() => cleanup())

describe('My PC', () => {
  test('a detection that failed shows the reason', async () => {
    await openMyPc({ hw: async () => ERROR }, ERROR)
    expect(await screen.findByText('Não deu para ler a placa de vídeo: o PowerShell não respondeu')).toBeTruthy()
  })

  test('"Detectar de novo" that fails shows the reason and the read from before, without staying on "Detectando"', async () => {
    const { store } = await openMyPc({
      hw: async () => {
        throw new AgentError('no-agent')
      },
    })
    const before = store.get().hw
    fireEvent.click(screen.getByRole('button', { name: 'Detectar de novo' }))
    expect(await screen.findByText('A detecção não respondeu: o agente não respondeu. Os dados abaixo são da última leitura que deu certo.')).toBeTruthy()
    expect(screen.queryByText('Detectando o seu computador')).toBeNull()
    expect(store.get().hw?.pc).toEqual(before?.pc)
  })

  test('a call that fails shows the reason in the window language, never the client code or the agent code', async () => {
    const failures: [AgentError, string][] = [
      [new AgentError('no-agent'), 'the agent did not answer'],
      [new AgentError('no-session'), 'open the window from the Specialist Agent shortcut'],
      [new AgentError('error', 'internal'), 'the agent hit an error'],
      [new AgentError('error'), 'the agent hit an error'],
    ]
    for (const [error, text] of failures) {
      await openMyPc(
        {
          hw: async () => {
            throw error
          },
        },
        null,
        'en',
      )
      expect(await screen.findByText(`Detection did not answer: ${text}.`)).toBeTruthy()
      cleanup()
    }
  })

  test('with no read at all and the thread down: the reason in place of "Detectando"', async () => {
    await openMyPc({ hw: async () => ({ pc: null, prereqs: {}, freeDisk: null, error: { code: 1 } }) }, null)
    expect(await screen.findByText('A detecção não respondeu: a thread terminou sem resposta (código 1).')).toBeTruthy()
    expect(screen.queryByText('Detectando o seu computador')).toBeNull()
  })

  test('the thread down and the agent without a result show in the window language', async () => {
    await openMyPc({ hw: async () => ({ pc: null, prereqs: {}, freeDisk: null, error: { code: 1 } }) }, null, 'en')
    expect(await screen.findByText('Detection did not answer: the thread ended without an answer (code 1).')).toBeTruthy()
    cleanup()
    await openMyPc({ hw: async () => null }, null, 'en')
    expect(await screen.findByText('Detection did not answer: the agent did not send the result.')).toBeTruthy()
  })

  test('without a PC read, the reported GPU does not show as "informado por você"', async () => {
    const noPc: Hardware = { pc: null, prereqs: {}, freeDisk: null, error: { code: 1 } }
    await openMyPc({ hw: async () => noPc }, noPc, 'pt', { reportedGpu: { gpu: 'nvidia', vram: 12 } })
    expect(await screen.findByText('Não identificada')).toBeTruthy()
    expect(screen.queryByText('informado por você')).toBeNull()
  })

  test('Usage: the thread that dies after sending progress does not lock the button on "Lendo"', async () => {
    const { api } = failingUsage(async () => null)
    await openUsage(api)
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /^Uso/ }))
    expect(await screen.findByText('Não deu para ler o histórico do Claude Code')).toBeTruthy()
    const button = await screen.findByRole('button', { name: 'Ler de novo' })
    expect((button as HTMLButtonElement).disabled).toBe(false)
  })

  test('Usage: the startup read that dies with the window open replaces "lendo" with the error and frees the button', async () => {
    const { api, notify } = failingUsage(() => new Promise(() => undefined))
    await openUsage(api)
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /^Uso/ }))
    await screen.findByText('Lendo 1 de 5')
    notify({ kind: 'usage', done: 0, total: 0, error: true })
    expect(await screen.findByText('Não deu para ler o histórico do Claude Code')).toBeTruthy()
    expect(((await screen.findByRole('button', { name: 'Ler de novo' })) as HTMLButtonElement).disabled).toBe(false)
  })

  test('Usage without an answer from the agent leaves "lendo" and shows the error', async () => {
    const api = { ...createDemoApi(), usage: async () => null } as SaApi
    const boot = await api.boot()
    render(
      <AppProvider store={createStore({ ...initialState(boot), usage: null, lang: 'pt' })} api={api}>
        <App />
      </AppProvider>,
    )
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /^Uso/ }))
    expect(await screen.findByText('Não deu para ler o histórico do Claude Code')).toBeTruthy()
    expect(screen.queryByText('Lendo o histórico do Claude Code')).toBeNull()
  })

  test('Usage: "Ler de novo" that fails frees the button and keeps the data', async () => {
    const demo = createDemoApi()
    const api = { ...demo, usage: async () => Promise.reject(new Error('caiu')) } as SaApi
    const boot = await demo.boot()
    const store = createStore({ ...initialState(boot), lang: 'pt' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /^Uso/ }))
    const before = store.get().usage
    fireEvent.click(await screen.findByRole('button', { name: 'Ler de novo' }))
    await waitFor(() => expect(store.get().progress.usage).toBeNull())
    expect(screen.getByRole('button', { name: 'Ler de novo' })).toBeTruthy()
    expect(store.get().usage).toBe(before)
  })

  test('approximate memory asks to check', async () => {
    const approx: Hardware = { pc: { os: 'win', brand: 'amd', vram: 4, ram: 32, name: 'AMD Radeon', source: 'Windows', approx: true, note: 'O Windows só informa até 4 GB.' }, prereqs: {}, freeDisk: 50 }
    await openMyPc({}, approx)
    expect(screen.getByText('Confira a placa e a memória dela. Se estiverem erradas, corrija abaixo.')).toBeTruthy()
    expect(screen.getByText('valor aproximado')).toBeTruthy()
  })

  test('fixing the GPU memory: saves it in the settings, the screen shows the reported value and it can go back to the detected one', async () => {
    const { store } = await openMyPc()
    const detected = store.get().hw?.pc?.vram
    fireEvent.change(screen.getByLabelText('Memória da placa em GB'), { target: { value: '16' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await screen.findByText('informado por você')
    expect(store.get().settings.reportedGpu).toEqual({ vram: 16 })
    expect(store.get().hw?.pc?.vram).toBe(16)
    fireEvent.click(screen.getByRole('button', { name: 'Usar a detectada' }))
    await waitFor(() => expect(screen.queryByText('informado por você')).toBeNull())
    expect(store.get().settings.reportedGpu).toBeNull()
    expect(store.get().hw?.pc?.vram).toBe(detected)
  })
})
