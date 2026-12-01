/** @vitest-environment jsdom */
// Meu PC na janela: o motivo quando a detecção falha.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Hardware, Progress, Settings, UsageByDays } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { ErroAgente } from '../../src/interface/src/api/http'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

const ERRO: Hardware = { pc: { os: 'win', brand: '', vram: null, ram: null, name: '', source: 'erro', note: 'o PowerShell não respondeu' }, prereqs: {}, discoLivre: null }

/** Abre o Meu PC com a API de demonstração, trocando as chamadas de `over` e o dado do PC que veio no boot. */
async function abrirMeuPc(over: Partial<SaApi> = {}, hw?: Hardware | null, lang: 'pt' | 'en' = 'pt', settings: Partial<Settings> = {}) {
  const api = { ...createDemoApi(), ...over } as SaApi
  const boot = await api.boot()
  const inicial = initialState(boot)
  const store = createStore({ ...inicial, settings: { ...inicial.settings, ...settings }, lang, ...(hw !== undefined ? { hw } : {}) })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  const nome = lang === 'pt' ? 'Meu PC' : 'My PC'
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: new RegExp(nome) }))
  await screen.findByRole('heading', { level: 1, name: nome })
  return { store, api }
}

/** API de demonstração em que `usage` manda progresso pela metade (como a thread antes de cair) e devolve `fim`. */
function usoQueCai(fim: () => Promise<UsageByDays | null>) {
  const demo = createDemoApi()
  const ouvintes: ((p: Progress) => void)[] = []
  const api = {
    ...demo,
    on: (ev, fn) => {
      if (ev === 'progress') ouvintes.push(fn as (p: Progress) => void)
      return demo.on(ev, fn)
    },
    usage: async () => {
      ouvintes.forEach((f) => f({ kind: 'usage', done: 1, total: 5 }))
      return fim()
    },
  } as SaApi
  return { api, avisar: (p: Progress) => ouvintes.forEach((f) => f(p)) }
}

