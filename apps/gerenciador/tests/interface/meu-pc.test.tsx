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
