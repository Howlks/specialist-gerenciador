// Community tips inside the agent (operations/community-tips.md R17, R19): the bundled copy and the cache on start, the
// download of <site>/tips.json and its freshness rule. Fake home in a temp folder; no request leaves the test.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { EMPTY_TIPS, MAX_TIPS_BYTES, loadTips, refreshTips } from '../../src/agent/tips'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { TipsFile } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const SITE = 'https://specialistagent.com.br'
const ctxFor = () => createEnv({ home: tempFolder('sa-tips-'), os: 'linux', env: {} })
const tip = (n: number, extra: object = {}) => ({ number: n, about: { kind: 'item', id: 'ollama' }, text: `Comece pelo modelo menor, dica ${n}.`, author: 'ana', url: `https://github.com/Howlks/specialist-gerenciador/issues/${n}`, createdAt: '2026-12-10', ...extra })
const file = (generatedAt: string, tips: object[] = [tip(1)]): TipsFile => ({ version: 1, generatedAt, enabled: true, repository: 'Howlks/specialist-gerenciador', tips: tips as TipsFile['tips'] })
const resp = (body: unknown, init: ResponseInit = { status: 200 }) => vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), init))
const writeCache = (path: string, value: unknown) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, typeof value === 'string' ? value : JSON.stringify(value))
}

describe('community tips in the agent (R17)', () => {
  test('on start: the newest of the bundled copy and the cache; a broken or future one is ignored; neither is the empty file', () => {
    const ctx = ctxFor()
    const bundled = JSON.stringify(file('2026-12-10T00:00:00Z', [tip(1)]))
    expect(loadTips(ctx, bundled)).toEqual(file('2026-12-10T00:00:00Z', [tip(1)]))
    writeCache(ctx.tipsCache, file('2026-12-11T00:00:00Z', [tip(2)]))
    expect(loadTips(ctx, bundled).tips.map((t) => t.number)).toEqual([2])
    // An older cache loses to a newer bundled copy (a new agent version brings newer tips).
    expect(loadTips(ctx, JSON.stringify(file('2026-12-12T00:00:00Z', [tip(3)]))).tips.map((t) => t.number)).toEqual([3])
    writeCache(ctx.tipsCache, '{ estragado')
    expect(loadTips(ctx, bundled).generatedAt).toBe('2026-12-10T00:00:00Z')
    writeCache(ctx.tipsCache, file('2999-01-01T00:00:00Z', [tip(9)]))
    expect(loadTips(ctx, bundled).generatedAt).toBe('2026-12-10T00:00:00Z')
    expect(loadTips(ctx, 'not json')).toEqual(EMPTY_TIPS)
    expect(loadTips(ctx, '')).toEqual(EMPTY_TIPS)
  })

  test('only a newer generatedAt replaces the cache, from <site>/tips.json, through the core check', async () => {
    const ctx = ctxFor()
    const current = file('2026-12-10T00:00:00Z')
    const older = resp(file('2026-12-01T00:00:00Z'))
    expect(await refreshTips(ctx, SITE, older, current)).toBeNull()
    expect(older).toHaveBeenCalledWith('https://specialistagent.com.br/tips.json', expect.anything())
    expect(await refreshTips(ctx, SITE, resp(current), current)).toBeNull()
    expect(existsSync(ctx.tipsCache)).toBe(false)
    const raw = file('2026-12-11T00:00:00Z', [tip(2), tip(3, { url: 'https://evil.example/3' }), tip(4, { text: 'leia em https://x.example agora mesmo' })])
    const got = await refreshTips(ctx, SITE, resp(raw), current)
    expect(got!.tips.map((t) => t.number)).toEqual([2])
    expect(JSON.parse(readFileSync(ctx.tipsCache, 'utf8'))).toEqual(got)
    expect(loadTips(ctx, '')).toEqual(got)
  })

  test('a future date, another version, a broken body, an HTTP error, a body over the limit and no network are refused', async () => {
    const ctx = ctxFor()
    for (const f of [
      resp(file('2999-01-01T00:00:00Z')),
      resp({ ...file('2026-12-11T00:00:00Z'), version: 2 }),
      resp(file('lixo')),
      resp('{ estragado'),
      resp(file('2026-12-11T00:00:00Z'), { status: 500 }),
      resp('x'.repeat(MAX_TIPS_BYTES + 1)),
      vi.fn(async () => {
        throw new Error('offline')
      }),
    ])
      expect(await refreshTips(ctx, SITE, f, null)).toBeNull()
    expect(existsSync(ctx.tipsCache)).toBe(false)
  })

  test('a site that is not https or no site: nothing is fetched', async () => {
    const ctx = ctxFor()
    const f = resp(file('2026-12-11T00:00:00Z'))
    expect(await refreshTips(ctx, 'http://specialistagent.com.br', f, null)).toBeNull()
    expect(await refreshTips(ctx, undefined, f, null)).toBeNull()
    expect(f).not.toHaveBeenCalled()
  })
})