async function abrirUso(api: SaApi) {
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

describe('Meu PC', () => {
  test('a detecção que falhou mostra o motivo', async () => {
    await abrirMeuPc({ hw: async () => ERRO }, ERRO)
    expect(await screen.findByText('Não deu para ler a placa de vídeo: o PowerShell não respondeu')).toBeTruthy()
  })

  test('"Detectar de novo" que falha mostra o motivo e a leitura de antes, sem ficar em "Detectando"', async () => {
    const { store } = await abrirMeuPc({
      hw: async () => {
        throw new ErroAgente('sem-agente')
      },
    })
    const antes = store.get().hw
    fireEvent.click(screen.getByRole('button', { name: 'Detectar de novo' }))
    expect(await screen.findByText('A detecção não respondeu: o agente não respondeu. Os dados abaixo são da última leitura que deu certo.')).toBeTruthy()
    expect(screen.queryByText('Detectando o seu computador')).toBeNull()
    expect(store.get().hw?.pc).toEqual(antes?.pc)
  })

  test('a chamada que falha mostra o motivo no idioma da janela, nunca o código do cliente nem o do agente', async () => {
    const falhas: [ErroAgente, string][] = [
      [new ErroAgente('sem-agente'), 'the agent did not answer'],
      [new ErroAgente('sem-sessao'), 'open the window from the Specialist Agent shortcut'],
      [new ErroAgente('erro', 'interno'), 'the agent hit an error'],
      [new ErroAgente('erro'), 'the agent hit an error'],
    ]
    for (const [erro, texto] of falhas) {
      await abrirMeuPc(
        {
          hw: async () => {
            throw erro
          },
        },
        null,
        'en',
      )
      expect(await screen.findByText(`Detection did not answer: ${texto}.`)).toBeTruthy()
      cleanup()
    }
  })

  test('sem leitura nenhuma e a thread caída: o motivo no lugar do "Detectando"', async () => {
    await abrirMeuPc({ hw: async () => ({ pc: null, prereqs: {}, discoLivre: null, erro: { codigo: 1 } }) }, null)
    expect(await screen.findByText('A detecção não respondeu: a thread terminou sem resposta (código 1).')).toBeTruthy()
    expect(screen.queryByText('Detectando o seu computador')).toBeNull()
  })

  test('a thread caída e o agente sem resultado aparecem no idioma da janela', async () => {
    await abrirMeuPc({ hw: async () => ({ pc: null, prereqs: {}, discoLivre: null, erro: { codigo: 1 } }) }, null, 'en')
    expect(await screen.findByText('Detection did not answer: the thread ended without an answer (code 1).')).toBeTruthy()
    cleanup()
    await abrirMeuPc({ hw: async () => null }, null, 'en')
    expect(await screen.findByText('Detection did not answer: the agent did not send the result.')).toBeTruthy()
  })

  test('sem PC lido, a placa informada não aparece como "informado por você"', async () => {
    const semPc: Hardware = { pc: null, prereqs: {}, discoLivre: null, erro: { codigo: 1 } }
    await abrirMeuPc({ hw: async () => semPc }, semPc, 'pt', { placa: { gpu: 'nvidia', vram: 12 } })
    expect(await screen.findByText('Não identificada')).toBeTruthy()
    expect(screen.queryByText('informado por você')).toBeNull()
  })

  test('Uso: a thread que cai depois de mandar progresso não prende o botão em "Lendo"', async () => {
    const { api } = usoQueCai(async () => null)
    await abrirUso(api)
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /^Uso/ }))
    expect(await screen.findByText('Não deu para ler o histórico do Claude Code')).toBeTruthy()
    const botao = await screen.findByRole('button', { name: 'Ler de novo' })
    expect((botao as HTMLButtonElement).disabled).toBe(false)
  })

  test('Uso: a leitura do início que cai com a janela aberta troca o "lendo" pelo erro e solta o botão', async () => {
    const { api, avisar } = usoQueCai(() => new Promise(() => undefined))
    await abrirUso(api)
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /^Uso/ }))
    await screen.findByText('Lendo 1 de 5')
    avisar({ kind: 'usage', done: 0, total: 0, erro: true })
    expect(await screen.findByText('Não deu para ler o histórico do Claude Code')).toBeTruthy()
    expect(((await screen.findByRole('button', { name: 'Ler de novo' })) as HTMLButtonElement).disabled).toBe(false)
  })

  test('Uso sem resposta do agente sai do "lendo" e mostra o erro', async () => {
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

  test('Uso: "Ler de novo" que falha solta o botão e mantém os dados', async () => {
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
    const antes = store.get().usage
    fireEvent.click(await screen.findByRole('button', { name: 'Ler de novo' }))
    await waitFor(() => expect(store.get().progress.usage).toBeNull())
    expect(screen.getByRole('button', { name: 'Ler de novo' })).toBeTruthy()
    expect(store.get().usage).toBe(antes)
  })

  test('memória aproximada pede para conferir', async () => {
    const aprox: Hardware = { pc: { os: 'win', brand: 'amd', vram: 4, ram: 32, name: 'AMD Radeon', source: 'Windows', approx: true, note: 'O Windows só informa até 4 GB.' }, prereqs: {}, discoLivre: 50 }
    await abrirMeuPc({}, aprox)
    expect(screen.getByText('Confira a placa e a memória dela. Se estiverem erradas, corrija abaixo.')).toBeTruthy()
    expect(screen.getByText('valor aproximado')).toBeTruthy()
  })

  test('corrigir a memória da placa: salva nos ajustes, a tela mostra o valor informado e dá para voltar ao detectado', async () => {
    const { store } = await abrirMeuPc()
    const detectada = store.get().hw?.pc?.vram
    fireEvent.change(screen.getByLabelText('Memória da placa em GB'), { target: { value: '16' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await screen.findByText('informado por você')
    expect(store.get().settings.placa).toEqual({ vram: 16 })
    expect(store.get().hw?.pc?.vram).toBe(16)
    fireEvent.click(screen.getByRole('button', { name: 'Usar a detectada' }))
    await waitFor(() => expect(screen.queryByText('informado por você')).toBeNull())
    expect(store.get().settings.placa).toBeNull()
    expect(store.get().hw?.pc?.vram).toBe(detectada)
  })
})
