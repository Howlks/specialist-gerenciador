// Two connectors of the same name in one AI (manage-cursor-and-codex.md R1, core/team-policy.md R21): in two files the AI reads,
// one kept in the library and one put in the file again, or two kept. Each one is an entry, and what the person saw is
// what moves. The real controller and job queue over a fake home; nothing is installed and no program runs.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { readRemovals } from '@specialist-agent/core/node/removals'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { Entry, ScanState } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

// Every switch and removal of these tests says what it judged.
vi.mock('specialist-context', async (original) => (await import('@specialist-agent/core/test/only-judged')).onlyJudged(original))

beforeEach(() => vi.stubEnv('SA_NO_NET', '1'))
afterEach(() => vi.unstubAllEnvs())

const put = (file: string, value: unknown) => (mkdirSync(dirname(file), { recursive: true }), writeFileSync(file, JSON.stringify(value, null, 2)))
const FORBIDDEN = { version: 1, forbidden: { items: ['godot-mcp'] } }
const URL = 'https://example.com/mcp'
const RUN = 'npx -y @coding-solo/godot-mcp'
/** What a kept one shows: the library's description, which carries no path nor argument that could be a secret. */
const KEPT = { url: 'https://example.com', run: 'npx @coding-solo/godot-mcp' }

function agent(files: Record<string, unknown>) {
  const home = tempFolder('sa-same-name-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  mkdirSync(ctx.data, { recursive: true })
  mkdirSync(join(home, '.claude'), { recursive: true })
  for (const [file, value] of Object.entries(files)) put(join(home, file), value)
  const settings = createSettings(ctx)
  const registry = createRegistry(ctx)
  const exec = { path: '', has: () => false, which: () => null, setPath: () => undefined, run: async () => ({ code: 1, out: '', err: '' }), tool: async () => ({ code: null, out: '', err: '', missing: true }), killAll: () => undefined }
  const c = createController({ ctx, here: home, settings, registry, lang: () => 'en', version: '1.0.0', emit: () => undefined, fetch: async () => Promise.reject(new Error('no network in this test')), openUrl: () => undefined, trash: async () => '/trash/x', exec: exec as never })
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => ({}) }, account: { get: () => ({}), webSent: vi.fn() }, system: {}, autoLang: () => 'en' } as never)
  const call = <T>(method: string, args: unknown[] = []) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<T>
  /** The connectors named `docs`, read again. */
  const docs = async (): Promise<Entry[]> => (await call<ScanState>('scan')).entries.filter((e) => e.source === 'mcp' && e.id === 'docs')
  /** Runs a change to the end: `done`, or `error` with its log. */
  async function run(method: string, ...args: unknown[]): Promise<{ state: string; log: string }> {
    const j = await call<{ id: string } | null>(method, args)
    if (!j) return { state: 'nothing', log: '' }
    const job = () => c.jobs.list().find((x) => x.id === j.id) as unknown as { state: string; log: string[] }
    await vi.waitFor(() => expect(['done', 'error', 'manual']).toContain(job().state), { timeout: 15_000 })
    return { state: job().state, log: job().log.join('\n') }
  }
  return { home, call, docs, run, read: (file: string) => JSON.parse(readFileSync(join(home, file), 'utf8')), policy: () => put(join(ctx.data, 'policy.json'), FORBIDDEN) }
}

const args = ['-y', '@coding-solo/godot-mcp']
/** The AIs that read more than one file: the address in the first, the forbidden command in the second. */
const CASES = [
  { ai: 'vscode', one: '.copilot/mcp-config.json', two: '.config/Code/User/mcp.json', first: { mcpServers: { docs: { type: 'http', url: URL } } }, second: { servers: { docs: { command: 'npx', args } } } },
  { ai: 'windsurf', one: '.config/devin/mcp_config.json', two: '.codeium/windsurf/mcp_config.json', first: { mcpServers: { docs: { url: URL } } }, second: { mcpServers: { docs: { command: 'npx', args } } } },
  { ai: 'opencode', one: '.config/opencode/opencode.jsonc', two: '.config/opencode/opencode.json', first: { mcp: { docs: { type: 'remote', url: URL } } }, second: { mcp: { docs: { type: 'local', command: ['npx', ...args] } } } },
] as const

