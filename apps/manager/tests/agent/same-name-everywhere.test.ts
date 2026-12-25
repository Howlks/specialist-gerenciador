// The same name twice, for every AI and kind (manage-cursor-and-codex.md R1, R3, R8): what the window shows is what a switch
// or a removal moves, the other one stays byte for byte, and what cannot be done says why and changes nothing.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { type Mark, MARKS, PLACES } from '@specialist-agent/core/test/same-name-places'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { Entry, ScanState } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

beforeEach(() => vi.stubEnv('SA_NO_NET', '1'))
afterEach(() => vi.unstubAllEnvs())

const write = (file: string, text: string) => (mkdirSync(dirname(file), { recursive: true }), writeFileSync(file, text))
const walk = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)])) : [])

function agent({ ai, kind, places }: (typeof PLACES)[number]) {
  const home = tempFolder('sa-every-name-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  mkdirSync(ctx.data, { recursive: true })
  mkdirSync(join(home, '.claude'), { recursive: true })
  const miss = async () => ({ ok: false, missing: true, code: null, out: '', err: '' })
  const exec = { path: '', has: () => false, which: () => null, setPath: () => undefined, run: miss, tool: miss, killAll: () => undefined }
  const settings = createSettings(ctx)
  const registry = createRegistry(ctx)
  let thrown = 0
  const trash = async (path: string) => {
    const to = join(home, 'trash', String(++thrown))
    mkdirSync(dirname(to), { recursive: true })
    renameSync(path, to)
    return to
  }
  const c = createController({ ctx, here: home, settings, registry, lang: () => 'en', version: '1.0.0', emit: () => undefined, fetch: async () => Promise.reject(new Error('no network in this test')), openUrl: () => undefined, trash, exec: exec as never })
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => ({}) }, account: { get: () => ({}), webSent: vi.fn() }, system: {}, autoLang: () => 'en' } as never)
  const call = <T>(method: string, args: unknown[] = []) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<T>
  return {
    place: (n: number, m: Mark) => write(join(home, places[n]![0]), places[n]![1](m)),
    /** Every file with this one's content, by its path. */
    where: (m: Mark): Record<string, string> =>
      Object.fromEntries(walk(home).filter((f) => !/\.sa-bak|scan|usage|manifest\.json/.test(f.slice(home.length))).map((f) => [f.slice(home.length + 1).replace(/\\/g, '/'), readFileSync(f, 'utf8')] as const).filter(([, text]) => text.includes(`${m}.example.com`))),
    entries: async (): Promise<Entry[]> => (await call<ScanState>('scan')).entries.filter((e) => e.ai === ai && e.source === kind && e.id === 'docs'),
    async run(method: string, ...args: unknown[]): Promise<{ state: string; log: string }> {
      const j = await call<{ id: string } | null>(method, args)
      if (!j) return { state: 'nothing', log: '' }
      const job = () => c.jobs.list().find((x) => x.id === j.id) as unknown as { state: string; log: string[] }
      await vi.waitFor(() => expect(['done', 'error', 'manual']).toContain(job().state), { timeout: 15_000 })
      return { state: job().state, log: job().log.join('\n') }
    },
  }
}

const markOf = (e: Entry) => MARKS.find((m) => e.description?.includes(`${m}.example.com`))!

/** Two of the same name, each way it can happen. */
const HOW = {
  'in two places': async (a: ReturnType<typeof agent>) => (a.place(0, 'first'), a.place(1, 'second')),
  'one off, one on': async (a: ReturnType<typeof agent>) => {
    a.place(0, 'first')
    expect((await a.run('toggle', (await a.entries())[0]!.key, false)).state).toBe('done')
    a.place(0, 'second')
  },
  'both off': async (a: ReturnType<typeof agent>) => {
    await HOW['one off, one on'](a)
    expect((await a.run('toggle', (await a.entries()).find((e) => e.enabled)!.key, false)).state).toBe('done')
  },
}

const CASES = PLACES.flatMap((p) => (Object.keys(HOW) as (keyof typeof HOW)[]).filter((how) => how !== 'in two places' || p.places[1]).map((how) => ({ ...p, how })))

describe.each(CASES)('$ai $kind, $how', (c) => {
  const start = async () => {
    const a = agent(c)
    await HOW[c.how](a)
    return a
  }

  test('both show, each with its own key and text', async () => {
    const list = await (await start()).entries()
    expect(list.map(markOf).sort()).toEqual(MARKS)
    expect(new Set(list.map((e) => e.key)).size).toBe(2)
    expect(list.map((e) => e.enabled).sort()).toEqual({ 'in two places': [true, true], 'one off, one on': [false, true], 'both off': [false, false] }[c.how])
  })

  test.each(MARKS)('the switch of the %s one moves that one only, and back to where it was', async (m) => {
    const a = await start()
    const other = MARKS.find((x) => x !== m)!
    const of = async () => (await a.entries()).find((e) => markOf(e) === m)!
    const e = await of()
    const before = { mine: a.where(m), other: a.where(other) }
    const r = await a.run('toggle', e.key, !e.enabled)
    expect(a.where(other)).toEqual(before.other)
    if (!e.enabled && c.how === 'both off') {
      // They share an id in the library: the one that was picked comes back, whichever was kept last.
      expect(r.state, r.log).toBe('done')
      expect((await a.entries()).map((x) => [markOf(x), x.enabled]).sort()).toEqual(MARKS.map((x) => [x, x === m]).sort())
      return
    }
    if (!e.enabled) {
      // Its place is taken: it says so and stays kept.
      expect(r.state).toBe('error')
      expect(r.log).toMatch(/^! /m)
      expect(a.where(m)).toEqual(before.mine)
      return
    }
    expect(r.state).toBe('done')
    expect((await of()).enabled).toBe(false)
    if (c.how !== 'in two places') return
    expect(await a.run('toggle', (await of()).key, true)).toMatchObject({ state: 'done' })
    expect(Object.keys(a.where(m))).toEqual(Object.keys(before.mine))
    expect(a.where(other)).toEqual(before.other)
    expect((await a.entries()).every((x) => x.enabled)).toBe(true)
  })

  test.each(MARKS)('removing the %s one takes that one only, with its copy kept', async (m) => {
    const a = await start()
    const other = MARKS.find((x) => x !== m)!
    const e = (await a.entries()).find((x) => markOf(x) === m)!
    const before = a.where(other)
    const r = await a.run('remove', e.key)
    // What is kept in the library is put back first, then removed.
    expect(r.state).toBe(e.enabled ? 'done' : 'nothing')
    expect(a.where(other)).toEqual(before)
    expect(Object.keys(a.where(m))).toHaveLength(1)
    expect((await a.entries()).map(markOf)).toEqual(e.enabled ? [other] : expect.arrayContaining(MARKS))
  })
})