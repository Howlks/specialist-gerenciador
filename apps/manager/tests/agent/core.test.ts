// App tests without opening a window: language, catalog, usage, bridge, scanner, actions and queue.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { currentOS } from '@specialist-agent/core/hardware'
import { readGitInfo } from '@specialist-agent/core/node/git-info'
import { buildMatchIndex, loadCatalog, loadFeed, localize, mcpNameFromCommand, one, refreshCatalog, refreshFeed, sanitizeFeed } from '../../src/agent/catalog'
import { createClaude, parseJsonOut, parseTokenCost } from '../../src/agent/claude'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import { buildPath, createExec, unsafeInCmd, which } from '../../src/agent/exec'
import { inOperation, readFrontmatter, repoFromUrl } from '../../src/agent/files'
import { APPROVAL_MS, MAX_JOBS, createJobs, stripAnsi } from '../../src/agent/jobs'
import { detectLang, resolveLang } from '../../src/agent/lang'
import { createOps, toJobStep } from '../../src/agent/ops'
import { createScanner } from '../../src/agent/scanner'
import { createSystem } from '../../src/agent/system'
import { S, catalogStatus, cmpVersion, createUpdater, httpsRemote, pluginStatus, releasedCommit, worst } from '../../src/agent/status'
import { createUsage, dayOf, eventsFromLine } from '../../src/agent/usage'
import { usageOf } from '../../src/interface/src/state/derived'
import type { Entry } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const tmp = () => tempFolder('sa-app-')
const ctxFor = (home: string) => createEnv({ home, os: 'linux', env: {} })
const { cat } = loadCatalog(ctxFor(tmp()))
const byId = Object.fromEntries(cat.items.map((m) => [m.id, m]))

// Fake executor: no program exists (forces the path through the files).
const noExec: ExecLike = {
  has: () => false,
  which: () => null,
  tool: async () => ({ code: null, out: '', err: '', missing: true }),
  shell: async () => ({ code: 0, out: '', err: '' }),
  killAll() {},
}

test('language: Portuguese in Brazil or with the system in Portuguese, English elsewhere', () => {
  expect(detectLang({ languages: ['pt-BR'], timeZone: 'Europe/Lisbon' })).toBe('pt')
  expect(detectLang({ languages: ['en-US'], timeZone: 'America/Sao_Paulo' })).toBe('pt')
  expect(detectLang({ languages: ['en-US'], timeZone: 'America/Manaus' })).toBe('pt')
  expect(detectLang({ languages: ['en-GB', 'fr'], timeZone: 'Europe/London' })).toBe('en')
  expect(detectLang({ languages: ['es-AR'], timeZone: 'America/Argentina/Buenos_Aires' })).toBe('en')
  expect(resolveLang('en', 'pt')).toBe('en')
  expect(resolveLang('auto', 'pt')).toBe('pt')
})

test('catalog: recognizes plugins, connectors, skills, folders and programs', () => {
  const idx = buildMatchIndex(cat)
  expect(one(idx.plugin.get('superpowers@claude-plugins-official'))).toBe('superpowers')
  expect(one(idx.plugin.get('document-skills@anthropic-agent-skills'))).toBe('anthropic-skills')
  expect(one(idx.mcp.get('playwright'))).toBe('playwright-mcp')
  expect(one(idx.mcp.get('supabase'))).toBe('supabase-mcp')
  expect(one(idx.skill.get('emil-design-eng'))).toBe('emil')
  expect(one(idx.skill.get('roblox-game'))).toBe('roblox')
  expect(one(idx.npm.get('n8n'))).toBe('n8n')
  expect(one(idx.cmd.get('ollama'))).toBe('ollama')
  expect(one(idx.plugin.get('cc-plugin-you-should-know@builtin'))).toBe('you-should-know')
  expect(mcpNameFromCommand('claude mcp add --scope user --transport http supabase https://x')).toBe('supabase')
  expect(mcpNameFromCommand('claude mcp add -s user -e K=V meu -- npx x')).toBe('meu')
})

test('catalog: translates the item when the language is English', () => {
  const m = byId['voice-pro']!
  const en = localize(m, 'en')
  expect(en.sub).not.toBe(m.sub)
  expect(en.i.msgWin && en.i.msgWin !== m.i.msgWin).toBeTruthy()
  expect(localize(m, 'pt')).toBe(m)
  const named = cat.items.find((x) => x.en && x.en.name)
  if (named) expect(localize(named, 'en').name).toBe(named.en!.name)
})

test('catalog: the app\'s comes from the repository and the cache only counts when it is newer', () => {
  const ctx = ctxFor(tmp())
  expect(loadCatalog(ctx).origin).toBe('bundled')
  mkdirSync(ctx.data, { recursive: true })
  writeFileSync(ctx.catalogCache, JSON.stringify({ ...JSON.parse(JSON.stringify(cat)), updatedAt: new Date().toISOString() }))
  expect(loadCatalog(ctx).origin).toBe('cache')
  // date in the future: cache rejected (otherwise the legitimate catalogs would always be "older")
  writeFileSync(ctx.catalogCache, JSON.stringify({ ...JSON.parse(JSON.stringify(cat)), updatedAt: '2999-01-01' }))
  expect(loadCatalog(ctx).origin).toBe('bundled')
  writeFileSync(ctx.catalogCache, '{ estragado')
  expect(loadCatalog(ctx).origin).toBe('bundled')
})

test('the bundled catalog opens even with the clock behind', () => {
  const future = JSON.stringify({ ...JSON.parse(JSON.stringify(cat)), updatedAt: '2999-01-01' })
  expect(loadCatalog(ctxFor(tmp()), future).origin).toBe('bundled')
})