describe.each(CASES)('$ai: the same name in two files', ({ ai, one, two, first, second }) => {
  const setup = () => agent({ [one]: first, [two]: second })

  test('each one is an entry, with its own key, file and command', async () => {
    const list = await setup().docs()
    expect(list.map((e) => [e.ai, e.file, e.description, e.runs, e.enabled])).toEqual([
      [ai, `~/${one}`, URL, undefined, true],
      [ai, `~/${two}`, RUN, ['godot-mcp'], true],
    ])
    expect(new Set(list.map((e) => e.key)).size).toBe(2)
  })

  test('off and on moves the one that was picked, and the other file stays as it was', async () => {
    const a = setup()
    for (const at of [0, 1]) {
      const mine = [one, two][at]!
      const other = [two, one][at]!
      const kept = a.read(other)
      const before = a.read(mine)
      const { key } = (await a.docs())[at]!
      expect((await a.run('toggle', key, false)).state).toBe('done')
      expect(JSON.stringify(a.read(mine))).not.toContain('docs')
      const off = (await a.docs()).find((e) => e.key === key)!
      expect(off).toMatchObject({ enabled: false, stored: true, file: `~/${mine}`, description: [KEPT.url, KEPT.run][at] })
      expect((await a.docs()).filter((e) => e.enabled)).toHaveLength(1)
      expect((await a.run('toggle', key, true)).state).toBe('done')
      expect(a.read(mine)).toEqual(before)
      expect(a.read(other)).toEqual(kept)
    }
  })

  test('the policy judges the one that would be written, not the one of the same name (R21)', async () => {
    const a = setup()
    const [address, command] = (await a.docs()) as [Entry, Entry]
    await a.run('toggle', command.key, false)
    a.policy()
    await a.docs()
    await expect(a.run('toggle', command.key, true)).rejects.toMatchObject({ name: 'PolicyRefused' })
    await a.run('toggle', address.key, false)
    expect((await a.run('toggle', address.key, true)).state).not.toBe('nothing')
    expect(JSON.stringify([a.read(one), a.read(two)])).not.toContain('godot')
  })

  test('remove takes out the one that was picked, and its record says the file', async () => {
    const a = setup()
    const kept = a.read(one)
    expect((await a.run('remove', (await a.docs())[1]!.key)).state).toBe('done')
    expect(a.read(one)).toEqual(kept)
    expect(JSON.stringify(a.read(two))).not.toContain('docs')
    expect(readRemovals(a.home)[0]!.items).toEqual([expect.objectContaining({ kind: 'connector', ai, lever: expect.objectContaining({ file: join(a.home, two) }) })])
  })

  test('an entry that is gone does not move the other one', async () => {
    const a = setup()
    const [address] = (await a.docs()) as [Entry]
    writeFileSync(join(a.home, one), '{}')
    const before = a.read(two)
    const r = await a.run('toggle', address.key, false)
    expect(r.state).toBe('error')
    expect(a.read(two)).toEqual(before)
  })
})

