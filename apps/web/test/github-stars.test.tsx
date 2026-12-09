// The GitHub counter (docs/specs/site/github-stars.md): the counts of the build first, then the live ones from the
// public API when the page opens, when the tab comes back into view and every 5 minutes while it is visible; a failure
// never changes a number; the link opens the repository in a new tab, and without counts only the link shows.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildPublicConfig } from '@/lib/config'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { GITHUB_SESSION_KEY, GitHubStars, _resetGitHubAsk, countLabel, refreshCounts } from '@/features/layout/GitHubStars'
import { Providers } from './support'

const REPO = 'Howlks/specialist-gerenciador'
const MINUTE = 60_000
const built = buildPublicConfig({}, {}, { repo: REPO, stars: 1234, forks: 56 })
const headers = (o: Record<string, string> = {}) => ({ get: (n: string) => o[n.toLowerCase()] ?? null })
const answer = (body: unknown, status = 200, h: Record<string, string> = {}) =>
  vi.fn(async (..._args: unknown[]) => ({ ok: status >= 200 && status < 300, status, headers: headers(h), json: async () => body }) as unknown as Response)
const stored = () => JSON.parse(sessionStorage.getItem(GITHUB_SESSION_KEY) ?? 'null') as unknown
const keep = (entry: unknown) => sessionStorage.setItem(GITHUB_SESSION_KEY, JSON.stringify(entry))
const nameWith = (counts: string) => `GitHub: Specialist Agent, ${counts}. Abre numa nova aba.`

/** Lets the request and its answer settle, and the screen update. */
const settle = () => act(async () => new Promise((r) => setTimeout(r, 0)))

/** Moves the faked clock and the 5-minute timer. */
function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

