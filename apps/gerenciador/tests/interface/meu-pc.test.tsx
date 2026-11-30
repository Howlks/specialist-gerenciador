/** @vitest-environment jsdom */
// Meu PC na janela: o motivo quando a detecção falha.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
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
})