describe('downloaded catalog and feed', () => {
  const resp = (body: unknown) => async () => new Response(JSON.stringify(body), { status: 200 })
  const freshCatalog = (extra: object) => ({ ...JSON.parse(JSON.stringify(cat)), updatedAt: new Date().toISOString(), ...extra })
  const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex')
  /** The site: the catalog at catalog.json and, at app.json, `feed` or a feed with the sha256 of that catalog text. */
  const withFeed = (body: unknown, feed?: unknown) => async (url: string) => {
    const text = JSON.stringify(body)
    return new Response(url.endsWith('/app.json') ? JSON.stringify(feed === undefined ? { catalog: { sha256: sha256(text) } } : feed) : text, { status: 200 })
  }
  test('a catalog from another site is refused and does not go to the cache', async () => {
    const ctx = ctxFor(tmp())
    expect(await refreshCatalog(ctx, cat, resp(freshCatalog({ site: 'https://outro.example' })))).toBeNull()
    expect(existsSync(ctx.catalogCache)).toBe(false)
    expect(await refreshCatalog(ctx, cat, withFeed(freshCatalog({})))).not.toBeNull()
  })

  test('a catalog that does not match the sha256 in the site feed is not kept, and the log says why (R2)', async () => {
    const fresh = freshCatalog({})
    const warn = vi.fn()
    const log = { info: vi.fn(), warn, error: vi.fn() }
    for (const feed of [{ catalog: { sha256: 'a'.repeat(64) } }, { version: 1 }]) {
      const ctx = ctxFor(tmp())
      expect(await refreshCatalog(ctx, cat, withFeed(fresh, feed), log)).toBeNull()
      expect(existsSync(ctx.catalogCache)).toBe(false)
    }
    expect(warn).toHaveBeenCalledTimes(2)
    expect(warn.mock.calls[0]).toEqual(['the downloaded catalog was not kept: it could not be checked against the site feed', { error: expect.stringMatching(/não bate com o sha256/) }])
    expect(warn.mock.calls[1][1]).toEqual({ error: expect.stringMatching(/não traz o sha256/) })
    // Another failure (a server error, a catalog from another site) writes no line: the next round tries again.
    expect(await refreshCatalog(ctxFor(tmp()), cat, async () => new Response('x', { status: 500 }), log)).toBeNull()
    expect(await refreshCatalog(ctxFor(tmp()), cat, withFeed(freshCatalog({ site: 'https://outro.example' })), log)).toBeNull()
    expect(warn).toHaveBeenCalledTimes(2)
    // The matching feed keeps it, asked for after the catalog.
    const asked: string[] = []
    const site = withFeed(fresh)
    const ctx = ctxFor(tmp())
    expect(await refreshCatalog(ctx, cat, async (url: string) => (asked.push(url), site(url)), log)).not.toBeNull()
    expect(asked.map((u) => u.slice(u.lastIndexOf('/') + 1))).toEqual(['catalog.json', 'app.json'])
    expect(existsSync(ctx.catalogCache)).toBe(true)
    expect(warn).toHaveBeenCalledTimes(2)
    // A catalog that is not newer is not kept anyway, so the feed is not asked for and a broken feed writes nothing.
    const again: string[] = []
    const broken = withFeed(fresh, { version: 1 })
    expect(await refreshCatalog(ctxFor(tmp()), fresh, async (url: string) => (again.push(url), broken(url)), log)).toBeNull()
    expect(again.map((u) => u.slice(u.lastIndexOf('/') + 1))).toEqual(['catalog.json'])
    expect(warn).toHaveBeenCalledTimes(2)
  })

  test('the current catalog site without https is not used', async () => {
    const fetchImpl = vi.fn(resp(freshCatalog({})))
    expect(await refreshCatalog(ctxFor(tmp()), { ...cat, site: 'http://specialistagent.com.br' }, fetchImpl)).toBeNull()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  test('a catalog dated in the future is refused', async () => {
    const ctx = ctxFor(tmp())
    expect(await refreshCatalog(ctx, cat, withFeed(freshCatalog({ updatedAt: '2999-01-01' })))).toBeNull()
    expect(existsSync(ctx.catalogCache)).toBe(false)
  })

  test('a feed older than the current one does not overwrite the cache', async () => {
    const ctx = ctxFor(tmp())
    const current = { version: 1, affiliates: {}, funding: {}, app: {}, generatedAt: '2026-11-20T00:00:00Z' } as never
    const old = { version: 1, affiliates: {}, funding: {}, app: {}, generatedAt: '2026-11-01T00:00:00Z' }
    expect(await refreshFeed(ctx, cat.site, resp(old), current)).toBeNull()
    expect(existsSync(ctx.feedCache)).toBe(false)
    const newest = { ...old, generatedAt: '2026-11-21T00:00:00Z' }
    expect(await refreshFeed(ctx, cat.site, resp(newest), current)).toMatchObject({ generatedAt: newest.generatedAt })
    expect(existsSync(ctx.feedCache)).toBe(true)
  })

  test('a feed dated more than 1 day in the future is refused', async () => {
    const ctx = ctxFor(tmp())
    const current = { version: 1, affiliates: {}, funding: {}, app: {}, generatedAt: '2026-11-20T00:00:00Z' } as never
    expect(await refreshFeed(ctx, cat.site, resp({ version: 1, affiliates: {}, funding: {}, app: {}, generatedAt: '2999-01-01T00:00:00Z' }), current)).toBeNull()
    expect(existsSync(ctx.feedCache)).toBe(false)
  })

  test('a cached feed dated in the future or unreadable is dropped and does not block the update', async () => {
    for (const generatedAt of ['2999-01-01T00:00:00Z', 'lixo']) {
      const ctx = ctxFor(tmp())
      mkdirSync(ctx.data, { recursive: true })
      writeFileSync(ctx.feedCache, JSON.stringify({ version: 1, affiliates: {}, funding: {}, app: {}, generatedAt }))
      const bundled = { version: 1, affiliates: {}, funding: {}, app: {}, generatedAt: '2026-11-01T00:00:00Z' } as never
      expect(loadFeed(ctx, bundled)).toBe(bundled)
      const legit = { version: 1, affiliates: {}, funding: {}, app: {}, generatedAt: '2026-11-21T00:00:00Z' }
      expect(await refreshFeed(ctx, cat.site, resp(legit), JSON.parse(readFileSync(ctx.feedCache, 'utf8')))).toMatchObject({ generatedAt: legit.generatedAt })
    }
  })

  test('a feed whose affiliate link is not http(s) or has the wrong type loses it, in the download and in the cache (R4)', async () => {
    const valid = { version: 1, generatedAt: '2026-11-21T00:00:00Z', app: {}, funding: {}, affiliates: { notice: 'Link de afiliado', cloud: { name: 'RunPod', url: 'https://www.runpod.io' } }, courses: true }
    expect(sanitizeFeed(valid as never)).toBe(valid)
    for (const cloud of [{ name: 'X', url: 'javascript:alert(1)' }, { name: 'X', url: 42 }, 'https://x.example']) {
      const ctx = ctxFor(tmp())
      const bad = { ...valid, affiliates: { notice: 7, noticeEn: 'Affiliate link', cloud }, courses: 'sim' }
      const got = await refreshFeed(ctx, cat.site, resp(bad), null)
      expect(got).toMatchObject({ version: 1, affiliates: { noticeEn: 'Affiliate link' } })
      expect(got!.affiliates).toEqual({ noticeEn: 'Affiliate link' })
      expect(got!.courses).toBeUndefined()
      expect(JSON.parse(readFileSync(ctx.feedCache, 'utf8')).affiliates).toEqual({ noticeEn: 'Affiliate link' })
      // A cache written by hand (or by an older agent) goes through the same filter when read.
      writeFileSync(ctx.feedCache, JSON.stringify(bad))
      expect(loadFeed(ctx, null).affiliates).toEqual({ noticeEn: 'Affiliate link' })
    }
  })

  test('the feed GitHub counts: only an owner/name repo, counts only as whole numbers of 0 or more (R4, community.md R11)', () => {
    const base = { version: 1, generatedAt: '2026-11-21T00:00:00Z', app: {}, funding: {}, affiliates: {} }
    const good = { ...base, github: { repo: 'Howlks/specialist-gerenciador', stars: 1234, forks: 0 } }
    expect(sanitizeFeed(good as never)).toBe(good)
    expect(sanitizeFeed({ ...base, github: { repo: 'Howlks/specialist-gerenciador', stars: -1, forks: '5' } } as never).github).toEqual({ repo: 'Howlks/specialist-gerenciador', stars: null, forks: null })
    for (const github of [{ repo: 'javascript:alert(1)', stars: 1, forks: 1 }, { repo: 'evil.example/x/y', stars: 1, forks: 1 }, 'Howlks/specialist-gerenciador', null]) expect(sanitizeFeed({ ...base, github } as never), JSON.stringify(github)).not.toHaveProperty('github')
  })

  test('the site catalog goes through the core download: a redirect to http and an oversized body are refused (R2)', async () => {
    const ctx = ctxFor(tmp())
    const body = JSON.stringify(freshCatalog({}))
    const toHttp = async () => new Response(null, { status: 302, headers: { location: 'http://specialistagent.com.br/catalog.json' } })
    expect(await refreshCatalog(ctx, cat, toHttp)).toBeNull()
    const huge = async () => new Response(body, { status: 200, headers: { 'content-length': String(50 * 1024 * 1024) } })
    expect(await refreshCatalog(ctx, cat, huge)).toBeNull()
    expect(existsSync(ctx.catalogCache)).toBe(false)
    expect(await refreshCatalog(ctx, cat, withFeed(JSON.parse(body)))).not.toBeNull()
    expect(existsSync(ctx.catalogCache)).toBe(true)
  })
})

test('a package catalog that is missing or invalid does not stop the agent when the cache is valid (R1)', () => {
  const ctx = ctxFor(tmp())
  const empty = '{"items":[],"packs":[]}'
  expect(() => loadCatalog(ctx, empty)).toThrow()
  mkdirSync(ctx.data, { recursive: true })
  writeFileSync(ctx.catalogCache, JSON.stringify(cat))
  expect(loadCatalog(ctx, empty)).toMatchObject({ origin: 'cache' })
  expect(loadCatalog(ctx, 'não é json').cat.items.length).toBe(cat.items.length)
})

test('usage: reads skills, connectors, agents and commands from the history', () => {
  const at = '2026-10-20T15:00:00.000Z'
  const skill = JSON.stringify({ type: 'assistant', timestamp: at, message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'superpowers:brainstorming' } }, { type: 'tool_use', name: 'mcp__playwright__browser_click', input: {} }, { type: 'tool_use', name: 'mcp__plugin_chrome-devtools-mcp_chrome__click', input: {} }, { type: 'tool_use', name: 'Agent', input: { subagent_type: 'Explore' } }] } })
  const ev = eventsFromLine(skill)!
  expect(ev.keys).toEqual(['skill:superpowers:brainstorming', 'mcp:playwright', 'plugin:chrome-devtools-mcp_chrome', 'agent:Explore'])
  expect(ev.day).toBe(dayOf(at))
  const cmd = eventsFromLine(JSON.stringify({ type: 'user', timestamp: at, message: { content: '<command-name>/emil-design-eng</command-name>' } }))!
  expect(cmd.keys).toEqual(['cmd:emil-design-eng'])
  expect(eventsFromLine('{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"x"}]}}')).toBeNull()
  expect(eventsFromLine('not json "tool_use"')).toBeNull()
})

