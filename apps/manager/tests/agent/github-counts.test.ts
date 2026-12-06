// The live GitHub counts the agent asks for the window (docs/specs/manager/community.md R14, R15): a fake fetch and a
// fake clock, nothing leaves the test.
import { afterEach, describe, expect, test, vi } from 'vitest'
import { createGitHubCounts } from '../../src/agent/github-counts'
import { createRpc } from '../../src/agent/rpc'

const T0 = Date.UTC(2026, 11, 5, 12)

function fakeGitHub(answers: (() => Response)[]) {
  const calls: { url: string; init: Record<string, unknown> }[] = []
  const fetch = vi.fn(async (url: string, init?: Record<string, unknown>) => {
    calls.push({ url, init: init || {} })
    const next = answers.length > 1 ? answers.shift()! : answers[0]!
    return next()
  })
  return { fetch, calls }
}

const ok = (stars: unknown, forks: unknown) => () => new Response(JSON.stringify({ stargazers_count: stars, forks_count: forks, full_name: 'Howlks/specialist-gerenciador' }), { status: 200 })

function setup(answers: (() => Response)[], offline = false) {
  let now = T0
  const gh = fakeGitHub(answers)
  const counts = createGitHubCounts({ fetch: gh.fetch as never, now: () => now, offline: () => offline })
  return { ...gh, counts, tick: (ms: number) => (now += ms) }
}

const REPO = 'Howlks/specialist-gerenciador'

afterEach(() => vi.restoreAllMocks())

describe('agent: live GitHub counts (R15)', () => {
  test('a real 0 is kept, never hidden or replaced', async () => {
    const { counts } = setup([ok(0, 0)])
    expect(await counts.get(REPO)).toEqual({ stars: 0, forks: 0 })
  })

  test('the request: a plain GET to the public API, no cookie, no referrer, no If-None-Match, no token, with a time limit', async () => {
    const { counts, calls } = setup([ok(3, 1)])
    await counts.get(REPO)
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe('https://api.github.com/repos/Howlks/specialist-gerenciador')
    const init = calls[0]!.init
    expect(init.credentials).toBe('omit')
    expect(init.referrerPolicy).toBe('no-referrer')
    expect(init.method ?? 'GET').toBe('GET')
    expect(init.headers).toEqual({ accept: 'application/vnd.github+json' })
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  test('at most one request a minute: within 60 s the stored counts come back without a request', async () => {
    const { counts, calls, tick } = setup([ok(3, 1), ok(4, 1)])
    expect(await counts.get(REPO)).toEqual({ stars: 3, forks: 1 })
    tick(59_000)
    expect(await counts.get(REPO)).toEqual({ stars: 3, forks: 1 })
    expect(calls).toHaveLength(1)
    tick(2_000)
    expect(await counts.get(REPO)).toEqual({ stars: 4, forks: 1 })
    expect(calls).toHaveLength(2)
  })

  test('several windows asking at the same time share one request', async () => {
    const { counts, calls } = setup([ok(7, 2)])
    const all = await Promise.all([counts.get(REPO), counts.get(REPO), counts.get(REPO)])
    expect(all).toEqual([{ stars: 7, forks: 2 }, { stars: 7, forks: 2 }, { stars: 7, forks: 2 }])
    expect(calls).toHaveLength(1)
  })

  test('a failure keeps the last good counts: a 500, a network error, bad JSON and an answer without counts', async () => {
    const { counts, tick } = setup([
      ok(5, 2),
      () => new Response('', { status: 500 }),
      () => {
        throw new Error('offline')
      },
      () => new Response('{not json', { status: 200 }),
      () => new Response('{"message":"hi"}', { status: 200 }),
    ])
    expect(await counts.get(REPO)).toEqual({ stars: 5, forks: 2 })
    for (let i = 0; i < 4; i++) {
      tick(61_000)
      expect(await counts.get(REPO)).toEqual({ stars: 5, forks: 2 })
    }
  })

  test('with no good answer yet, a failure answers null (the window keeps the feed counts)', async () => {
    const { counts } = setup([() => new Response('', { status: 502 })])
    expect(await counts.get(REPO)).toBeNull()
  })

  test('a rate limit waits until X-RateLimit-Reset, then asks again', async () => {
    const reset = Math.floor(T0 / 1000) + 600
    const { counts, calls, tick } = setup([
      ok(5, 2),
      () => new Response('', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } }),
      ok(6, 2),
    ])
    await counts.get(REPO)
    tick(61_000)
    expect(await counts.get(REPO)).toEqual({ stars: 5, forks: 2 })
    expect(calls).toHaveLength(2)
    // Still inside the wait: nothing is asked, even after more than a minute.
    tick(5 * 60_000)
    expect(await counts.get(REPO)).toEqual({ stars: 5, forks: 2 })
    expect(calls).toHaveLength(2)
    tick(5 * 60_000)
    expect(await counts.get(REPO)).toEqual({ stars: 6, forks: 2 })
    expect(calls).toHaveLength(3)
  })

  test('a 429 with Retry-After waits that many seconds', async () => {
    const { counts, calls, tick } = setup([() => new Response('', { status: 429, headers: { 'retry-after': '120' } }), ok(1, 0)])
    expect(await counts.get(REPO)).toBeNull()
    tick(90_000)
    expect(await counts.get(REPO)).toBeNull()
    expect(calls).toHaveLength(1)
    tick(31_000)
    expect(await counts.get(REPO)).toEqual({ stars: 1, forks: 0 })
  })

  test('SA_NO_NET (offline) asks nothing and answers the stored counts', async () => {
    const { counts, calls } = setup([ok(3, 1)], true)
    expect(await counts.get(REPO)).toBeNull()
    expect(calls).toHaveLength(0)
  })

  test('without fetch nothing is asked', async () => {
    expect(await createGitHubCounts({}).get(REPO)).toBeNull()
  })
})

describe('rpc: githubCounts (R14, R15)', () => {
  const rpcWith = (feed: unknown, get: (repo: string) => Promise<unknown>) =>
    createRpc({ c: { feed }, ctx: {}, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt', github: { get } } as never)

  test('reads only: runs without the window key and asks for the feed repository', async () => {
    const get = vi.fn(async () => ({ stars: 9, forks: 4 }))
    const rpc = rpcWith({ github: { repo: 'someone/other-repo', stars: 1, forks: 1 } }, get)
    expect(await rpc.call('githubCounts', [], { confirmed: false, languages: [] })).toEqual({ stars: 9, forks: 4 })
    expect(get).toHaveBeenCalledWith('someone/other-repo')
  })

  test('the window cannot name the repository: an argument is ignored, and a feed without a valid repo uses the product repository', async () => {
    const get = vi.fn(async () => null)
    const rpc = rpcWith({ github: { repo: 'javascript:alert(1)' } }, get)
    await rpc.call('githubCounts', ['evil/repo'], { confirmed: false, languages: [] })
    expect(get).toHaveBeenCalledWith('Howlks/specialist-gerenciador')
  })
})