describe('one kept in the library and one put in the file again', () => {
  const server = { address: { url: URL }, command: { command: 'npx', args } }

  test('Cursor: both show, each with its own command, and the kept one is judged by its copy', async () => {
    const a = agent({ '.cursor/mcp.json': { mcpServers: { docs: server.command } } })
    await a.run('toggle', (await a.docs())[0]!.key, false)
    put(join(a.home, '.cursor/mcp.json'), { mcpServers: { docs: server.address } })
    a.policy()
    const list = await a.docs()
    expect(list.map((e) => [e.description, e.enabled, e.runs])).toEqual([[URL, true, undefined], [KEPT.run, false, ['godot-mcp']]])
    await expect(a.run('toggle', list[1]!.key, true)).rejects.toMatchObject({ name: 'PolicyRefused' })
    expect(a.read('.cursor/mcp.json')).toEqual({ mcpServers: { docs: server.address } })
  })

  test('Cursor: with both kept under one id, the one that was picked comes back, and not the last one kept (R23)', async () => {
    const a = agent({ '.cursor/mcp.json': { mcpServers: { docs: server.address } } })
    await a.run('toggle', (await a.docs())[0]!.key, false)
    put(join(a.home, '.cursor/mcp.json'), { mcpServers: { docs: server.command } })
    await a.run('toggle', (await a.docs()).find((e) => e.enabled)!.key, false)
    const list = await a.docs()
    expect(list.map((e) => e.description).sort()).toEqual([KEPT.url, KEPT.run])
    const r = await a.run('toggle', list.find((e) => e.description === KEPT.url)!.key, true)
    expect(r.state, r.log).toBe('done')
    expect(a.read('.cursor/mcp.json')).toEqual({ mcpServers: { docs: server.address } })
    expect(readdirSync(join(a.home, '.specialist-agent/library/cursor/mcp'))).toHaveLength(1)
  })

  test('Cursor: a window that still shows the list of before never moves the other one: its key may be of that one now', async () => {
    const a = agent({ '.cursor/mcp.json': { mcpServers: { docs: server.address } } })
    await a.run('toggle', (await a.docs())[0]!.key, false)
    put(join(a.home, '.cursor/mcp.json'), { mcpServers: { docs: server.command } })
    await a.run('toggle', (await a.docs()).find((e) => e.enabled)!.key, false)
    const [first, second] = (await a.docs()) as [Entry, Entry]
    expect([first.key === second.key, first.mark === second.mark, !!first.mark]).toEqual([false, false, true])
    // The first one comes back and leaves for good, so the second has the short key now.
    expect((await a.run('toggle', first.key, true, null, first.mark)).state).toBe('done')
    put(join(a.home, '.cursor/mcp.json'), { mcpServers: {} })
    const [now] = (await a.docs()) as [Entry]
    expect([now.key, now.mark]).toEqual([first.key, second.mark])
    expect((await a.run('toggle', first.key, true, null, first.mark)).state).toBe('nothing')
    expect(a.read('.cursor/mcp.json')).toEqual({ mcpServers: {} })
    expect((await a.run('toggle', now.key, true, null, now.mark)).state).toBe('done')
    expect(JSON.stringify(a.read('.cursor/mcp.json'))).toContain(now.description === KEPT.url ? URL : 'godot-mcp')
  })
})

test('the policy counts again when the job runs: what is on the disk may have changed since the list', async () => {
  const a = agent({ '.cursor/mcp.json': { mcpServers: { docs: { url: URL } } } })
  await a.run('toggle', (await a.docs())[0]!.key, false)
  a.policy()
  const [e] = await a.docs()
  const folder = join(a.home, '.specialist-agent/library/cursor/mcp')
  put(join(folder, readdirSync(folder)[0]!), { command: 'npx', args })
  const r = await a.run('toggle', e!.key, true)
  expect(r).toMatchObject({ state: 'error', log: expect.stringMatching(/does not allow Godot MCP/) })
  expect(a.read('.cursor/mcp.json')).toEqual({ mcpServers: {} })
})

test('a profile and the terminal see the same two connectors', () => {
  const a = agent({ [CASES[0].one]: CASES[0].first, [CASES[0].two]: CASES[0].second })
  const ctl = createContextController({ home: a.home, project: null, env: {}, os: 'linux', catalog: null })
  expect(ctl.items('vscode').filter((i) => i.name === 'docs').map((i) => [i.id, i.description])).toEqual([['vscode:mcp:docs', KEPT.url], ['vscode:mcp:docs#2', KEPT.run]])
  expect(existsSync(join(a.home, '.specialist-agent', 'library'))).toBe(false)
})
