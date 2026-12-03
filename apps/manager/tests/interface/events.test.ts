/** @vitest-environment jsdom */
// Window events (SSE): if the browser gives up on the connection (401), the window checks the session: if it is still valid, it reopens;
// if it is no longer valid (secret code changed with the window open), it reloads to show "Entre pelo atalho" (#130).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { RECONNECT_DELAY, CONNECTION_EVENT, createHttpApi } from '../../src/interface/src/api/http'

class FakeSource {
  static todas: FakeSource[] = []
  readyState = 0
  ouvintes = new Map<string, ((e: unknown) => void)[]>()
  url: string
  constructor(url: string) {
    this.url = url
    FakeSource.todas.push(this)
  }
  addEventListener(name: string, fn: (e: unknown) => void) {
    this.ouvintes.set(name, [...(this.ouvintes.get(name) || []), fn])
  }
  close() {
    this.readyState = 2
  }
  emitir(name: string, data?: unknown) {
    this.ouvintes.get(name)?.forEach((fn) => fn(data))
  }
}

describe('window events', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeSource.todas = []
    vi.stubGlobal('EventSource', FakeSource)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  test('the browser gave up and the session is still valid: notifies the drop and reopens; when "pronto" arrives, reloads', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload: reload })
    const session = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', session)
    const drops: boolean[] = []
    window.addEventListener(CONNECTION_EVENT, (e) => drops.push((e as CustomEvent<boolean>).detail))
    createHttpApi('').on('job', () => undefined)
    expect(FakeSource.todas).toHaveLength(1)

    FakeSource.todas[0]!.readyState = 2
    FakeSource.todas[0]!.emitir('error')
    expect(drops).toEqual([true])

    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY)
    expect(session).toHaveBeenCalledWith('/api/sessao', expect.anything())
    expect(FakeSource.todas).toHaveLength(2)
    expect(reload).not.toHaveBeenCalled()

    // The agent is back: "pronto" arrives and the window reloads.
    FakeSource.todas[1]!.emitir('pronto')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  test('the session is no longer valid (401): reloads, so the window shows "Entre pelo atalho", and does not keep reopening', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload: reload })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })))
    createHttpApi('').on('job', () => undefined)
    FakeSource.todas[0]!.readyState = 2
    FakeSource.todas[0]!.emitir('error')
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(FakeSource.todas).toHaveLength(1)
  })

  test('the agent does not answer: keeps trying, without reloading', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload: reload })
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('falhou'))))
    createHttpApi('').on('job', () => undefined)
    FakeSource.todas[0]!.readyState = 2
    FakeSource.todas[0]!.emitir('error')
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY)
    expect(FakeSource.todas).toHaveLength(2)
    expect(reload).not.toHaveBeenCalled()
  })

  test('a common drop (the browser reconnects on its own, CONNECTING): does not open another connection', async () => {
    createHttpApi('').on('job', () => undefined)
    FakeSource.todas[0]!.readyState = 0
    FakeSource.todas[0]!.emitir('error')
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY * 3)
    expect(FakeSource.todas).toHaveLength(1)
  })
})
