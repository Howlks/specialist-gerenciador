/** @vitest-environment jsdom */
// Window events (SSE): if the browser gives up on the connection (401), the window checks the session: if it is still valid, it reopens;
// if it is no longer valid (secret code changed with the window open), it reloads to show "Entre pelo atalho" (#130).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { RECONNECT_DELAY, CONNECTION_EVENT, createHttpApi } from '../../src/interface/src/api/http'

class FakeSource {
  static all: FakeSource[] = []
  readyState = 0
  listeners = new Map<string, ((e: unknown) => void)[]>()
  url: string
  constructor(url: string) {
    this.url = url
    FakeSource.all.push(this)
  }
  addEventListener(name: string, fn: (e: unknown) => void) {
    this.listeners.set(name, [...(this.listeners.get(name) || []), fn])
  }
  close() {
    this.readyState = 2
  }
  emit(name: string, data?: unknown) {
    this.listeners.get(name)?.forEach((fn) => fn(data))
  }
}

describe('window events', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeSource.all = []
    vi.stubGlobal('EventSource', FakeSource)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  test('only a window that can confirm says it shows profile requests (core/profile-requests.md R2)', async () => {
    createHttpApi('').on('job', () => undefined)
    expect(FakeSource.all[0]!.url).toBe('/api/events')
    vi.resetModules()
    const { createHttpApi: withKey } = await import('../../src/interface/src/api/http')
    localStorage.setItem((await import('@specialist-agent/core/storage-keys')).STORAGE_KEYS.windowKey, 'k'.repeat(20))
    const got: unknown[] = []
    withKey('').on('profileRequest', (r) => got.push(r))
    expect(FakeSource.all[1]!.url).toBe('/api/events?profile-requests=1')
    FakeSource.all[1]!.emit('profileRequest', { data: '{"restore":{"ai":"claude"}}' })
    expect(got).toEqual([{ restore: { ai: 'claude' } }])
    localStorage.clear()
  })

  test('the browser gave up and the session is still valid: notifies the drop and reopens; when "ready" arrives, reloads', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload: reload })
    const session = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', session)
    const drops: boolean[] = []
    window.addEventListener(CONNECTION_EVENT, (e) => drops.push((e as CustomEvent<boolean>).detail))
    createHttpApi('').on('job', () => undefined)
    expect(FakeSource.all).toHaveLength(1)

    FakeSource.all[0]!.readyState = 2
    FakeSource.all[0]!.emit('error')
    expect(drops).toEqual([true])

    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY)
    expect(session).toHaveBeenCalledWith('/api/session', expect.anything())
    expect(FakeSource.all).toHaveLength(2)
    expect(reload).not.toHaveBeenCalled()

    // The agent is back: "ready" arrives and the window reloads.
    FakeSource.all[1]!.emit('ready')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  test('the session is no longer valid (401): reloads, so the window shows "Entre pelo atalho", and does not keep reopening', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload: reload })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 401 })))
    createHttpApi('').on('job', () => undefined)
    FakeSource.all[0]!.readyState = 2
    FakeSource.all[0]!.emit('error')
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(FakeSource.all).toHaveLength(1)
  })

  test('the agent does not answer: keeps trying, without reloading', async () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload: reload })
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('falhou'))))
    createHttpApi('').on('job', () => undefined)
    FakeSource.all[0]!.readyState = 2
    FakeSource.all[0]!.emit('error')
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY)
    expect(FakeSource.all).toHaveLength(2)
    expect(reload).not.toHaveBeenCalled()
  })

  test('a common drop (the browser reconnects on its own, CONNECTING): does not open another connection', async () => {
    createHttpApi('').on('job', () => undefined)
    FakeSource.all[0]!.readyState = 0
    FakeSource.all[0]!.emit('error')
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY * 3)
    expect(FakeSource.all).toHaveLength(1)
  })
})
