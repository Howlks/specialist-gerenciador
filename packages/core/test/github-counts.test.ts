// The live GitHub counts (docs/specs/core/github-counts.md): real numbers, a failure never changes them, a fresh answer
// is reused for a minute and a rate limit waits until the reset.
import { describe, expect, it, vi } from 'vitest'
import {
  GITHUB_COUNTS_FRESH_MS,
  askGitHubCounts,
  mergeCounts,
  parseRepoCounts,
  rateLimitWait,
  readCountsEntry,
  shouldAskGitHub,
  wholeCount,
  type CountsStorage,
} from '../src/github-counts.ts'

const REPO = 'Howlks/specialist-gerenciador'
const KEY = 'specialist-agent-github'

function memory(initial?: unknown): CountsStorage & { map: Map<string, string> } {
  const map = new Map<string, string>()
  if (initial !== undefined) map.set(KEY, JSON.stringify(initial))
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) }
}

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  const h = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
  return { ok: status >= 200 && status < 300, status, headers: { get: (n: string) => h.get(n.toLowerCase()) ?? null }, json: async () => body }
}

const answering = (...replies: unknown[]) => {
  let i = 0
  return vi.fn(async () => {
    const r = replies[Math.min(i++, replies.length - 1)]
    if (r instanceof Error) throw r
    return r as Response
  })
}

const stored = (s: ReturnType<typeof memory>) => JSON.parse(s.map.get(KEY) ?? 'null') as unknown

