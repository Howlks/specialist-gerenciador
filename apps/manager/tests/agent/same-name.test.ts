// Two Claude Code connectors with the same name, one of them turned off (install-update-toggle-remove.md R11): no stored
// configuration is ever replaced or lost, and each row of Installed acts on its own. Through the real controller and rpc.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createClaude } from '../../src/agent/claude'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { Entry, Lang, ScanState } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

beforeEach(() => vi.stubEnv('SA_NO_NET', '1'))
afterEach(() => vi.unstubAllEnvs())

type Config = Record<string, unknown>
const conn = (name: string): Config => ({ type: 'http', url: `https://${name}.example.com/mcp`, headers: { Authorization: `Bearer ${name}-mark` } })
const [A, B, C] = [conn('first'), conn('second'), conn('third')]
const STORE = 'mcp:docs@~/.specialist-agent/disabled/mcp.json'
const SECOND = /^mcp:docs@~\/\.specialist-agent\/disabled\/mcp\.json#[0-9a-f]{8}$/

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'))
const put = (f: string, v: unknown) => {
  mkdirSync(join(f, '..'), { recursive: true })
  writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v))
}
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))

/** `command: false` is a computer without `claude`. `before` runs when the command is called; its answer replaces the command's. */
function setup({ command = true, lang = 'en' as Lang } = {}) {
  const home = tempFolder('sa-same-name-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  mkdirSync(ctx.data, { recursive: true })
  mkdirSync(join(home, '.claude'), { recursive: true })
  const hook: { before?: (args: string[]) => unknown } = {}
  const calls: string[][] = []
  const trashed: string[] = []
  const live = (servers?: Record<string, Config>): Record<string, Config> => {
    if (servers) put(ctx.claudeJson, { other: 1, mcpServers: servers })
    return existsSync(ctx.claudeJson) ? json(ctx.claudeJson).mcpServers : {}
  }
  // What `claude mcp` does to the file: remove deletes the entry, add-json refuses a name that exists.
  const claude = async (args: string[]) => {
    const done = (out: string) => ({ ok: true, code: 0, out, err: '' })
    if (args[0] !== 'mcp') return done('')
    calls.push(args)
    const answer = await hook.before?.(args)
    if (answer) return answer
    const servers = live()
    if (args[1] === 'remove') {
      delete servers[args[2]!]
      live(servers)
      return done('removed')
    }
    const [name, text] = args.slice(-2) as [string, string]
    if (servers[name]) return { ok: false, code: 1, out: '', err: `MCP server ${name} already exists in user config` }
    live({ ...servers, [name]: JSON.parse(text) })
    return done('added')
  }
  const run = async (_c: string, args: string[] = []) => (command ? claude(args) : { ok: false, missing: true, code: 1, out: '', err: '' })
  const exec = { path: '', has: () => command, which: () => (command ? '/x/claude' : null), setPath: () => undefined, run, tool: run, killAll: () => undefined }
  const [settings, registry] = [createSettings(ctx), createRegistry(ctx)]
  const c = createController({ ctx, here: home, settings, registry, lang: () => lang, version: '1.0.0', emit: () => undefined, fetch: async () => Promise.reject(new Error('x')), openUrl: () => undefined, trash: async (p) => (trashed.push(p), '/t'), exec: exec as never })
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => ({}) }, account: { get: () => ({}), webSent: vi.fn() }, system: {}, autoLang: () => lang } as never)
  const call = (m: string, x: unknown[] = []) => rpc.call(m, x, { languages: [], confirmed: true }) as Promise<never>
  const entries = async (source = 'mcp'): Promise<Entry[]> => ((await call('scan')) as ScanState).entries.filter((e) => e.source === source)
  const act = async (method: 'toggle' | 'remove', key: string, ...rest: unknown[]) => {
    const { id } = (await call(method, [key, ...rest])) as { id: string }
    const job = () => c.jobs.list().find((x) => x.id === id) as unknown as { state: string; log: string[] }
    await vi.waitFor(() => expect(['done', 'error', 'manual']).toContain(job()?.state), { timeout: 15000 })
    return { ok: job().state === 'done', log: job().log.join('\n') }
  }
  /** The url of every configuration in any file of the home folder, except the copies kept before a rewrite. */
  const kept = (x: Config) => walk(home).filter((f) => !f.endsWith('.sa-bak') && readFileSync(f, 'utf8').includes(x.url as string)).length
  return { ctx, hook, calls, trashed, live, entries, act, kept, direct: createClaude(ctx, exec as never) }
}
const shown = (list: Entry[]) => list.map((e) => [e.key.replace(/#.*/, '#'), e.enabled, e.description])

describe.each([true, false])('with the claude command: %s', (command) => {
  test('turning off a second and a third one with the same name keeps every configuration, and each comes back whole', async () => {
    const s = setup({ command })
    for (const x of [A, B, C]) {
      s.live({ docs: x })
      await s.entries()
      expect((await s.act('toggle', 'mcp:docs', false)).ok).toBe(true)
      expect(s.live()).toEqual({})
    }
    expect([A, B, C].map(s.kept)).toEqual([1, 1, 1])
    const list = await s.entries()
    expect(shown(list)).toEqual([
      ['mcp:docs', false, A.url],
      [STORE + '#', false, B.url],
      [STORE + '#', false, C.url],
    ])
    expect(new Set(list.map((e) => e.key)).size).toBe(3)
    // The one that was clicked comes back, exactly as it was, and the others stay stored.
    expect((await s.act('toggle', list[2]!.key, true)).ok).toBe(true)
    expect(s.live()).toEqual({ docs: C })
    expect([A, B, C].map(s.kept)).toEqual([1, 1, 1])
    expect(shown(await s.entries())).toEqual([
      ['mcp:docs', true, C.url],
      [STORE, false, A.url],
      [STORE + '#', false, B.url],
    ])
  })

  test('the same configuration turned off again is stored once', async () => {
    const s = setup({ command })
    put(s.ctx.disabledMcp, { docs: A })
    // Another order of the keys is still the same configuration.
    s.live({ docs: Object.fromEntries(Object.entries(A).reverse()) })
    await s.entries()
    expect((await s.act('toggle', 'mcp:docs', false)).ok).toBe(true)
    expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
  })

  test('turning on is refused while another with the name is on, before the claude command, in both languages', async () => {
    for (const [lang, text] of [['en', 'A connector named docs is already on.'], ['pt', 'Já existe um conector ligado com o nome docs.']] as const) {
      const s = setup({ command, lang })
      put(s.ctx.disabledMcp, { docs: A })
      s.live({ docs: B })
      expect(shown(await s.entries())).toEqual([['mcp:docs', true, B.url], [STORE, false, A.url]])
      const r = await s.act('toggle', STORE, true)
      expect(r.ok).toBe(false)
      expect(r.log).toContain(text)
      expect(s.calls).toEqual([])
      expect(s.live()).toEqual({ docs: B })
      expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
    }
  })

  test('removing acts on the row that was clicked, and the others stay', async () => {
    const s = setup({ command })
    put(s.ctx.disabledMcp, { docs: A, 'docs__same-name-aaaaaaaa': B })
    s.live({ docs: C })
    const second = (await s.entries()).find((e) => SECOND.test(e.key))!
    expect((await s.act('remove', second.key)).ok).toBe(true)
    expect([A, B, C].map(s.kept)).toEqual([1, 0, 1])
    expect(s.calls).toEqual([])
    expect((await s.act('remove', 'mcp:docs')).ok).toBe(true)
    expect(s.live()).toEqual({})
    expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
    expect((await s.act('remove', 'mcp:docs')).ok).toBe(true)
    expect(json(s.ctx.disabledMcp)).toEqual({})
  })

  test('two changes at once: each waits for the other, and nothing is lost', async () => {
    const s = setup({ command })
    s.live({ docs: A, other: B })
    put(s.ctx.disabledMcp, { docs: C })
    const r = await Promise.all([s.direct.setMcp('docs', false), s.direct.setMcp('other', false), s.direct.setMcp('docs', true), s.direct.setMcp('docs', true)])
    expect(r.map((x) => x.ok)).toEqual([true, true, true, false])
    expect(s.live()).toEqual({ docs: C })
    expect([A, B, C].map(s.kept)).toEqual([1, 1, 1])
  })
})

describe('a failure between the store and the file', () => {
  const failed = { ok: false, code: 1, out: '', err: 'error' }

  test('the store is written before the connector leaves, and a command that fails undoes only its own copy', async () => {
    const s = setup()
    put(s.ctx.disabledMcp, { docs: A, other: C })
    s.live({ docs: B })
    let seen = 0
    s.hook.before = () => {
      seen = Object.keys(json(s.ctx.disabledMcp)).length
      return failed
    }
    expect((await s.direct.setMcp('docs', false)).ok).toBe(false)
    expect(seen).toBe(3)
    expect(s.live()).toEqual({ docs: B })
    expect(json(s.ctx.disabledMcp)).toEqual({ docs: A, other: C })
  })

  test('a command that ends in an error or an exception after the connector left keeps the stored copy', async () => {
    for (const thrown of [false, true]) {
      const s = setup()
      s.live({ docs: B })
      s.hook.before = () => {
        s.live({})
        if (thrown) throw new Error('killed')
        return failed
      }
      const r = await s.direct.setMcp('docs', false).catch(() => ({ ok: false }))
      expect(r.ok).toBe(false)
      expect(json(s.ctx.disabledMcp)).toEqual({ docs: B })
      // The one after it still runs.
      delete s.hook.before
      expect((await s.direct.setMcp('docs', true)).ok).toBe(true)
      expect(s.live()).toEqual({ docs: B })
    }
  })

  test('a file that became unreadable midway keeps the stored copy', async () => {
    const s = setup()
    s.live({ docs: B })
    s.hook.before = () => {
      writeFileSync(s.ctx.claudeJson, '{ broken')
      return failed
    }
    expect((await s.direct.setMcp('docs', false)).ok).toBe(false)
    expect(json(s.ctx.disabledMcp)).toEqual({ docs: B })
  })

  test('turning on: the stored one stays when the command fails, or says it worked and the file does not have it', async () => {
    const s = setup()
    put(s.ctx.disabledMcp, { docs: A })
    s.live({})
    for (const answer of [failed, { ok: true, code: 0, out: 'added', err: '' }]) {
      s.hook.before = () => answer
      expect((await s.direct.setMcp('docs', true)).ok).toBe(false)
      expect(json(s.ctx.disabledMcp)).toEqual({ docs: A })
    }
  })
})

test('an older version and this one share the store without losing anything', async () => {
  const s = setup()
  // Written by an older version: read as it always was.
  put(s.ctx.disabledMcp, { docs: A, plain: C })
  expect(shown(await s.entries())).toEqual([['mcp:docs', false, A.url], ['mcp:plain', false, C.url]])
  s.live({ docs: B })
  await s.entries()
  expect((await s.act('toggle', 'mcp:docs', false)).ok).toBe(true)
  // 3.66.0 shows every key as a connector and turns it on with that name, so each one must be a name Claude Code accepts.
  const store = json(s.ctx.disabledMcp)
  expect(Object.values(store)).toEqual([A, C, B])
  for (const name of Object.keys(store)) expect(name).toMatch(/^[\w-]+$/)
  // It writes the whole object back without the one it turned on.
  delete store.docs
  put(s.ctx.disabledMcp, store)
  s.live({ docs: A })
  expect(shown(await s.entries())).toEqual([['mcp:docs', true, A.url], ['mcp:plain', false, C.url], [STORE + '#', false, B.url]])
  if (process.platform !== 'win32') {
    expect((await s.direct.setMcp('docs', false)).ok).toBe(true)
    expect(statSync(s.ctx.disabledMcp).mode & 0o777).toBe(0o600)
  }
})

test('a skill turned off and another put there with its name: two rows, and each acts on its own folder', async () => {
  for (const [lang, text] of [['en', 'There is already another skill docs in'], ['pt', 'Já existe outra skill docs em']] as const) {
    const s = setup({ lang })
    const [on, off] = [join(s.ctx.skillsDir, 'docs'), join(s.ctx.disabledSkills, 'docs')]
    put(join(on, 'SKILL.md'), '---\nname: docs\ndescription: live\n---\n')
    put(join(off, 'SKILL.md'), '---\nname: docs\ndescription: kept\n---\n')
    const key = 'skill:docs@~/.specialist-agent/disabled/skills/docs'
    expect(shown(await s.entries('skill'))).toEqual([['skill:docs', true, 'live'], [key, false, 'kept']])
    // Neither side goes over the other.
    for (const r of [await s.act('toggle', 'skill:docs', false), await s.act('toggle', key, true)]) {
      expect(r.ok).toBe(false)
      expect(r.log).toContain(text)
    }
    expect([on, off].map((d) => readFileSync(join(d, 'SKILL.md'), 'utf8').includes(d === on ? 'live' : 'kept'))).toEqual([true, true])
    expect((await s.act('remove', key)).ok).toBe(true)
    expect(s.trashed).toEqual([off])
  }
})
