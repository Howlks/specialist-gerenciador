// Before each test file: localStorage cleared and the in-memory state forgotten.
import { afterEach, beforeEach, vi } from 'vitest'
import { cleanup, configure } from '@testing-library/react'
import { _reloadState } from '@/lib/state'
import { GITHUB_SESSION_KEY, _resetGitHubAsk } from '@/features/layout/GitHubStars'

// On a busy machine, the screen takes longer than the default 1 s to change after a response.
configure({ asyncUtilTimeout: 5000 })

// No test reaches the network: the global fetch refuses (a test that needs an answer stubs its own, and
// vi.unstubAllGlobals brings back this one).
globalThis.fetch = (async () => {
  throw new TypeError('No network in tests')
}) as typeof fetch

// The GitHub counter asks api.github.com when the stored answer is older than a minute: each test starts with a fresh
// stored answer without counts (the build counts show) and a page that has not asked yet.
// test/github-stars.test.tsx replaces it to test the requests with a fake fetch.
beforeEach(() => {
  _resetGitHubAsk()
  sessionStorage.setItem(GITHUB_SESSION_KEY, JSON.stringify({ stars: null, forks: null, at: Date.now() }))
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  _reloadState()
})

// jsdom has no matchMedia: the screens only read it, so answering "no" is enough.
if (!window.matchMedia) {
  window.matchMedia = (media: string) =>
    ({ matches: false, media, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }) as MediaQueryList
}

// Outside Next there is no router: the screens only need push, replace and the current route.
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
}))
