/** @vitest-environment jsdom */
// Window events (SSE): if the browser gives up on the connection (401), the window checks the session: if it is still valid, it reopens;
// if it is no longer valid (secret code changed with the window open), it reloads to show "Entre pelo atalho" (#130).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ESPERA_RECONEXAO, EVENTO_CONEXAO, criarApiHttp } from '../../src/interface/src/api/http'

class FonteFalsa {
  static todas: FonteFalsa[] = []
  readyState = 0
  ouvintes = new Map<string, ((e: unknown) => void)[]>()
  url: string
  constructor(url: string) {
    this.url = url
    FonteFalsa.todas.push(this)
  }
  addEventListener(nome: string, fn: (e: unknown) => void) {
    this.ouvintes.set(nome, [...(this.ouvintes.get(nome) || []), fn])
  }
  close() {
    this.readyState = 2
  }
  emitir(nome: string, dados?: unknown) {
    this.ouvintes.get(nome)?.forEach((fn) => fn(dados))
  }
}

describe('eventos da janela', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FonteFalsa.todas = []
    vi.stubGlobal('EventSource', FonteFalsa)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  test('o navegador desistiu e a sessão ainda vale: avisa a queda e reabre; quando o "pronto" chega, recarrega', async () => {
    const recarregar = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload: recarregar })
    const sessao = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', sessao)
    const quedas: boolean[] = []
    window.addEventListener(EVENTO_CONEXAO, (e) => quedas.push((e as CustomEvent<boolean>).detail))
    criarApiHttp('').on('job', () => undefined)
    expect(FonteFalsa.todas).toHaveLength(1)

    FonteFalsa.todas[0]!.readyState = 2
    FonteFalsa.todas[0]!.emitir('error')
    expect(quedas).toEqual([true])

    await vi.advanceTimersByTimeAsync(ESPERA_RECONEXAO)
    expect(sessao).toHaveBeenCalledWith('/api/sessao', expect.anything())
    expect(FonteFalsa.todas).toHaveLength(2)
    expect(recarregar).not.toHaveBeenCalled()

    // The agent is back: "pronto" arrives and the window reloads.
    FonteFalsa.todas[1]!.emitir('pronto')
    expect(recarregar).toHaveBeenCalledTimes(1)
  })

  test('a sessão não vale mais (401): recarrega, para a janela mostrar "Entre pelo atalho", e não fica reabrindo', async () => {
    const recarregar = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload: recarregar })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })))
    criarApiHttp('').on('job', () => undefined)
    FonteFalsa.todas[0]!.readyState = 2
    FonteFalsa.todas[0]!.emitir('error')
    await vi.advanceTimersByTimeAsync(ESPERA_RECONEXAO)
    expect(recarregar).toHaveBeenCalledTimes(1)
    expect(FonteFalsa.todas).toHaveLength(1)
  })

  test('o agente não responde: segue tentando, sem recarregar', async () => {
    const recarregar = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload: recarregar })
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('falhou'))))
    criarApiHttp('').on('job', () => undefined)
    FonteFalsa.todas[0]!.readyState = 2
    FonteFalsa.todas[0]!.emitir('error')
    await vi.advanceTimersByTimeAsync(ESPERA_RECONEXAO)
    expect(FonteFalsa.todas).toHaveLength(2)
    expect(recarregar).not.toHaveBeenCalled()
  })

  test('queda comum (o navegador reconecta sozinho, CONNECTING): não abre outra conexão', async () => {
    criarApiHttp('').on('job', () => undefined)
    FonteFalsa.todas[0]!.readyState = 0
    FonteFalsa.todas[0]!.emitir('error')
    await vi.advanceTimersByTimeAsync(ESPERA_RECONEXAO * 3)
    expect(FonteFalsa.todas).toHaveLength(1)
  })
})