let visibility: DocumentVisibilityState = 'visible'
function setVisibility(v: DocumentVisibilityState) {
  visibility = v
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

beforeEach(() => {
  sessionStorage.clear()
  _resetGitHubAsk()
  visibility = 'visible'
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  delete (document as unknown as { visibilityState?: unknown }).visibilityState
})

describe('GitHub counter', () => {
  it('short counts in each language', () => {
    expect(countLabel(0, 'pt')).toBe('0')
    expect(countLabel(842, 'pt')).toBe('842')
    expect(countLabel(842, 'en')).toBe('842')
    expect(countLabel(1234, 'pt')).toMatch(/^1,2\smil$/)
    expect(countLabel(1234, 'en')).toBe('1.2k')
  })

  it('the build counts: a link to the repository in a new tab, named from the words on it, with the whole numbers read out', () => {
    keep({ stars: null, forks: null, at: Date.now() })
    render(<Providers config={built}><GitHubStars /></Providers>)
    const link = screen.getByRole('link', { name: nameWith('1.234 estrelas e 56 forks') })
    expect(link.hasAttribute('aria-label')).toBe(false)
    expect(link.getAttribute('href')).toBe(`https://github.com/${REPO}`)
    expect(link.getAttribute('target')).toBe('_blank')
    // noopener without noreferrer: GitHub gets the site's address, so the repository's Traffic lists the site (R1)
    expect(link.getAttribute('rel')).toBe('noopener')
    expect(link.hasAttribute('referrerpolicy')).toBe(false)
    expect(seen(link)).toMatch(/^GitHub1,2\smil56$/)
  })

  it('without counts (none at build time and none live): only the link, never a 0', async () => {
    const f = answer({ message: 'Server Error' }, 500)
    vi.stubGlobal('fetch', f)
    render(<Providers><GitHubStars variant="band" /></Providers>)
    await settle()
    expect(f).toHaveBeenCalledTimes(1)
    const link = screen.getByRole('link', { name: 'Dar estrela no GitHub: Specialist Agent. Abre numa nova aba.' })
    expect(seen(link)).toBe('Dar estrela no GitHub')
    expect(link.getAttribute('href')).toBe(`https://github.com/${REPO}`)
  })

  it('a 0 from the API shows 0, in place of the build counts', async () => {
    vi.stubGlobal('fetch', answer({ stargazers_count: 0, forks_count: 0 }))
    render(<Providers config={built}><GitHubStars /></Providers>)
    await waitFor(() => expect(seen(screen.getByRole('link', { name: nameWith('0 estrelas e 0 forks') }))).toBe('GitHub00'))
    expect(stored()).toMatchObject({ stars: 0, forks: 0 })
  })

  it('the request: the public API without If-None-Match, cookie or referrer, with the default cache; the answer kept with its time', async () => {
    const f = answer({ stargazers_count: 7, forks_count: 2, owner: { login: 'x' } })
    await expect(refreshCounts(REPO, f)).resolves.toEqual({ stars: 7, forks: 2 })
    expect(f).toHaveBeenCalledTimes(1)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://api.github.com/repos/${REPO}`)
    expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' })
    expect(init.cache).toBeUndefined()
    const sent = Object.keys(init.headers as Record<string, string>).map((k) => k.toLowerCase())
    expect(sent).not.toContain('if-none-match')
    expect(sent).toEqual(['accept'])
    expect(stored()).toEqual({ stars: 7, forks: 2, at: expect.any(Number), waitUntil: null })
    // within the minute, another page of the tab reuses it with no request
    _resetGitHubAsk()
    await expect(refreshCounts(REPO, f)).resolves.toEqual({ stars: 7, forks: 2 })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('the answer kept in the tab shows at once on the next page, with no request within the minute', async () => {
    const f = answer({ stargazers_count: 99, forks_count: 9 })
    vi.stubGlobal('fetch', f)
    keep({ stars: 8, forks: 3, at: Date.now() })
    render(<Providers config={built}><GitHubStars /></Providers>)
    expect(screen.getByRole('link', { name: nameWith('8 estrelas e 3 forks') })).toBeTruthy()
    await settle()
    expect(f).not.toHaveBeenCalled()
  })

  it('a 403 keeps the build value, or an earlier live value, and stores no failure as counts, only the time of the try', async () => {
    const refused = answer({ message: 'Forbidden' }, 403)
    vi.stubGlobal('fetch', refused)
    const { unmount } = render(<Providers config={built}><GitHubStars /></Providers>)
    await settle()
    expect(refused).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: nameWith('1.234 estrelas e 56 forks') })).toBeTruthy()
    expect(stored()).toEqual({ stars: null, forks: null, at: null, waitUntil: null, triedAt: expect.any(Number) })
    unmount()

    _resetGitHubAsk()
    const earlier = { stars: 7, forks: 2, at: Date.now() - 2 * MINUTE }
    keep(earlier)
    render(<Providers config={built}><GitHubStars /></Providers>)
    await settle()
    expect(refused).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('link', { name: nameWith('7 estrelas e 2 forks') })).toBeTruthy()
    expect(stored()).toEqual({ ...earlier, waitUntil: null, triedAt: expect.any(Number) })
  })

  it('a rate limit keeps the counts and asks nothing until the reset', async () => {
    const reset = Math.floor(Date.now() / 1000) + 600
    const limited = answer({ message: 'API rate limit exceeded' }, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) })
    vi.stubGlobal('fetch', limited)
    keep({ stars: 7, forks: 2, at: Date.now() - 2 * MINUTE })
    render(<Providers config={built}><GitHubStars /></Providers>)
    await settle()
    expect(stored()).toMatchObject({ stars: 7, forks: 2, waitUntil: reset * 1000 })
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await settle()
    expect(limited).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: nameWith('7 estrelas e 2 forks') })).toBeTruthy()
  })

  it('coming back to the tab after a minute asks again; within the minute it does not', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(new Date('2026-12-05T12:00:00Z'))
    keep({ stars: 1, forks: 0, at: Date.now() })
    const f = answer({ stargazers_count: 2, forks_count: 0 })
    vi.stubGlobal('fetch', f)
    render(<Providers config={built}><GitHubStars /></Providers>)
    await settle()
    expect(f).not.toHaveBeenCalled()
    // back within the minute: the kept answer, no request
    setVisibility('hidden')
    setVisibility('visible')
    await settle()
    expect(f).not.toHaveBeenCalled()
    // starred on GitHub in another tab, back after two minutes: the new star shows
    setVisibility('hidden')
    advance(2 * MINUTE)
    expect(f).not.toHaveBeenCalled()
    setVisibility('visible')
    expect(f).toHaveBeenCalledTimes(1)
    await settle()
    expect(screen.getByRole('link', { name: nameWith('2 estrelas e 0 forks') })).toBeTruthy()
    // the window gets the focus right after: still fresh, no request
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('asks every 5 minutes while the tab is visible, and never while it is hidden', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(new Date('2026-12-05T12:00:00Z'))
    keep({ stars: 1, forks: 0, at: Date.now() })
    let stars = 1
    const f = vi.fn(async () => ({ ok: true, status: 200, headers: headers(), json: async () => ({ stargazers_count: ++stars, forks_count: 0 }) }) as unknown as Response)
    vi.stubGlobal('fetch', f)
    render(<Providers config={built}><GitHubStars /></Providers>)
    await settle()
    expect(f).not.toHaveBeenCalled()
    advance(5 * MINUTE - 1)
    expect(f).not.toHaveBeenCalled()
    advance(1)
    expect(f).toHaveBeenCalledTimes(1)
    await settle()
    expect(screen.getByRole('link', { name: nameWith('2 estrelas e 0 forks') })).toBeTruthy()
    advance(5 * MINUTE)
    expect(f).toHaveBeenCalledTimes(2)
    await settle()
    expect(screen.getByRole('link', { name: nameWith('3 estrelas e 0 forks') })).toBeTruthy()
    // hidden: nothing runs, however long
    setVisibility('hidden')
    advance(30 * MINUTE)
    expect(f).toHaveBeenCalledTimes(2)
  })

  it('every copy on the page shares one request, one timer and one listener of each kind, all removed when the last copy leaves', async () => {
    const f = answer({ stargazers_count: 2000, forks_count: 60 })
    vi.stubGlobal('fetch', f)
    const listen = vi.spyOn(document, 'addEventListener')
    const unlisten = vi.spyOn(document, 'removeEventListener')
    const windowListen = vi.spyOn(window, 'addEventListener')
    const windowUnlisten = vi.spyOn(window, 'removeEventListener')
    const timers = vi.spyOn(globalThis, 'setInterval')
    const stops = vi.spyOn(globalThis, 'clearInterval')
    const focusCalls = () => windowListen.mock.calls.filter(([type]) => type === 'focus').length
    try {
      // the focus listeners of the page without the control (the account sync has one)
      render(<Providers config={built}>{null}</Providers>).unmount()
      const without = focusCalls()
      windowListen.mockClear()
      listen.mockClear()
      const { unmount } = render(
        <Providers config={built}>
          <GitHubStars />
          <GitHubStars variant="band" />
          <GitHubStars variant="compact" />
        </Providers>,
      )
      await waitFor(() => expect(screen.getAllByRole('link', { name: /2\.000 estrelas e 60 forks/ })).toHaveLength(3))
      expect(f).toHaveBeenCalledTimes(1)
      const visibilityCalls = listen.mock.calls.filter(([type]) => type === 'visibilitychange')
      expect(visibilityCalls).toHaveLength(1)
      const handler = visibilityCalls[0]![1]
      expect(windowListen.mock.calls.filter(([type, l]) => type === 'focus' && l === handler)).toHaveLength(1)
      expect(focusCalls()).toBe(without + 1)
      const started = timers.mock.calls.map(([, ms], i) => (ms === 5 * MINUTE ? timers.mock.results[i]!.value : undefined)).filter((id) => id !== undefined)
      expect(started).toHaveLength(1)
      // the last copy leaves: the timer stops and both listeners go
      unmount()
      expect(stops).toHaveBeenCalledWith(started[0])
      expect(unlisten.mock.calls.filter(([type, l]) => type === 'visibilitychange' && l === handler)).toHaveLength(1)
      expect(windowUnlisten.mock.calls.filter(([type, l]) => type === 'focus' && l === handler)).toHaveLength(1)
    } finally {
      listen.mockRestore()
      unlisten.mockRestore()
      windowListen.mockRestore()
      windowUnlisten.mockRestore()
      timers.mockRestore()
      stops.mockRestore()
    }
  })

  it('without sessionStorage (all cookies blocked): the minute without a request and the wait after a rate limit hold in the page', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(new Date('2026-12-05T12:00:00Z'))
    const refused = vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError')
    })
    try {
      const reset = Math.floor(Date.now() / 1000) + 10 * 60
      const f = answer({ stargazers_count: 4, forks_count: 1 })
      f.mockImplementationOnce(async () => ({ ok: true, status: 200, headers: headers(), json: async () => ({ stargazers_count: 3, forks_count: 1 }) }) as unknown as Response)
      f.mockImplementation(async () => ({ ok: false, status: 403, headers: headers({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) }), json: async () => ({ message: 'API rate limit exceeded' }) }) as unknown as Response)
      vi.stubGlobal('fetch', f)
      render(<Providers config={built}><GitHubStars /></Providers>)
      await settle()
      expect(f).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('link', { name: nameWith('3 estrelas e 1 fork') })).toBeTruthy()
      // within the minute: no request
      act(() => {
        window.dispatchEvent(new Event('focus'))
      })
      expect(f).toHaveBeenCalledTimes(1)
      await settle()
      // after two minutes: asked, rate limited until the reset; the counts stay
      advance(2 * MINUTE)
      act(() => {
        window.dispatchEvent(new Event('focus'))
      })
      expect(f).toHaveBeenCalledTimes(2)
      await settle()
      expect(screen.getByRole('link', { name: nameWith('3 estrelas e 1 fork') })).toBeTruthy()
      // before the reset: no focus, visibility change or tick asks again
      advance(2 * MINUTE)
      act(() => {
        window.dispatchEvent(new Event('focus'))
      })
      await settle()
      setVisibility('hidden')
      setVisibility('visible')
      await settle()
      advance(5 * MINUTE)
      await settle()
      expect(f).toHaveBeenCalledTimes(2)
    } finally {
      refused.mockRestore()
    }
  })

  it('compact, for the header row: the star and the star count only (the whole name in the tooltip), or "GitHub" without a count', () => {
    keep({ stars: null, forks: null, at: Date.now() })
    const { unmount } = render(<Providers config={built}><GitHubStars variant="compact" /></Providers>)
    const name = nameWith('1.234 estrelas e 56 forks')
    const link = screen.getByRole('link', { name })
    expect(seen(link)).toMatch(/^1,2\smil$/)
    expect(link.getAttribute('title')).toBe(name)
    unmount()
    render(<Providers><GitHubStars variant="compact" /></Providers>)
    expect(seen(screen.getByRole('link', { name: 'GitHub: Specialist Agent. Abre numa nova aba.' }))).toBe('GitHub')
  })

  it('in English: singular, English digits and words, and a live 0', async () => {
    keep({ stars: null, forks: null, at: Date.now() })
    render(
      <Providers config={buildPublicConfig({}, {}, { repo: REPO, stars: 1, forks: 1200 })}>
        <LanguageSwitch />
        <GitHubStars variant="band" />
      </Providers>,
    )
    expect(screen.getByRole('link', { name: 'Dar estrela no GitHub: Specialist Agent, 1 estrela e 1.200 forks. Abre numa nova aba.' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'to-en' }))
    const link = screen.getByRole('link', { name: 'Star on GitHub: Specialist Agent, 1 star and 1,200 forks. Opens in a new tab.' })
    expect(seen(link)).toBe('Star on GitHub11.2k')

    // the minute is over and the window gets the focus again: a live 0 replaces the build count
    await settle()
    keep({ stars: 0, forks: 0, at: 0 })
    vi.stubGlobal('fetch', answer({ stargazers_count: 0, forks_count: 1 }))
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    await waitFor(() => expect(screen.getByRole('link', { name: 'Star on GitHub: Specialist Agent, 0 stars and 1 fork. Opens in a new tab.' })).toBeTruthy())
  })
})

/** The text on screen: without what only screen readers get. */
function seen(el: Element): string {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('.sr').forEach((n) => n.remove())
  return copy.textContent ?? ''
}

function LanguageSwitch() {
  const { setLanguage } = useLanguage()
  return (
    <button type="button" onClick={() => setLanguage('en')}>
      to-en
    </button>
  )
}