test('usage: the incremental index adds only what is new and links it to the installed item', () => {
  const ctx = ctxFor(tmp())
  const dir = join(ctx.projectsDir, '-proj')
  mkdirSync(join(dir, 's1', 'subagents'), { recursive: true })
  const now = Date.now()
  const line = (name: string, input: object, days: number) => JSON.stringify({ type: 'assistant', timestamp: new Date(now - days * 864e5).toISOString(), message: { content: [{ type: 'tool_use', name, input }] } }) + '\n'
  writeFileSync(join(dir, 's1.jsonl'), line('Skill', { skill: 'minha' }, 1) + line('Skill', { skill: 'minha' }, 40) + line('mcp__playwright__x', {}, 2))
  writeFileSync(join(dir, 's1', 'subagents', 'a.jsonl'), line('Skill', { skill: 'superpowers:tdd' }, 3))
  const u = createUsage(ctx)
  u.refresh({ now })
  let t30 = u.totals(30, now)
  expect(t30.count['skill:minha']).toBe(1)
  expect(u.totals(90, now).count['skill:minha']).toBe(2)
  expect(t30.count['mcp:playwright']).toBe(1)
  writeFileSync(join(dir, 's1.jsonl'), readFileSync(join(dir, 's1.jsonl'), 'utf8') + line('Skill', { skill: 'minha' }, 0))
  const u2 = createUsage(ctx)
  u2.refresh({ now })
  t30 = u2.totals(30, now)
  expect(t30.count['skill:minha'], 'não pode contar duas vezes o que já leu').toBe(2)
  const usageForEntry = (e: object, t: typeof t30) => usageOf(e as Parameters<typeof usageOf>[0], t) // the window's rule, the only one
  const plugin = { source: 'plugin' as const, id: 'superpowers@x', kind: 'plugin', inventory: { skills: ['tdd'], commands: [], agents: [], mcp: [] } }
  expect(usageForEntry(plugin, t30)!.uses).toBe(1)
  expect(usageForEntry({ source: 'skill', id: 'minha', kind: 'skill' }, t30)!.uses).toBe(2)
  expect(usageForEntry({ source: 'mcp', id: 'playwright', kind: 'mcp' }, t30)!.uses).toBe(1)
  expect(usageForEntry({ source: 'plugin', id: 'hud@x', kind: 'plugin', inventory: { skills: [], commands: [], agents: [], mcp: [] } }, t30), 'plugin só de barra de status não tem uso medido').toBeNull()
})

describe('updates', () => {
  test('versions, commit, archived and stale', () => {
    expect(cmpVersion('1.10.0', '1.9.9')).toBe(1)
    expect(cmpVersion('v2.0', '2.0.0')).toBe(0)
    expect(pluginStatus({ version: '6.3.1' }, { version: '6.4.2' })!.status).toBe(S.UPDATE)
    expect(pluginStatus({ version: '6.4.2' }, { version: '6.4.2' })!.status).toBe(S.OK)
    expect(pluginStatus({ commit: 'a' }, { source: { sha: 'b' } })!.status).toBe(S.UPDATE)
    expect(pluginStatus({ version: '1' }, null)).toBeNull()
    const now = Date.parse('2026-11-01')
    expect(catalogStatus({ gh: { ...byId.emil!.gh, archived: true } }, now)!.status).toBe(S.DEAD)
    expect(catalogStatus({ gh: { ...byId.emil!.gh, archived: false, push: '2025-01-01T00:00:00Z' } }, now)!.status).toBe(S.STALE)
    expect(catalogStatus({ gh: { ...byId.emil!.gh, archived: false, push: '2026-10-01T00:00:00Z' } }, now)).toBeNull()
    expect(worst({ status: S.OK }, { status: S.STALE })!.status).toBe(S.STALE)
    expect(worst({ status: S.UPDATE }, { status: S.STALE })!.status).toBe(S.UPDATE)
    expect(httpsRemote('git@github.com:Dono/Projeto.git')).toBe('https://github.com/dono/projeto')
  })
})

