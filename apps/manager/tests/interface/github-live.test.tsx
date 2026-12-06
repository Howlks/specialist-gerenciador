/** @vitest-environment jsdom */
// The live GitHub counts in the window (docs/specs/manager/community.md R14): the window asks the agent when it opens,
// gets the focus or becomes visible, and every 5 minutes while visible; never while hidden; a failure changes no number;
// and no request leaves the window itself.
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { createHttpApi } from '../../src/interface/src/api/http'
import { SideFoot } from '../../src/interface/src/features/shell/SideFoot'
import githubLiveSource from '../../src/interface/src/features/shell/github-live.ts?raw'
import { watchGitHubCounts } from '../../src/interface/src/features/shell/github-live'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import type { GitHubCounts } from '@specialist-agent/core/github-counts'

let visibility: DocumentVisibilityState = 'visible'
const setVisibility = (v: DocumentVisibilityState) => {
  visibility = v
  document.dispatchEvent(new Event('visibilitychange'))
}
const FIVE_MIN = 5 * 60_000

beforeEach(() => {
  visibility = 'visible'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const flush = () => act(async () => undefined)

describe('watchGitHubCounts (R14)', () => {
  test('asks when it starts visible, on focus, when it becomes visible and every 5 minutes; never while hidden', async () => {
    vi.useFakeTimers()
    const ask = vi.fn(async (): Promise<GitHubCounts | null> => ({ stars: 1, forks: 0 }))
    const stop = watchGitHubCounts(ask, () => undefined)
    await flush()
    expect(ask).toHaveBeenCalledTimes(1)

    await vi.advanceTimersByTimeAsync(FIVE_MIN)
    expect(ask).toHaveBeenCalledTimes(2)

    window.dispatchEvent(new Event('focus'))
    await flush()
    expect(ask).toHaveBeenCalledTimes(3)

    // Hidden or minimized: the timer stops, nothing is asked, not even on a focus event.
    setVisibility('hidden')
    await vi.advanceTimersByTimeAsync(4 * FIVE_MIN)
    window.dispatchEvent(new Event('focus'))
    await flush()
    expect(ask).toHaveBeenCalledTimes(3)

    // Visible again: asks at once and the 5-minute rhythm comes back.
    setVisibility('visible')
    await flush()
    expect(ask).toHaveBeenCalledTimes(4)
    await vi.advanceTimersByTimeAsync(FIVE_MIN)
    expect(ask).toHaveBeenCalledTimes(5)

    stop()
    await vi.advanceTimersByTimeAsync(3 * FIVE_MIN)
    window.dispatchEvent(new Event('focus'))
    setVisibility('visible')
    expect(ask).toHaveBeenCalledTimes(5)
  })

  test('opened hidden, it asks nothing until it becomes visible', async () => {
    vi.useFakeTimers()
    visibility = 'hidden'
    const ask = vi.fn(async () => null)
    const stop = watchGitHubCounts(ask, () => undefined)
    await vi.advanceTimersByTimeAsync(2 * FIVE_MIN)
    expect(ask).not.toHaveBeenCalled()
    setVisibility('visible')
    await flush()
    expect(ask).toHaveBeenCalledTimes(1)
    stop()
  })

  test('one call at a time: a focus while the call is pending asks nothing more', async () => {
    let answer: (c: GitHubCounts | null) => void = () => undefined
    const ask = vi.fn(() => new Promise<GitHubCounts | null>((r) => (answer = r)))
    const stop = watchGitHubCounts(ask, () => undefined)
    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(new Event('focus'))
    expect(ask).toHaveBeenCalledTimes(1)
    answer(null)
    await flush()
    window.dispatchEvent(new Event('focus'))
    expect(ask).toHaveBeenCalledTimes(2)
    stop()
  })

  test('0 is shown; a failure, a refused call or null changes no number; a count missing in an answer keeps the last one', async () => {
    const answers: (() => Promise<GitHubCounts | null>)[] = [
      async () => ({ stars: 0, forks: 2 }),
      async () => Promise.reject(new Error('403')),
      async () => null,
      async () => ({ stars: 1, forks: null }),
    ]
    const ask = vi.fn(() => answers.shift()!())
    const shown: GitHubCounts[] = []
    const stop = watchGitHubCounts(ask, (c) => shown.push(c))
    await flush()
    for (let i = 0; i < 3; i++) {
      window.dispatchEvent(new Event('focus'))
      await flush()
    }
    expect(ask).toHaveBeenCalledTimes(4)
    expect(shown).toEqual([
      { stars: 0, forks: 2 },
      { stars: 1, forks: 2 },
    ])
    stop()
  })
})

describe('the sidebar GitHub link with live counts (R11, R12, R14)', () => {
  async function mount(githubCounts: () => Promise<GitHubCounts | null>) {
    const api = createDemoApi()
    const spy = vi.spyOn(api, 'githubCounts').mockImplementation(githubCounts)
    const boot = await api.boot()
    render(
      <AppProvider store={createStore({ ...initialState(boot), lang: 'pt' })} api={api}>
        <App />
      </AppProvider>,
    )
    await flush()
    return spy
  }
  const foot = () => screen.getAllByRole('link', { name: /^GitHub/ }).find((a) => /navegador|browser/.test(a.textContent || ''))!

  test('the live counts replace the feed ones, a real 0 included, and the window itself makes no request', async () => {
    const fetchSpy = vi.fn(async () => new Response('{}'))
    vi.stubGlobal('fetch', fetchSpy)
    const spy = await mount(async () => ({ stars: 0, forks: 3 }))
    expect(spy).toHaveBeenCalled()
    expect(foot().textContent).toContain('0 estrelas, 3 forks. Abre no navegador.')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test('a failed call keeps the feed counts', async () => {
    const spy = await mount(async () => Promise.reject(new Error('agent down')))
    expect(spy).toHaveBeenCalled()
    expect(foot().textContent).toContain('1.234 estrelas, 56 forks. Abre no navegador.')
  })

  test("with the real HTTP API, the sidebar asks only the agent's githubCounts address", async () => {
    const fetchSpy = vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify({ ok: true, value: { stars: 0, forks: 3 } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)
    const boot = await createDemoApi().boot()
    render(
      <AppProvider store={createStore({ ...initialState(boot), lang: 'pt' })} api={createHttpApi()}>
        <SideFoot />
      </AppProvider>,
    )
    await flush()
    expect(fetchSpy).toHaveBeenCalled()
    const urls = fetchSpy.mock.calls.map(([url]) => String(url))
    expect(new Set(urls)).toEqual(new Set(['/api/call/githubCounts']))
    const init = fetchSpy.mock.calls[0]![1] as RequestInit
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin', body: '[]' })
    expect(foot().textContent).toContain('0 estrelas, 3 forks. Abre no navegador.')
  })

  test('the window code names no outside address and calls no fetch', () => {
    expect(githubLiveSource).not.toMatch(/api\.github\.com|fetch\(/)
  })
})
