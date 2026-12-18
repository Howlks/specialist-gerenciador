// Community packs inside the agent (community.md R1 to R4): the cache, the download and its freshness rule. Fake home in a
// temp folder; no request leaves the test (fetch is a fake).
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { EMPTY_COMMUNITY, MAX_COMMUNITY_BYTES, loadCommunity, refreshCommunity } from '../../src/agent/community'
import { bundledCatalogText } from '../../src/agent/catalog'
import { CATALOG_RETRY_MS, createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import type { Log } from '../../src/agent/log'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { CommunityFeed } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const SITE = 'https://specialistagent.com.br'
const ctxFor = () => createEnv({ home: tempFolder('sa-community-'), os: 'linux', env: {} })
const pack = (n: number, extra: object = {}) => ({ number: n, title: `Pack ${n}`, author: { login: 'ana', avatar: '' }, url: `https://github.com/Howlks/specialist-gerenciador/issues/${n}`, createdAt: '2026-11-20', items: ['ollama'], ...extra })
const feed = (generatedAt: string, packs: object[] = [pack(1)]): CommunityFeed => ({ version: 1, generatedAt, packs: packs as CommunityFeed['packs'] })
const resp = (body: unknown, init: ResponseInit = { status: 200 }) => vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), init))

describe('community packs in the agent', () => {
  test('only a newer generatedAt replaces the cache, from <site>/community.json (R1, R2)', async () => {
    const ctx = ctxFor()
    const current = feed('2026-11-20T00:00:00Z')
    const older = resp(feed('2026-11-01T00:00:00Z'))
    expect(await refreshCommunity(ctx, SITE, older, current)).toBeNull()
    expect(older).toHaveBeenCalledWith('https://specialistagent.com.br/community.json', expect.anything())
    expect(await refreshCommunity(ctx, SITE, resp(current), current)).toBeNull()
    expect(existsSync(ctx.communityCache)).toBe(false)
    const newer = feed('2026-11-21T00:00:00Z', [pack(2)])
    expect(await refreshCommunity(ctx, SITE, resp(newer), current)).toEqual(newer)
    expect(JSON.parse(readFileSync(ctx.communityCache, 'utf8'))).toEqual(newer)
    expect(loadCommunity(ctx)).toEqual(newer)
  })

  test('a future date, another version, a broken body, an HTTP error and a body over the limit are refused (R1, R2, R4)', async () => {
    const ctx = ctxFor()
    for (const f of [
      resp(feed('2999-01-01T00:00:00Z')),
      resp({ ...feed('2026-11-21T00:00:00Z'), version: 2 }),
      resp(feed('lixo')),
      resp('{ estragado'),
      resp(feed('2026-11-21T00:00:00Z'), { status: 500 }),
      resp('x'.repeat(MAX_COMMUNITY_BYTES + 1)),
      vi.fn(async () => {
        throw new Error('offline')
      }),
    ])
      expect(await refreshCommunity(ctx, SITE, f, null)).toBeNull()
    expect(existsSync(ctx.communityCache)).toBe(false)
  })

  test('the core check drops a pack with an outside link or no item, and empties an invalid login (R2)', async () => {
    const ctx = ctxFor()
    const raw = feed('2026-11-21T00:00:00Z', [pack(1), pack(2, { url: 'https://evil.example/2' }), pack(3, { items: [] }), pack(4, { author: { login: '../x', avatar: 'https://evil.example/a.png' } })])
    const got = await refreshCommunity(ctx, SITE, resp(raw), null)
    expect(got!.packs.map((p) => p.number)).toEqual([1, 4])
    expect(got!.packs[1]!.author).toEqual({ login: '', avatar: '' })
  })

  test('a site that is not https, or no site, is not fetched (R1)', async () => {
    const f = resp(feed('2026-11-21T00:00:00Z'))
    expect(await refreshCommunity(ctxFor(), 'http://specialistagent.com.br', f, null)).toBeNull()
    expect(await refreshCommunity(ctxFor(), undefined, f, null)).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })

  test('on start: the empty bundled file, or the cache when it is valid; a broken or future cache is dropped (R3)', async () => {
    const ctx = ctxFor()
    expect(loadCommunity(ctx)).toEqual(EMPTY_COMMUNITY)
    mkdirSync(ctx.data, { recursive: true })
    for (const bad of ['{ estragado', JSON.stringify(feed('2999-01-01T00:00:00Z')), JSON.stringify(feed('lixo')), JSON.stringify({ versao: 1, packs: [] })]) {
      writeFileSync(ctx.communityCache, bad)
      expect(loadCommunity(ctx), bad).toEqual(EMPTY_COMMUNITY)
    }
    // A dropped cache does not block the next download.
    expect(await refreshCommunity(ctx, SITE, resp(feed('2026-11-21T00:00:00Z')), loadCommunity(ctx))).not.toBeNull()
    expect(loadCommunity(ctx).generatedAt).toBe('2026-11-21T00:00:00Z')
  })

  test('the 1 MB limit counts bytes while reading: a chunked body with no content-length stops past it (R1)', async () => {
    const ctx = ctxFor()
    // Endless chunks of 64 KB with no content-length: the read stops and cancels the stream right after the limit.
    let pulls = 0
    let cancelled = false
    const endless = vi.fn(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull(c) {
              pulls++
              c.enqueue(new Uint8Array(64 * 1024).fill(32))
            },
            cancel() {
              cancelled = true
            },
          }),
        ),
    )
    expect(await refreshCommunity(ctx, SITE, endless, null)).toBeNull()
    expect(cancelled).toBe(true)
    expect(pulls).toBeLessThan(MAX_COMMUNITY_BYTES / (64 * 1024) + 4)
    // Bytes, not characters: under 1 MB of characters but over 1 MB of UTF-8 bytes is refused too.
    const wide = JSON.stringify({ ...feed('2026-11-21T00:00:00Z'), pad: 'é'.repeat(MAX_COMMUNITY_BYTES / 2 + 1) })
    expect(wide.length).toBeLessThan(MAX_COMMUNITY_BYTES)
    expect(await refreshCommunity(ctx, SITE, resp(wide), null)).toBeNull()
    expect(existsSync(ctx.communityCache)).toBe(false)
  })
})