describe('released commit (update-check R23, install-update-toggle-remove R6, security-phase-2 R3)', () => {
  const RELEASED = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678'
  const OLD = '0123456789abcdef0123456789abcdef01234567'
  const NEWER = 'fedcba9876543210fedcba9876543210fedcba98'
  const pin = (id: string) => ({ ...byId[id]!, security: { ...byId[id]!.security!, commit: RELEASED } })
  const roblox = pin('roblox')
  const motion = pin('claude-motion')
  const pinnedCat = { ...cat, items: cat.items.map((m) => (m.id === 'roblox' ? roblox : m)) }
  // The same item without the analyzed commit, whatever the daily scan wrote in the catalog.
  const bareRoblox = { ...byId.roblox!, security: { ...byId.roblox!.security!, commit: undefined } }
  const bareCat = { ...cat, items: cat.items.map((m) => (m.id === 'roblox' ? bareRoblox : m)) }
  const can = { toggle: true, update: true, remove: true, open: true }
  const skill = (commit: string, remote = 'https://github.com/brockmartin/roblox-game-skill'): Entry => ({ key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: 'Roblox', enabled: true, commit, remote, path: '/casa/.claude/skills/roblox-game', can })
  const calls: string[][] = []
  const exec: ExecLike = { ...noExec, has: () => true, tool: async (cmd, args = []) => (calls.push([cmd, ...args]), { code: 0, out: `${NEWER}\tHEAD\n`, err: '' }) }
  const updater = createUpdater({ claude: { refreshMarketplaces: async () => ({ ok: true }), marketplaceLatest: () => null } as never, exec })
  const lsRemote = () => calls.filter((c) => c.includes('ls-remote'))

  test('status: the released commit is up to date and any other, older or newer, goes to it, with no ls-remote', async () => {
    calls.length = 0
    expect((await updater.check([skill(RELEASED)], pinnedCat))['skill:roblox-game']).toMatchObject({ status: S.OK })
    for (const c of [OLD, NEWER]) expect((await updater.check([skill(c)], pinnedCat))['skill:roblox-game'], c).toMatchObject({ status: S.UPDATE, latest: 'a1b2c3d' })
    // The same repository through SSH, in another case.
    expect((await updater.check([skill(OLD, 'git@github.com:BrockMartin/Roblox-Game-Skill.git')], pinnedCat))['skill:roblox-game']).toMatchObject({ latest: 'a1b2c3d' })
    expect(lsRemote()).toEqual([])
  })

  test('status: another remote or an item without security.commit goes back to the remote HEAD', async () => {
    calls.length = 0
    expect((await updater.check([skill(OLD, 'https://github.com/outro/fork')], pinnedCat))['skill:roblox-game']).toMatchObject({ status: S.UPDATE, latest: NEWER.slice(0, 7) })
    expect((await updater.check([skill(OLD)], bareCat))['skill:roblox-game']).toMatchObject({ status: S.UPDATE, latest: NEWER.slice(0, 7) })
    expect(lsRemote()).toHaveLength(2)
    expect(releasedCommit(skill(OLD), roblox)).toBe(RELEASED)
    expect(releasedCommit({ source: 'plugin', remote: 'https://github.com/brockmartin/roblox-game-skill' }, roblox)).toBeNull()
    expect(releasedCommit(skill(OLD), bareRoblox)).toBeNull()
  })

  test('update: fetch and check out the released commit, never pull; without security.commit, pull the remote HEAD', () => {
    const ops = createOps({ ctx: ctxFor(tmp()), claude: {} as never, exec: noExec, trash: async () => true, registry: { unmark() {} } })
    const run = (s: ReturnType<typeof ops.updateSteps>) => s.filter((x) => x.k === 'exec').map((x) => `${x.file} ${(x.args ?? []).join(' ')}${x.cwd ? ' @' + x.cwd : ''}`)
    const dir = '/casa/.claude/skills/roblox-game'
    // A folder that is not a shallow clone fetches without --depth (the real-git cases are in update-git.test.ts).
    expect(run(ops.updateSteps(skill(NEWER), roblox, { lang: 'pt', pc: null }))).toEqual([`git fetch origin ${RELEASED} @${dir}`, `git checkout --detach ${RELEASED} @${dir}`])
    expect(ops.updateSteps(skill(NEWER), roblox, { lang: 'en', pc: null })[1]!.label).toBe('Downloading the analyzed version (a1b2c3d) from GitHub')
    expect(run(ops.updateSteps(skill(NEWER), bareRoblox, { lang: 'pt', pc: null }))).toEqual([`git -C ${dir} pull --ff-only origin HEAD`])
    const folder: Entry = { key: 'folder:claude-motion', source: 'folder', id: 'claude-motion', itemId: 'claude-motion', kind: 'app', name: 'Claude Motion', enabled: null, commit: OLD, remote: 'https://github.com/whaleyxbt/claude-motion', path: '/base/claude-motion', can }
    const steps = ops.updateSteps(folder, motion, { lang: 'pt', pc: null })
    expect(run(steps).slice(0, 2)).toEqual([`git fetch origin ${RELEASED} @/base/claude-motion`, `git checkout --detach ${RELEASED} @/base/claude-motion`])
    // The install commands still run after it, and nothing pulls.
    expect(steps.filter((s) => s.k === 'shell').map((s) => s.cmd)).toEqual(['npm install', 'npx -y playwright@1.63.0 install chromium'])
    expect(steps.some((s) => s.k === 'exec' && !!s.args?.includes('pull'))).toBe(false)
  })
})
test('scanner: finds plugins, skills, connectors, folders and marked items, enabled and disabled', async () => {
  const home = tmp()
  const ctx = ctxFor(home)
  mkdirSync(join(ctx.pluginsDir), { recursive: true })
  writeFileSync(join(ctx.pluginsDir, 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: { 'superpowers@claude-plugins-official': [{ scope: 'user', installPath: join(home, 'p'), version: '6.3.1', gitCommitSha: 'abc' }], 'savvy-progress@claude-kit': [{ scope: 'user', installPath: join(home, 'p2'), version: '1.0.0' }] } }))
  mkdirSync(join(home, 'p', 'skills', 'brainstorming'), { recursive: true })
  writeFileSync(join(home, 'p', 'skills', 'brainstorming', 'SKILL.md'), '---\nname: brainstorming\n---\n')
  mkdirSync(ctx.claudeDir, { recursive: true })
  writeFileSync(ctx.settingsJson, JSON.stringify({ enabledPlugins: { 'savvy-progress@claude-kit': false } }))
  mkdirSync(join(ctx.skillsDir, 'emil-design-eng'), { recursive: true })
  writeFileSync(join(ctx.skillsDir, 'emil-design-eng', 'SKILL.md'), '---\nname: emil-design-eng\ndescription: Design engineering taste.\n---\nCorpo.')
  mkdirSync(join(ctx.disabledSkills, 'minha'), { recursive: true })
  writeFileSync(join(ctx.disabledSkills, 'minha', 'SKILL.md'), '---\nname: minha\n---\n')
  writeFileSync(ctx.claudeJson, JSON.stringify({ mcpServers: { playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] } } }))
  mkdirSync(join(ctx.data, 'disabled'), { recursive: true })
  writeFileSync(ctx.disabledMcp, JSON.stringify({ supabase: { type: 'http', url: 'https://mcp.supabase.com/mcp' } }))
  mkdirSync(join(ctx.base, 'open-webui', '.venv'), { recursive: true })
  const claude = createClaude(ctx, noExec)
  const { scan } = createScanner(ctx, { claude, exec: noExec })
  const r = await scan(cat, { items: { ollama: { at: '2026-10-01', via: 'mark' } } })
  const by = Object.fromEntries(r.entries.map((e) => [e.key, e]))
  expect(r.claudeCli).toBe(false)
  expect(by['plugin:superpowers@claude-plugins-official']!.itemId).toBe('superpowers')
  expect(by['plugin:superpowers@claude-plugins-official']!.inventory!.skills).toEqual(['brainstorming'])
  expect(by['plugin:superpowers@claude-plugins-official']!.version).toBe('6.3.1')
  expect(by['plugin:superpowers@claude-plugins-official']!.commit).toBe('abc')
  expect(by['plugin:savvy-progress@claude-kit']!.enabled).toBe(false)
  expect(by['plugin:savvy-progress@claude-kit']!.kind).toBe('mod')
  expect(by['skill:emil-design-eng']!.itemId).toBe('emil')
  expect(by['skill:minha']!.enabled).toBe(false)
  expect(by['mcp:playwright']!.itemId).toBe('playwright-mcp')
  expect(by['mcp:playwright']!.alwaysLatest).toBe(true)
  expect(Object.values(by).find((e) => e.id === 'supabase')!.enabled).toBe(false)
  expect(by['folder:open-webui']!.itemId).toBe('open-webui')
  expect(by['manual:ollama']!.source).toBe('manual')
})

