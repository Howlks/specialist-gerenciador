// Community packs inside the agent (community.md R1 to R4): the cache, the download and its freshness rule. Fake home in a
// temp folder; no request leaves the test (fetch is a fake).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, test, vi } from 'vitest'
import { EMPTY_COMMUNITY, MAX_COMMUNITY_BYTES, loadCommunity, refreshCommunity } from '../../src/agent/community'
import { createEnv } from '../../src/agent/env'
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
})