/** The real controller and calls in a fake home: the fetch is a fake that records every address it is asked for. */
function agentWith(answer: (url: string) => Response) {
  const home = tempFolder('sa-tips-agent-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const settings = createSettings(ctx)
  const registry = createRegistry(ctx)
  const asked: string[] = []
  const events: { ev: string; data: unknown }[] = []
  const fetch = vi.fn(async (url: string) => (asked.push(url), answer(url)))
  const c = createController({ ctx, here: tempFolder('sa-tips-threads-'), settings, registry, lang: () => 'pt', version: '0.0.0', emit: (ev, data) => void events.push({ ev, data }), fetch, openUrl: () => undefined, trash: async () => false })
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => null }, account: { get: () => null }, system: {}, autoLang: () => 'pt' } as never)
  const boot = () => rpc.call('boot', [], { languages: [], confirmed: true }) as Promise<{ tips?: TipsFile }>
  return { c, asked, events, boot }
}

describe('community tips in the agent fetch round (R17, R19)', () => {
  const outside = process.env.SA_NO_NET
  beforeEach(() => void delete process.env.SA_NO_NET)
  afterEach(() => {
    if (outside === undefined) delete process.env.SA_NO_NET
    else process.env.SA_NO_NET = outside
  })

  test('the round asks for tips.json after community.json; a newer file sends the tips event and reaches boot', async () => {
    const generatedAt = new Date(Date.now() + 60_000).toISOString()
    const { c, asked, events, boot } = agentWith((url) => (url.endsWith('/tips.json') ? new Response(JSON.stringify(file(generatedAt, [tip(7)]))) : new Response('', { status: 404 })))
    const before = (await boot()).tips!
    await c.refreshRemote()
    const site = asked.map((u) => u.slice(u.lastIndexOf('/') + 1)).filter((f) => /^(community|tips)\.json$/.test(f))
    expect(site).toEqual(['community.json', 'tips.json'])
    expect(asked.at(-1)).toBe('https://specialistagent.com.br/tips.json')
    expect(events.filter((e) => e.ev === 'tips').map((e) => (e.data as TipsFile).tips.map((t) => t.number))).toEqual([[7]])
    expect((await boot()).tips!.generatedAt).toBe(generatedAt)
    expect(before.generatedAt).not.toBe(generatedAt)
  })

  test('SA_NO_NET: the round fetches nothing and the tips stay', async () => {
    process.env.SA_NO_NET = '1'
    const { c, asked, events } = agentWith(() => new Response('', { status: 404 }))
    await c.refreshRemote()
    expect(asked).toEqual([])
    expect(events.some((e) => e.ev === 'tips')).toBe(false)
  })

  test('the tips never reach an MCP tool, the router or the plan: only the window event and boot (R19)', () => {
    const roots = ['src/agent', '../../packages/core/src', '../../packages/cli/src']
    const users: string[] = []
    const walk = (dir: string) => {
      for (const d of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, d.name)
        if (d.isDirectory()) walk(p)
        else if (/\.ts$/.test(d.name) && /community-tips|agent\/tips|\.\/tips\.ts/.test(readFileSync(p, 'utf8'))) users.push(p.replace(/\\/g, '/'))
      }
    }
    for (const r of roots) walk(join(__dirname, '..', '..', r))
    const names = users.map((p) => p.slice(p.lastIndexOf('/') + 1)).sort()
    // The core module, the social links that share its line checks, the agent's loader, the controller that keeps it for the window, and env.ts with the cache path.
    expect(names).toEqual(['community-tips.ts', 'controller.ts', 'env.ts', 'social-links.ts', 'tips.ts'])
  })
})