test('claude: disabling a skill moves the folder; disabling a connector stores it and gives it back the same', async () => {
  const ctx = ctxFor(tmp())
  mkdirSync(join(ctx.skillsDir, 'x'), { recursive: true })
  writeFileSync(join(ctx.skillsDir, 'x', 'SKILL.md'), '---\nname: x\n---')
  const claude = createClaude(ctx, noExec)
  expect(claude.setSkill('x', false).ok).toBe(true)
  expect(existsSync(join(ctx.disabledSkills, 'x', 'SKILL.md'))).toBe(true)
  expect(claude.setSkill('x', true).ok).toBe(true)
  expect(existsSync(join(ctx.skillsDir, 'x', 'SKILL.md'))).toBe(true)
  const cfg = { type: 'stdio', command: 'npx', args: ['a@latest'], env: { K: '1' } }
  writeFileSync(ctx.claudeJson, JSON.stringify({ outro: 1, mcpServers: { m: cfg } }))
  expect((await claude.setMcp('m', false)).ok).toBe(true)
  expect(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).mcpServers.m).toBeUndefined()
  expect(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).outro).toBe(1)
  expect((await claude.setMcp('m', true)).ok).toBe(true)
  expect(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).mcpServers.m).toEqual(cfg)
  expect(JSON.parse(readFileSync(ctx.disabledMcp, 'utf8'))).toEqual({})
  // Turning off does not depend on the claude command (R11); removing one that is on does, and a failure keeps it on (R13).
  const failure: ExecLike = { ...noExec, tool: async () => ({ code: 1, out: '', err: 'erro' }) }
  const claudeFails = createClaude(ctx, failure)
  expect((await claudeFails.removeMcp('m')).ok).toBe(false)
  expect(JSON.parse(readFileSync(ctx.disabledMcp, 'utf8'))).toEqual({})
  expect(claudeFails.listMcp()).toMatchObject([{ name: 'm', key: 'mcp:m', config: cfg, enabled: true }])
  // Removing a connector that is enabled and also saved (re-added by hand): if claude fails, the saved copy stays (R13).
  writeFileSync(ctx.disabledMcp, JSON.stringify({ m: cfg }))
  expect((await claudeFails.removeMcp('m')).ok).toBe(false)
  expect(JSON.parse(readFileSync(ctx.disabledMcp, 'utf8'))).toEqual({ m: cfg })
  expect(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).mcpServers.m).toEqual(cfg)
  // Without claude, it leaves ~/.claude.json. The stored one is another thing, removed on its own.
  expect((await claude.removeMcp('m')).ok).toBe(true)
  expect(JSON.parse(readFileSync(ctx.disabledMcp, 'utf8'))).toEqual({ m: cfg })
  expect((await claude.removeMcp('m', { stored: true })).ok).toBe(true)
  expect(JSON.parse(readFileSync(ctx.disabledMcp, 'utf8'))).toEqual({})
  expect(JSON.parse(readFileSync(ctx.claudeJson, 'utf8')).mcpServers.m).toBeUndefined()
  expect(parseJsonOut('aviso\n[{"id":"a"}]')).toEqual([{ id: 'a' }])
  expect(parseTokenCost('Always-on:   ~1.2k tok   added')).toBe(1200)
  expect(parseTokenCost('Always-on: ~0 tok')).toBe(0)
})

test('files: git without running git, skill header and GitHub address', () => {
  const d = tmp()
  mkdirSync(join(d, '.git', 'refs', 'heads'), { recursive: true })
  writeFileSync(join(d, '.git', 'HEAD'), 'ref: refs/heads/main\n')
  writeFileSync(join(d, '.git', 'refs', 'heads', 'main'), 'a'.repeat(40) + '\n')
  writeFileSync(join(d, '.git', 'config'), '[core]\n\tbare = false\n[remote "origin"]\n\turl = https://github.com/Dono/Repo.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n')
  expect(readGitInfo(d)).toEqual({ url: 'https://github.com/Dono/Repo.git', commit: 'a'.repeat(40), branch: 'main' })
  // Clone with --separate-git-dir: the .git file points to the git folder with an absolute path.
  const separate = tmp()
  writeFileSync(join(separate, '.git'), `gitdir: ${join(d, '.git')}\n`)
  expect(readGitInfo(separate)).toEqual({ url: 'https://github.com/Dono/Repo.git', commit: 'a'.repeat(40), branch: 'main' })
  expect(repoFromUrl('https://github.com/Dono/Repo.git')).toBe('dono/repo')
  writeFileSync(join(d, 'SKILL.md'), '---\nname: "teste"\ndescription: Faz algo.\n---\n')
  expect(readFrontmatter(join(d, 'SKILL.md'))!.description).toBe('Faz algo.')
})

test('queue: steps, manual step, tolerated error, approval and cancel', async () => {
  const events: string[] = []
  const jobs = createJobs({ exec: noExec, emit: (j) => events.push(j.state) })
  const j = jobs.add({
    kind: 'install',
    title: 't',
    targets: ['a'],
    steps: [
      { k: 'header', itemId: 'a', label: 'A' },
      { k: 'fn', label: 'ok', run: async (log) => (log('\x1b[32mfeito\x1b[0m'), { ok: true }) },
      { k: 'fn', label: 'tolerado', lenient: true, run: async () => ({ ok: false }) },
      { k: 'note', text: 'faça isso' },
      { k: 'fn', label: 'aprova', run: async (_l, _j, sha) => (sha ? { ok: sha === 'abc' } : { approval: { command: 'x', sha256: 'abc' } }) },
    ],
  })
  const r = await new Promise<ReturnType<typeof jobs.list>[number]>((res) => {
    const iv = setInterval(() => {
      const cur = jobs.list().find((x) => x.id === j.id)!
      if (cur.state === 'waiting') jobs.answer(j.id, 'abc')
      if (['done', 'manual', 'error'].includes(cur.state)) {
        clearInterval(iv)
        res(cur)
      }
    }, 10)
  })
  expect(r.state).toBe('manual')
  expect(r.results.a).toBe('manual')
  expect(r.log).toContain('feito')
  expect(events).toContain('waiting')
  const j2 = jobs.add({ kind: 'update', title: 'u', steps: [{ k: 'fn', label: 'lento', run: () => new Promise((res) => setTimeout(() => res({ ok: true }), 300)) }] })
  await new Promise((res) => setTimeout(res, 50))
  expect(jobs.cancel(j2.id)).toBe(true)
  await new Promise((res) => setTimeout(res, 350))
  expect(jobs.list().find((x) => x.id === j2.id)!.state).toBe('canceled')
  expect(stripAnsi('\x1b[?25l\x1b[1Gok')).toBe('ok')
})

test('queue: more than 60 jobs loses none that will still run, and runs in arrival order', async () => {
  const jobs = createJobs({ exec: noExec })
  let release: () => void = () => undefined
  const order: number[] = []
  // The first one holds the queue; the others wait their turn.
  jobs.add({ kind: 'install', title: 'trava', steps: [{ k: 'fn', label: 'espera', run: () => new Promise((res) => (release = () => res({ ok: true }))) }] })
  await new Promise((res) => setTimeout(res, 20))
  const total = MAX_JOBS + 15
  const ids = Array.from({ length: total }, (_, n) => jobs.add({ kind: 'install', title: 't' + n, steps: [{ k: 'fn', label: 'x', run: async () => (order.push(n), { ok: true }) }] }).id)
  const list = jobs.list()
  expect(ids.every((id) => list.some((j) => j.id === id && j.state === 'queued'))).toBe(true)
  expect(list.some((j) => j.title === 'trava' && j.state === 'running')).toBe(true)
  release()
  await new Promise<void>((res) => {
    const iv = setInterval(() => {
      if (order.length === total) {
        clearInterval(iv)
        res()
      }
    }, 10)
  })
  expect(order).toEqual(Array.from({ length: total }, (_, n) => n))
  // With everything finished, a new job removes the oldest finished ones until it fits.
  jobs.add({ kind: 'install', title: 'nova', steps: [] })
  expect(jobs.list().length).toBe(MAX_JOBS)
  expect(jobs.list()[0]!.title).toBe('nova')
})

