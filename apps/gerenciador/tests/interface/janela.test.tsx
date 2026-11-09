/** @vitest-environment jsdom */
// A janela troca o código do # pela chave dela, manda a chave em cada chamada e, sem chave, avisa e oferece abrir
// uma janela que pode confirmar. Rede falsa: nada sai do teste.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { EVENTO_SEM_CHAVE, criarApiHttp, reivindicarJanela } from '../../src/interface/src/api/http'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('chave da janela', () => {
  test('troca o código do # pela chave, limpa a URL e manda a chave em cada chamada', async () => {
    history.replaceState(null, '', '/?instalar=ollama#sa-janela=' + 'c'.repeat(32))
    const pedidos: { url: string; init: RequestInit }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      pedidos.push({ url, init })
      if (url === '/api/janela') return Response.json({ janela: 'k'.repeat(43) })
      return Response.json({ ok: true, valor: { id: '1' } })
    })
    expect(await reivindicarJanela()).toBe(true)
    expect(location.hash).toBe('')
    expect(location.search).toBe('?instalar=ollama')
    expect(JSON.parse(String(pedidos[0]!.init.body))).toEqual({ codigo: 'c'.repeat(32) })
    await criarApiHttp().install(['ollama'])
    expect((pedidos[1]!.init.headers as Record<string, string>)['x-sa-janela']).toBe('k'.repeat(43))
  })

  test('sem a chave, a mudança não roda: a chamada volta vazia e a janela avisa', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ ok: false, erro: 'confirmar' }, { status: 403 }))
    let avisou = false
    window.addEventListener(EVENTO_SEM_CHAVE, () => (avisou = true), { once: true })
    expect(await criarApiHttp().remove('plugin:x')).toBeNull()
    expect(avisou).toBe(true)
  })

  test('o aviso aparece e o botão pede ao agente uma janela que pode confirmar', async () => {
    const api = createDemoApi()
    let pediu = 0
    api.pedirJanela = async () => void pediu++
    const store = createStore({ ...initialState(await api.boot()), lang: 'pt' })
    render(
      <AppProvider store={store} api={api}>
        <App />
      </AppProvider>,
    )
    window.dispatchEvent(new CustomEvent(EVENTO_SEM_CHAVE))
    expect(await screen.findByText(/não pode confirmar mudanças/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Abrir o gerenciador' }))
    await waitFor(() => expect(pediu).toBe(1))
  })
})
