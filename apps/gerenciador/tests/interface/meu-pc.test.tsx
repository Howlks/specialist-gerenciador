/** @vitest-environment jsdom */
// Meu PC na janela: o motivo quando a detecção falha.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Hardware } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

const ERRO: Hardware = { pc: { os: 'win', brand: '', vram: null, ram: null, name: '', source: 'erro', note: 'o PowerShell não respondeu' }, prereqs: {}, discoLivre: null }

/** Abre o Meu PC com a API de demonstração, trocando as chamadas de `over` e o dado do PC que veio no boot. */
async function abrirMeuPc(over: Partial<SaApi> = {}, hw?: Hardware | null) {
  const api = { ...createDemoApi(), ...over } as SaApi
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang: 'pt', ...(hw !== undefined ? { hw } : {}) })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Meu PC/ }))
  await screen.findByRole('heading', { level: 1, name: 'Meu PC' })
  return { store, api }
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
        throw new Error('agente fora do ar')
      },
    })
    const antes = store.get().hw
    fireEvent.click(screen.getByRole('button', { name: 'Detectar de novo' }))
    expect(await screen.findByText('A detecção não respondeu: agente fora do ar. Os dados abaixo são da última leitura que deu certo.')).toBeTruthy()
    expect(screen.queryByText('Detectando o seu computador')).toBeNull()
    expect(store.get().hw?.pc).toEqual(antes?.pc)
  })

  test('sem leitura nenhuma e a thread caída: o motivo no lugar do "Detectando"', async () => {
    await abrirMeuPc({ hw: async () => ({ pc: null, prereqs: {}, discoLivre: null, erro: 'a thread terminou sem resposta (código 1)' }) }, null)
    expect(await screen.findByText('A detecção não respondeu: a thread terminou sem resposta (código 1).')).toBeTruthy()
    expect(screen.queryByText('Detectando o seu computador')).toBeNull()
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