test('queue: the same action confirmed twice does not queue a second job while the first is still to run (R28)', async () => {
  const jobs = createJobs({ exec: noExec })
  let release: () => void = () => undefined
  const hold = jobs.add({ kind: 'install', title: 'trava', targets: ['x'], steps: [{ k: 'fn', label: 'espera', run: () => new Promise((res) => (release = () => res({ ok: true }))) }] })
  await vi.waitFor(() => expect(jobs.list().find((j) => j.id === hold.id)!.state).toBe('running'))
  const step = () => [{ k: 'header' as const, key: 'skill:a', label: 'A' }]
  const first = jobs.add({ kind: 'remove', title: 'r1', targets: ['skill:a'], steps: step() })
  const again = jobs.add({ kind: 'remove', title: 'r2', targets: ['skill:a'], steps: step() })
  expect(again.id).toBe(first.id)
  // The running one counts too: installing x again returns it.
  expect(jobs.add({ kind: 'install', title: 'de novo', targets: ['x'], steps: [] }).id).toBe(hold.id)
  // Another action or another item is another job.
  expect(jobs.add({ kind: 'disable', title: 'd', targets: ['skill:a'], steps: step() }).id).not.toBe(first.id)
  expect(jobs.add({ kind: 'remove', title: 'r3', targets: ['skill:b'], steps: [{ k: 'header', key: 'skill:b', label: 'B' }] }).id).not.toBe(first.id)
  expect(jobs.list().filter((j) => j.kind === 'remove')).toHaveLength(2)
  release()
  await vi.waitFor(() => expect(jobs.busy()).toBe(false))
  // Finished, it no longer covers anything: the same removal is a new job.
  expect(jobs.add({ kind: 'remove', title: 'r4', targets: ['skill:a'], steps: step() }).id).not.toBe(first.id)
})

test('queue: an acceptance with any text other than the sha256 shown is denied, and the command never gets it (R5)', async () => {
  const jobs = createJobs({ exec: noExec })
  const answers: (string | undefined)[] = []
  const j = jobs.add({ kind: 'update', title: 'u', targets: ['p'], steps: [{ k: 'header', key: 'p', label: 'P' }, { k: 'fn', label: 'pede', run: async (_l, _j, sha) => (answers.push(sha), sha ? { ok: true } : { approval: { command: 'x', sha256: 'abc' } }) }] })
  await vi.waitFor(() => expect(jobs.list().find((x) => x.id === j.id)!.state).toBe('waiting'))
  expect(jobs.answer(j.id, 'outro')).toBe(true)
  await vi.waitFor(() => expect(jobs.list().find((x) => x.id === j.id)!.state).toBe('error'))
  expect(answers).toEqual([undefined])
  expect(jobs.list().find((x) => x.id === j.id)!.log.join('\n')).toContain('Approval with a different code: denied.')
})

test('queue: cancelling while waiting for approval leaves the job cancelled', async () => {
  const jobs = createJobs({ exec: noExec })
  const j = jobs.add({ kind: 'update', title: 'u', steps: [{ k: 'fn', label: 'pede', run: async () => ({ approval: { command: 'x', sha256: 'abc' } }) }] })
  await new Promise((res) => setTimeout(res, 30))
  expect(jobs.list().find((x) => x.id === j.id)!.state).toBe('waiting')
  expect(jobs.cancel(j.id)).toBe(true)
  await new Promise((res) => setTimeout(res, 30))
  expect(jobs.list().find((x) => x.id === j.id)!.state).toBe('canceled')
})

test('actions: a step with a password becomes "copy and run"; plan in English', () => {
  expect(toJobStep({ type: 'shell', cmd: 'sudo apt-get install -y git' }).k).toBe('copy')
  expect(toJobStep({ type: 'shell', cmd: 'claude plugin install a@b' }).k).toBe('shell')
  expect(toJobStep({ type: 'msg', text: 'oi' }).k).toBe('note')
  const ctx = ctxFor(tmp())
  const ops = createOps({ ctx, claude: {} as never, exec: noExec, trash: async () => true, registry: { unmark() {} } })
  const index = indexCatalog(cat)
  const pt = ops.installPlan(['comfyui'], cat, index, { lang: 'pt', pc: null })
  const en = ops.installPlan(['comfyui'], cat, index, { lang: 'en', pc: null })
  const note = (p: typeof pt) => p.steps.find((s) => s.k === 'note')?.text || ''
  expect(pt.steps.some((s) => s.k === 'header' && s.itemId === 'comfyui')).toBe(true)
  expect(note(pt)).not.toBe(note(en))
  expect(note(en)).toMatch(/page|Download/i)
  const repo = ops.installPlan(['open-webui'], cat, index, { lang: 'pt', pc: null })
  expect(repo.steps.filter((s) => s.cwd).every((s) => s.cwd!.startsWith(ctx.base)), 'pastas com o separador do sistema').toBe(true)
})

test('PATH: includes the common folders and finds programs', () => {
  const p = buildPath({ os: 'linux', home: '/h', env: { PATH: '/x' }, loginPath: '/login' })
  expect(p.startsWith('/login:/x')).toBe(true)
  expect(p).toContain('/h/.local/bin')
  expect(which('definitivamente-nao-existe-xyz', { os: 'linux', path: p })).toBeNull()
  // The separator and the slashes are those of the requested system, even when simulating another (CI runs on all three).
  const w = buildPath({ os: 'win', home: 'C:\\h', env: { Path: 'C:\\x' }, loginPath: null })
  expect(w.startsWith('C:\\x;')).toBe(true)
  expect(w.split(';')).toContain('C:\\h\\.local\\bin')
  // Finding a real program depends on this computer's disk.
  if (process.platform === 'win32') expect(which('cmd', { os: 'win', path: join(process.env.SystemRoot || 'C:\\Windows', 'System32') })).toBeTruthy()
  else expect(which('sh', { os: 'linux', path: '/bin:/usr/bin' })).toBeTruthy()
})