describe('GitHub counts', () => {
  it('real numbers: 0 is kept; negatives, fractions and strings are refused', () => {
    expect(wholeCount(0)).toBe(0)
    expect(wholeCount(3)).toBe(3)
    expect(wholeCount(-1)).toBeNull()
    expect(wholeCount(1.5)).toBeNull()
    expect(wholeCount('3')).toBeNull()
    expect(wholeCount(Number.NaN)).toBeNull()
    expect(parseRepoCounts({ stargazers_count: 0, forks_count: 0 })).toEqual({ stars: 0, forks: 0 })
    expect(parseRepoCounts({ stargazers_count: -2, forks_count: '1' })).toBeNull()
    expect(parseRepoCounts({ stargazers_count: 4, forks_count: 0.5 })).toEqual({ stars: 4, forks: null })
    expect(parseRepoCounts(null)).toBeNull()
    expect(mergeCounts({ stars: 0, forks: null }, { stars: 9, forks: 2 })).toEqual({ stars: 0, forks: 2 })
    expect(mergeCounts(null, null)).toBeNull()
  })

  it('a 0 from the API is shown and stored, with the time it came', async () => {
    const s = memory()
    const f = answering(reply(200, { stargazers_count: 0, forks_count: 0 }))
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => 1_000, storage: s })).resolves.toEqual({ stars: 0, forks: 0 })
    expect(stored(s)).toEqual({ stars: 0, forks: 0, at: 1_000, waitUntil: null })
  })

  it('the request: a plain GET to the public API, without If-None-Match, cookie or referrer, with the default cache', async () => {
    const f = answering(reply(200, { stargazers_count: 1, forks_count: 0 }))
    await askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => 0, storage: memory() })
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`https://api.github.com/repos/${REPO}`)
    expect(init).toMatchObject({ credentials: 'omit', referrerPolicy: 'no-referrer' })
    expect('cache' in init).toBe(false)
    expect('method' in init).toBe(false)
    expect(Object.keys(init.headers as Record<string, string>).map((k) => k.toLowerCase())).toEqual(['accept'])
  })

  it('within 60 s nothing is asked; after 60 s it asks again', async () => {
    const s = memory({ stars: 5, forks: 1, at: 10_000 })
    const f = answering(reply(200, { stargazers_count: 6, forks_count: 1 }))
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => 10_000 + GITHUB_COUNTS_FRESH_MS - 1, storage: s })).resolves.toEqual({ stars: 5, forks: 1 })
    expect(f).not.toHaveBeenCalled()
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => 10_000 + GITHUB_COUNTS_FRESH_MS, storage: s })).resolves.toEqual({ stars: 6, forks: 1 })
    expect(f).toHaveBeenCalledTimes(1)
    expect(shouldAskGitHub({ stars: 1, forks: 1, at: 50_000, waitUntil: null }, 40_000)).toBe(true)
  })

  it('an older entry without a time (or a broken one) holds no fresh answer', () => {
    expect(readCountsEntry(memory({}), KEY)).toEqual({ stars: null, forks: null, at: null, waitUntil: null })
    expect(shouldAskGitHub(readCountsEntry(memory({ stars: null, forks: null }), KEY), 0)).toBe(true)
    const broken = memory()
    broken.map.set(KEY, '{not json')
    expect(readCountsEntry(broken, KEY)).toBeNull()
    const throwing: CountsStorage = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('denied') } }
    expect(readCountsEntry(throwing, KEY)).toBeNull()
  })

  it('a failure keeps the last good counts and stores only the time of the try', async () => {
    const s = memory({ stars: 5, forks: 2, at: 0 })
    let t = 10 * GITHUB_COUNTS_FRESH_MS
    const failures = [
      reply(403, { message: 'Forbidden' }),
      reply(500, {}),
      new TypeError('Failed to fetch'),
      reply(200, { message: 'no counts' }),
      reply(200, { stargazers_count: -1, forks_count: 'x' }),
      { ok: true, status: 200, headers: { get: () => null }, json: async () => { throw new SyntaxError('bad json') } },
    ]
    for (const failure of failures) {
      t += GITHUB_COUNTS_FRESH_MS
      const f = answering(failure)
      await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => t, storage: s })).resolves.toEqual({ stars: 5, forks: 2 })
      expect(f).toHaveBeenCalledTimes(1)
      expect(stored(s)).toEqual({ stars: 5, forks: 2, at: 0, waitUntil: null, triedAt: t })
    }
    // with no earlier counts, a failure gives none: never a 0
    const empty = memory()
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: answering(reply(500, {})), now: () => t, storage: empty })).resolves.toBeNull()
    expect(stored(empty)).toEqual({ stars: null, forks: null, at: null, waitUntil: null, triedAt: t })
    expect(readCountsEntry(empty, KEY)).toMatchObject({ stars: null, forks: null })
  })

  it('within 60 s of a failed try nothing is asked', async () => {
    const s = memory()
    const f = answering(reply(500, {}), reply(200, { stargazers_count: 2, forks_count: 1 }))
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => 1_000, storage: s })).resolves.toBeNull()
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => 31_000, storage: s })).resolves.toBeNull()
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => 1_000 + GITHUB_COUNTS_FRESH_MS - 1, storage: s })).resolves.toBeNull()
    expect(f).toHaveBeenCalledTimes(1)
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => 1_000 + GITHUB_COUNTS_FRESH_MS, storage: s })).resolves.toEqual({ stars: 2, forks: 1 })
    expect(f).toHaveBeenCalledTimes(2)
    // the good answer stores no try
    expect(stored(s)).toEqual({ stars: 2, forks: 1, at: 1_000 + GITHUB_COUNTS_FRESH_MS, waitUntil: null })
    // a clock earlier than the try asks
    expect(shouldAskGitHub({ stars: null, forks: null, at: null, waitUntil: null, triedAt: 50_000 }, 40_000)).toBe(true)
    expect(shouldAskGitHub({ stars: null, forks: null, at: null, waitUntil: null, triedAt: 50_000 }, 50_001)).toBe(false)
  })

  it('a good answer with one count keeps the last good other one', async () => {
    const s = memory({ stars: 5, forks: 2, at: 0 })
    const f = answering(reply(200, { stargazers_count: 7, forks_count: null }))
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => GITHUB_COUNTS_FRESH_MS, storage: s })).resolves.toEqual({ stars: 7, forks: 2 })
  })

  it('a rate limit waits until the reset, keeping the last good counts, and asks nothing before it', async () => {
    const now = 1_700_000_000_000
    const s = memory({ stars: 3, forks: 1, at: now - 2 * GITHUB_COUNTS_FRESH_MS })
    const reset = Math.floor(now / 1000) + 600
    const f = answering(reply(403, { message: 'API rate limit exceeded' }, { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(reset) }), reply(200, { stargazers_count: 4, forks_count: 1 }))
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => now, storage: s })).resolves.toEqual({ stars: 3, forks: 1 })
    expect(stored(s)).toEqual({ stars: 3, forks: 1, at: now - 2 * GITHUB_COUNTS_FRESH_MS, waitUntil: reset * 1000, triedAt: now })
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => reset * 1000 - 1, storage: s })).resolves.toEqual({ stars: 3, forks: 1 })
    expect(f).toHaveBeenCalledTimes(1)
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => reset * 1000, storage: s })).resolves.toEqual({ stars: 4, forks: 1 })
    expect(f).toHaveBeenCalledTimes(2)
    expect(stored(s)).toEqual({ stars: 4, forks: 1, at: reset * 1000, waitUntil: null })
  })

  it('the wait: Retry-After in seconds or as a date, 60 s without a valid time, at most one hour, nothing for other answers', () => {
    const h = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null })
    expect(rateLimitWait(429, h({ 'retry-after': '30' }), 1_000)).toBe(31_000)
    expect(rateLimitWait(403, h({ 'retry-after': new Date(90_000).toUTCString() }), 0)).toBe(90_000)
    expect(rateLimitWait(403, h({ 'x-ratelimit-remaining': '0' }), 0)).toBe(GITHUB_COUNTS_FRESH_MS)
    expect(rateLimitWait(403, h({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '999999999999' }), 0)).toBe(60 * 60_000)
    expect(rateLimitWait(403, h({ 'x-ratelimit-remaining': '12' }), 0)).toBeNull()
    expect(rateLimitWait(500, h({ 'retry-after': '30' }), 0)).toBeNull()
  })

  it('an over wait (a reset in the past) is not stored', async () => {
    const s = memory()
    const f = answering(reply(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1' }))
    await expect(askGitHubCounts({ repo: REPO, key: KEY, fetch: f, now: () => 5_000_000, storage: s })).resolves.toBeNull()
    expect(stored(s)).toEqual({ stars: null, forks: null, at: null, waitUntil: null, triedAt: 5_000_000 })
  })
})