/** The real controller and calls in a fake home: the fetch is a fake that records every address it is asked for. */
function agentWith(answer: (url: string) => Response, log?: Log) {
  const home = tempFolder('sa-community-agent-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const settings = createSettings(ctx)
  const registry = createRegistry(ctx)
  const asked: string[] = []
  const events: { ev: string; data: unknown }[] = []
  const fetch = vi.fn(async (url: string) => (asked.push(url), answer(url)))
  const c = createController({ ctx, here: tempFolder('sa-community-threads-'), settings, registry, lang: () => 'pt', version: '0.0.0', emit: (ev, data) => void events.push({ ev, data }), fetch, openUrl: () => undefined, trash: async () => false, log })
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => null }, account: { get: () => null }, system: {}, autoLang: () => 'pt' } as never)
  const boot = () => rpc.call('boot', [], { languages: [], confirmed: true }) as Promise<{ community?: CommunityFeed }>
  return { c, ctx, asked, events, fetch, boot }
}

describe('community packs in the agent fetch round (catalog-and-feed.md R5, community.md R1 to R3)', () => {
  const now = () => new Date(Date.now() - 60_000).toISOString()
  // The round runs with the network on unless a test turns it off; the value from outside comes back afterwards.
  const outside = process.env.SA_NO_NET
  beforeEach(() => void delete process.env.SA_NO_NET)
  afterEach(() => {
    if (outside === undefined) delete process.env.SA_NO_NET
    else process.env.SA_NO_NET = outside
  })

  test('the round asks for app.json and then community.json; only a newer file sends the event and reaches boot', async () => {
    let generatedAt = now()
    const appFeed = { version: 1, generatedAt: now(), app: {}, funding: {}, affiliates: {} }
    const { c, asked, events, boot } = agentWith((url) => {
      if (url.endsWith('/app.json')) return new Response(JSON.stringify(appFeed))
      if (url.endsWith('/community.json')) return new Response(JSON.stringify(feed(generatedAt, [pack(7)])))
      return new Response('', { status: 404 })
    })
    expect((await boot()).community).toEqual(EMPTY_COMMUNITY)
    await c.refreshRemote()
    const site = asked.filter((u) => /\/(catalog|app|community)\.json$/.test(u))
    expect(site.map((u) => u.slice(u.lastIndexOf('/') + 1))).toEqual(['catalog.json', 'app.json', 'community.json'])
    // The community tips come right after, from the same site (community-tips R17).
    expect(asked.at(-2)).toBe('https://specialistagent.com.br/community.json')
    expect(asked.at(-1)).toBe('https://specialistagent.com.br/tips.json')
    const order = events.map((e) => e.ev).filter((ev) => ev === 'feed' || ev === 'community')
    expect(order).toEqual(['feed', 'community'])
    expect(events.find((e) => e.ev === 'community')!.data).toEqual(feed(generatedAt, [pack(7)]))
    expect((await boot()).community).toEqual(feed(generatedAt, [pack(7)]))
    // The same file again is not newer: no second event.
    await c.refreshRemote()
    expect(events.filter((e) => e.ev === 'community')).toHaveLength(1)
    // A newer one replaces it.
    generatedAt = new Date(Date.parse(generatedAt) + 1000).toISOString()
    await c.refreshRemote()
    expect(events.filter((e) => e.ev === 'community')).toHaveLength(2)
    expect((await boot()).community!.generatedAt).toBe(generatedAt)
  })

  test('the round hands its log to the catalog download: a catalog that does not match app.json is not used and writes a warn line (catalog-and-feed.md R2)', async () => {
    const warn = vi.fn()
    const fresh = JSON.stringify({ ...JSON.parse(bundledCatalogText()), updatedAt: now() })
    const appFeed = { version: 1, generatedAt: now(), app: {}, funding: {}, affiliates: {}, catalog: { sha256: 'a'.repeat(64) } }
    const { c, ctx, events } = agentWith((url) => {
      if (url.endsWith('/catalog.json')) return new Response(fresh)
      if (url.endsWith('/app.json')) return new Response(JSON.stringify(appFeed))
      return new Response('', { status: 404 })
    }, { info: vi.fn(), warn, error: vi.fn() })
    await c.refreshRemote()
    expect(events.some((e) => e.ev === 'catalog')).toBe(false)
    expect(existsSync(ctx.catalogCache)).toBe(false)
    expect(warn).toHaveBeenCalledWith('the downloaded catalog was not kept: it could not be checked against the site feed', { error: expect.stringMatching(/não bate com o sha256/) })
  })

  test('after a hash error the round runs once more 15 minutes later, and the retry schedules no other (catalog-and-feed.md R2)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    try {
      expect(CATALOG_RETRY_MS).toBe(15 * 60_000)
      const fresh = JSON.stringify({ ...JSON.parse(bundledCatalogText()), updatedAt: now() })
      let sha256 = 'a'.repeat(64)
      const site = (url: string) => {
        if (url.endsWith('/catalog.json')) return new Response(fresh)
        if (url.endsWith('/app.json')) return new Response(JSON.stringify({ version: 1, generatedAt: now(), app: {}, funding: {}, affiliates: {}, catalog: { sha256 } }))
        return new Response('', { status: 404 })
      }
      const catalogAsks = (asked: string[]) => asked.filter((u) => u.endsWith('/catalog.json')).length
      // The site publishes in between: the retry finds both files from the same build and keeps the catalog.
      const first = agentWith(site)
      await first.c.refreshRemote()
      expect(first.events.some((e) => e.ev === 'catalog')).toBe(false)
      sha256 = createHash('sha256').update(fresh, 'utf8').digest('hex')
      await vi.advanceTimersByTimeAsync(CATALOG_RETRY_MS - 1000)
      expect(catalogAsks(first.asked)).toBe(1)
      await vi.advanceTimersByTimeAsync(1000)
      expect(catalogAsks(first.asked)).toBe(2)
      // The retry round finishes on its own (the hash is computed outside the fake clock).
      await vi.waitFor(() => expect(first.events.some((e) => e.ev === 'catalog')).toBe(true))
      // Still wrong at the retry: two failed rounds get one retry, and the retry schedules no other.
      sha256 = 'b'.repeat(64)
      const warn = vi.fn()
      const second = agentWith(site, { info: vi.fn(), warn, error: vi.fn() })
      await second.c.refreshRemote()
      await second.c.refreshRemote()
      expect(warn).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(CATALOG_RETRY_MS)
      await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(3))
      await vi.advanceTimersByTimeAsync(4 * CATALOG_RETRY_MS)
      expect(catalogAsks(second.asked)).toBe(3)
      // The next round of its own (the daily one) that fails gets its retry again.
      await second.c.refreshRemote()
      await vi.advanceTimersByTimeAsync(CATALOG_RETRY_MS)
      await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(5))
      expect(catalogAsks(second.asked)).toBe(5)
    } finally {
      vi.useRealTimers()
    }
  })

  test('SA_NO_NET: the round fetches nothing, so no community file is asked for', async () => {
    const { c, fetch, events } = agentWith(() => new Response(JSON.stringify(feed(now()))))
    process.env.SA_NO_NET = '1'
    await c.refreshRemote()
    expect(fetch).not.toHaveBeenCalled()
    expect(events.some((e) => e.ev === 'community')).toBe(false)
  })
})