describe('Claude Code configuration: never lose it and always have a way back (R1, R2, R16)', () => {
  const cfg = { type: 'stdio', command: 'npx', args: ['a@latest'], env: { K: '1' } }
  const readText = (p: string) => readFileSync(p, 'utf8')
  function freshHome() {
    const ctx = ctxFor(tmp())
    mkdirSync(ctx.claudeDir, { recursive: true })
    mkdirSync(join(ctx.data, 'disabled'), { recursive: true })
    return { ctx, claude: createClaude(ctx, noExec) }
  }

  test('unreadable ~/.claude.json: setMcp, removeMcp and editMcp stop with the path and the file stays the same', async () => {
    for (const bad of ['{\n // x\n "mcpServers": {} }', '{"mcpServers":{"m":{}},}', '[]', '']) {
      const { ctx, claude } = freshHome()
      writeFileSync(ctx.claudeJson, bad)
      writeFileSync(ctx.disabledMcp, JSON.stringify({ guardado: cfg }))
      for (const r of [await claude.setMcp('m', false), await claude.setMcp('guardado', true), await claude.removeMcp('m')]) {
        expect(r.ok, bad).toBe(false)
        expect(r.out).toContain(ctx.claudeJson)
      }
      expect(readText(ctx.claudeJson)).toBe(bad)
      expect(JSON.parse(readText(ctx.disabledMcp))).toEqual({ guardado: cfg })
      expect(existsSync(ctx.claudeJson + '.sa-bak')).toBe(false)
    }
  })

  test('unreadable settings.json: setPlugin stops with the path; a read error that is not a missing file too', async () => {
    const { ctx, claude } = freshHome()
    const bad = '{ "enabledPlugins": {}, // x\n}'
    writeFileSync(ctx.settingsJson, bad)
    const r = await claude.setPlugin('a@b', false)
    expect(r.ok).toBe(false)
    expect(r.out).toContain(ctx.settingsJson)
    expect(readText(ctx.settingsJson)).toBe(bad)
    rmSync(ctx.settingsJson)
    mkdirSync(ctx.settingsJson)
    expect((await claude.setPlugin('a@b', false)).out).toContain(ctx.settingsJson)
    expect(existsSync(ctx.settingsJson)).toBe(true)
  })

  test('unreadable disabled/mcp.json: disabling does not write the configuration over it and the connector stays enabled', async () => {
    const { ctx, claude } = freshHome()
    writeFileSync(ctx.claudeJson, JSON.stringify({ mcpServers: { m: cfg } }))
    const bad = '{ "supabase": {}, }'
    writeFileSync(ctx.disabledMcp, bad)
    for (const r of [await claude.setMcp('m', false), await claude.removeMcp('m', { stored: true })]) {
      expect(r.ok).toBe(false)
      expect(r.out).toContain(ctx.disabledMcp)
    }
    expect(readText(ctx.disabledMcp)).toBe(bad)
    expect(JSON.parse(readText(ctx.claudeJson)).mcpServers.m).toEqual(cfg)
  })

  test('JSON with a BOM is read and rewritten', async () => {
    const { ctx, claude } = freshHome()
    writeFileSync(ctx.claudeJson, '﻿' + JSON.stringify({ outro: 1, mcpServers: { m: cfg } }))
    expect((await claude.setMcp('m', false)).ok).toBe(true)
    expect(JSON.parse(readText(ctx.claudeJson)).outro).toBe(1)
    expect(JSON.parse(readText(ctx.disabledMcp)).m).toEqual(cfg)
  })

  test('.sa-bak: the content from before, only one per operation; the next operation replaces the copy; a new file has no copy', async () => {
    const { ctx, claude } = freshHome()
    const original = JSON.stringify({ outro: 1, mcpServers: { a: cfg, b: cfg } })
    writeFileSync(ctx.claudeJson, original)
    writeFileSync(ctx.settingsJson, '{"enabledPlugins":{}}')
    await inOperation(async () => {
      await claude.setMcp('a', false)
      await claude.setMcp('b', false)
      await claude.setPlugin('p@m', true)
    })
    expect(readText(ctx.claudeJson + '.sa-bak')).toBe(original)
    expect(readText(ctx.settingsJson + '.sa-bak')).toBe('{"enabledPlugins":{}}')
    const middle = readText(ctx.claudeJson)
    await inOperation(() => claude.setMcp('a', true))
    expect(readText(ctx.claudeJson + '.sa-bak')).toBe(middle)
    // Without existing before, there is nothing to copy.
    const fresh = freshHome()
    await fresh.claude.setPlugin('p@m', true)
    expect(existsSync(fresh.ctx.settingsJson)).toBe(true)
    expect(existsSync(fresh.ctx.settingsJson + '.sa-bak')).toBe(false)
  })

  test.skipIf(process.platform === 'win32')('the rewritten file and the copy keep the mode; the stored configuration of a connector starts as 600', async () => {
    const { ctx, claude } = freshHome()
    writeFileSync(ctx.claudeJson, JSON.stringify({ mcpServers: { m: cfg } }))
    chmodSync(ctx.claudeJson, 0o640)
    await claude.setMcp('m', false)
    expect(statSync(ctx.claudeJson).mode & 0o777).toBe(0o640)
    expect(statSync(ctx.claudeJson + '.sa-bak').mode & 0o777).toBe(0o640)
    expect(statSync(ctx.disabledMcp).mode & 0o777).toBe(0o600)
  })
})

describe('queue: cancel and time limits (R10, R11)', () => {
  const LONG = 'setTimeout(() => {}, 60000)'
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
  const until = async (cond: () => boolean, ms = 8000) => {
    const end = Date.now() + ms
    while (!cond() && Date.now() < end) await wait(20)
    return cond()
  }

  test('cancel kills only the processes the job\'s steps opened (exec and fn); what was opened outside the queue goes on', async () => {
    const exec = createExec({ os: currentOS(process.platform), env: process.env, home: tmp() })
    const outside = exec.run(process.execPath, ['-e', LONG])
    const jobs = createJobs({ exec })
    try {
      // exec step.
      const a = jobs.add({ kind: 'update', title: 'a', steps: [{ k: 'exec', file: process.execPath, args: ['-e', LONG] }] })
      expect(await until(() => jobs.list().find((j) => j.id === a.id)!.state === 'running')).toBe(true)
      await wait(300)
      expect(jobs.cancel(a.id)).toBe(true)
      // If the step's process had not died, the queue would be stuck for 60 s.
      expect(await until(() => !jobs.busy())).toBe(true)
      // fn step, which opens the process through the agent's common executor.
      let started = false
      const b = jobs.add({
        kind: 'update',
        title: 'b',
        steps: [{ k: 'fn', label: 'fn', run: async () => ((started = true), { ok: (await exec.run(process.execPath, ['-e', LONG])).code === 0 }) }],
      })
      expect(await until(() => started)).toBe(true)
      await wait(300)
      expect(jobs.cancel(b.id)).toBe(true)
      expect(await until(() => !jobs.busy())).toBe(true)
      expect(jobs.list().find((j) => j.id === b.id)!.state).toBe('canceled')
      // The process opened outside the queue (like the scan's) is still alive.
      expect(await Promise.race([outside.then(() => 'morreu'), wait(500).then(() => 'vivo')])).toBe('vivo')
    } finally {
      exec.killAll()
      await outside
    }
  })

  test('cancelling a removal kills the trash program, leaves the folder where it was and frees the queue at once (R13)', async () => {
    const home = tmp()
    const ctx = ctxFor(home)
    const exec = createExec({ os: currentOS(process.platform), env: process.env, home })
    // The Windows trash through the agent's executor, as in start.ts; here PowerShell is a program that never ends.
    let trashStarted = false
    const system = createSystem({
      os: 'win',
      env: {},
      home,
      ownTrash: join(home, 'trash'),
      trashRun: (_cmd, _args, input) => ((trashStarted = true), exec.run(process.execPath, ['-e', LONG], { input }).then((r) => ({ status: r.code, stdout: r.out }))),
    })
    const ops = createOps({ ctx, claude: {} as never, exec, trash: (p, signal) => system.trash(p, signal), registry: { unmark() {} } })
    const folder = join(home, 'SpecialistAgent', 'comfyui')
    mkdirSync(folder, { recursive: true })
    const jobs = createJobs({ exec })
    try {
      const e = { key: 'folder:comfyui', source: 'folder', id: 'comfyui', itemId: 'comfyui', name: 'ComfyUI', path: folder } as Entry
      const j = jobs.add({ kind: 'remove', title: 'r', targets: [e.key], steps: ops.removeSteps(e, { lang: 'pt' }) })
      expect(await until(() => trashStarted)).toBe(true)
      await wait(300)
      expect(jobs.cancel(j.id)).toBe(true)
      expect(await until(() => !jobs.busy(), 5000)).toBe(true)
      expect(jobs.list().find((x) => x.id === j.id)!.state).toBe('canceled')
      // Neither the system trash nor the app's own folder: the folder stays where it was.
      expect(existsSync(folder)).toBe(true)
      expect(existsSync(join(home, 'trash'))).toBe(false)
      expect(existsSync(join(home, 'SpecialistAgent', '.sa-trash'))).toBe(false)
    } finally {
      exec.killAll()
    }
  })

  describe('limits of the exec and shell steps (fake clock)', () => {
    afterEach(() => vi.useRealTimers())

    /** An executor whose process only ends when the agent kills it, and that speaks when the test says so. */
    function stuckExec() {
      const killed: string[] = []
      const release: (() => void)[] = []
      const speakers: ((text: string) => void)[] = []
      const runs = (_a: unknown, ...rest: unknown[]) => {
        const options = rest.at(-1) as { onData?: (t: string) => void } | undefined
        return new Promise<{ code: number | null; out: string; err: string }>((end) => {
          if (options?.onData) speakers.push(options.onData)
          release.push(() => end({ code: null, out: '', err: '' }))
        })
      }
      const exec: ExecLike = {
        ...noExec,
        tool: runs as ExecLike['tool'],
        shell: runs as ExecLike['shell'],
        withGroup: (_g, fn) => fn(),
        killGroup: (g) => {
          killed.push(g)
          release.splice(0).forEach((f) => f())
        },
      }
      return { exec, killed, speakers }
    }
    const MIN = 60_000
    const run = async (step: Record<string, unknown>) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      const stuck = stuckExec()
      const jobs = createJobs({ exec: stuck.exec })
      const j = jobs.add({ kind: 'install', title: 't', steps: [{ k: 'header', itemId: 'a', label: 'A' }, { k: 'shell', cmd: 'espera', ...step } as never] })
      await vi.advanceTimersByTimeAsync(1)
      await vi.advanceTimersByTimeAsync(1)
      const job = () => jobs.list().find((x) => x.id === j.id)!
      return { ...stuck, job, advance: (ms: number) => vi.advanceTimersByTimeAsync(ms) }
    }

    test('15 minutes without any output: the step dies, becomes error and the log cites the limit', async () => {
      const t = await run({})
      await t.advance(15 * MIN - 1000)
      expect(t.job().state).toBe('running')
      expect(t.killed).toEqual([])
      await t.advance(1000)
      expect(t.killed).toEqual([t.job().id])
      expect(t.job().state).toBe('error')
      expect(t.job().steps[1]!.state).toBe('error')
      expect(t.job().log.some((l) => l.startsWith('!') && /15 min/.test(l))).toBe(true)
    })

    test('with output from time to time the step lives up to 2 hours, and then dies with the line in the log', async () => {
      const t = await run({})
      for (let i = 0; i < 11; i++) {
        await t.advance(10 * MIN)
        t.speakers.forEach((speak) => speak('ainda trabalhando\n'))
      }
      expect(t.job().state).toBe('running')
      await t.advance(10 * MIN)
      expect(t.job().state).toBe('error')
      expect(t.killed).toHaveLength(1)
      expect(t.job().log.some((l) => l.startsWith('!') && /2 h/.test(l))).toBe(true)
    })

    test('the step\'s own timeout counts instead of both limits', async () => {
      const short = await run({ timeout: 5000 })
      await short.advance(4000)
      expect(short.job().state).toBe('running')
      await short.advance(1000)
      expect(short.job().state).toBe('error')
      expect(short.job().log.some((l) => l.startsWith('!') && /5 s/.test(l))).toBe(true)
      vi.useRealTimers()
      // Longer than 15 minutes: the silence limit does not apply.
      const long = await run({ timeout: 3 * 60 * MIN })
      await long.advance(2 * 60 * MIN + 30 * MIN)
      expect(long.job().state).toBe('running')
      await long.advance(30 * MIN)
      expect(long.job().state).toBe('error')
      expect(long.job().log.some((l) => l.startsWith('!') && /3 h/.test(l))).toBe(true)
    })
  })
})

describe('issue 127: Windows shell, stubborn process and approval without an answer', () => {
  test('unsafeInCmd marks & | % " ^ < > ! and line breaks, and lets the common argument through', () => {
    for (const a of ['{"u":"x"}', 'a&echo PWN', 'a|b', '%PATH%', 'a^b', 'a<b', 'a>b', 'a!b', 'a\nb']) expect(unsafeInCmd(a)).toBe(true)
    for (const a of ['--version', 'mcp', 'a b', 'x(y)', 'k=v,w;z', '-s', 'user']) expect(unsafeInCmd(a)).toBe(false)
  })

  // The .cmd only really exists on Windows (on Linux the path built with a backslash does not exist).
  test.skipIf(process.platform !== 'win32')('.cmd shim without a script: an argument with & | % " does not go to cmd.exe, the safe one runs', async () => {
    const dir = tmp()
    writeFileSync(join(dir, 'claude.cmd'), '@echo off\r\necho oi\r\n')
    const exec = createExec({ os: 'win', env: process.env, home: dir, path: dir })
    for (const arg of ['{"u":"https://x?a=1&b=2"}', 'a|b', '%PATH%', 'a^b', 'a&echo PWN']) {
      const r = await exec.tool('claude', ['mcp', 'add-json', arg])
      expect(r.missing).toBe(true)
      expect(r.err).toMatch(/inseguro/)
    }
    for (const arg of ['--version', 'a b', 'x(y)', 'k=v,w;z']) {
      const r = await exec.tool('claude', [arg])
      expect(r.missing).toBeFalsy()
      expect(r.out).toMatch(/oi/)
    }
  })

  // Grandchild that holds the output: on Windows only with a bash-like shell (Git Bash); without bash the test does not apply.
  // The System32 bash.exe is only the WSL shortcut: with no distribution installed it exists and exits with an error.
  const bash = () => createExec({ os: currentOS(process.platform), env: process.env, home: tmp(), graceMs: 200 })
  const withBash = bash().has('bash') && spawnSync('bash', ['-c', 'echo ok'], { encoding: 'utf8', timeout: 20000, windowsHide: true }).stdout?.trim() === 'ok'

  test.skipIf(!withBash)('the step ends when the process exits but a grandchild holds the output open', async () => {
    const exec = bash()
    const t0 = Date.now()
    const r = await exec.run('bash', ['-c', '(sleep 4) & echo PAI'])
    expect(r.code).toBe(0)
    expect(r.out).toMatch(/PAI/)
    expect(Date.now() - t0).toBeLessThan(3000)
  })

  test.skipIf(!withBash)('the grandchild that speaks after the end does not reach onData (nor rearms the clock)', async () => {
    const exec = bash()
    const seen: string[] = []
    const r = await exec.run('bash', ['-c', '(sleep 1; echo NETO-FALOU; sleep 1) & echo PAI'], { onData: (t) => seen.push(t) })
    expect(r.code).toBe(0)
    const before = seen.join('')
    await new Promise((res) => setTimeout(res, 1500))
    expect(before).toMatch(/PAI/)
    expect(seen.join('')).toBe(before)
    expect(seen.join('')).not.toMatch(/NETO-FALOU/)
  })

  test.skipIf(process.platform === 'win32')('a process that ignores SIGTERM gets SIGKILL when the time runs out', async () => {
    const exec = createExec({ os: currentOS(process.platform), env: process.env, home: tmp(), graceMs: 200 })
    const t0 = Date.now()
    // The limit is loose so node has already installed the SIGTERM handler (slow CI).
    const r = await exec.run(process.execPath, ['-e', "process.on('SIGTERM',()=>{});setTimeout(()=>{},60000)"], { timeout: 1500 })
    expect(r.signal).toBe('SIGKILL')
    expect(Date.now() - t0).toBeLessThan(6000)
  })

  describe('approval (fake clock)', () => {
    afterEach(() => vi.useRealTimers())
    const asksApproval = async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      const jobs = createJobs({ exec: noExec })
      const j = jobs.add({ kind: 'install', title: 't', steps: [{ k: 'fn', label: 'x', run: async () => ({ approval: { kind: 'x' } as never }) }] })
      for (let i = 0; i < 4; i++) await new Promise((r) => setImmediate(r))
      await vi.advanceTimersByTimeAsync(1)
      return { jobs, job: () => jobs.list().find((x) => x.id === j.id)! }
    }

    test('without an answer in 30 minutes the job is denied and the queue moves on', async () => {
      const { jobs, job } = await asksApproval()
      expect(job().state).toBe('waiting')
      await vi.advanceTimersByTimeAsync(APPROVAL_MS - 1000)
      expect(job().state).toBe('waiting')
      await vi.advanceTimersByTimeAsync(1000)
      expect(job().state).toBe('error')
      expect(jobs.busy()).toBe(false)
    })

    test('denyApprovals (last window closed) denies right away', async () => {
      const { jobs, job } = await asksApproval()
      jobs.denyApprovals()
      await vi.advanceTimersByTimeAsync(1)
      expect(job().state).toBe('error')
      expect(jobs.busy()).toBe(false)
      expect(job().log.join('')).toMatch(/Nenhuma janela/)
    })
  })
})
