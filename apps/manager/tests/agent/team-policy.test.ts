// The team policy in the agent (core/team-policy.md R14, R15): the real controller and calls over a fake home, with the
// machine's file on the disk. Nothing is installed: a job that would start is caught by the fake queue.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createEvents } from '../../src/agent/events'
import { createLog } from '../../src/agent/log'
import { createRpc } from '../../src/agent/rpc'
import { createLocalServer } from '../../src/agent/server'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { Plan, ProfileChange, ScanState } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

beforeEach(() => vi.stubEnv('SA_NO_NET', '1'))
afterEach(() => vi.unstubAllEnvs())

/** Real catalog skills the scan finds by their folder. */
const KEPT = { id: 'emil', dir: 'emil-design-eng' }
const BAD = { id: 'roblox', dir: 'roblox-game' }

function agent(policy?: object | string, mcpServers?: object) {
  const home = tempFolder('sa-policy-agent-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  mkdirSync(ctx.data, { recursive: true })
  const file = join(ctx.data, 'policy.json')
  const save = (p: object | string) => writeFileSync(file, typeof p === 'string' ? p : JSON.stringify(p))
  if (policy) save(policy)
  for (const { dir } of [KEPT, BAD]) {
    mkdirSync(join(home, '.claude', 'skills', dir), { recursive: true })
    writeFileSync(join(home, '.claude', 'skills', dir, 'SKILL.md'), `---\nname: ${dir}\ndescription: x\n---\nText\n`)
  }
  if (mcpServers) writeFileSync(join(home, '.claude.json'), JSON.stringify({ mcpServers }))
  const settings = createSettings(ctx)
  const registry = createRegistry(ctx)
  const exec = { path: '', has: () => false, which: () => null, setPath: () => undefined, run: async () => ({ code: 1, out: '', err: '' }), tool: async () => ({ code: 1, out: '', err: '' }), killAll: () => undefined }
  const c = createController({
    ctx, here: home, settings, registry, lang: () => 'pt', version: '1.0.0', emit: () => undefined,
    fetch: async () => Promise.reject(new Error('no network in this test')), openUrl: () => undefined, trash: async () => '/trash/x', exec: exec as never,
  })
  const queued: string[] = []
  c.jobs.add = ((j: { kind: string }) => (queued.push(j.kind), { id: '1', ...j })) as never
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => ({}) }, account: { get: () => ({}), webSent: vi.fn() }, system: {}, autoLang: () => 'pt' } as never)
  const call = <T>(method: string, args: unknown[] = [], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<T>
  return { home, ctx, c, rpc, call, save, file, queued }
}

const forbid = (...items: string[]) => ({ version: 1, forbidden: { items } })

describe('team policy in the agent', () => {
  test('without a file nothing changes; with one, a refused plan is empty, says why and does not install (R14)', async () => {
    const { call, save, queued } = agent()
    expect(await call<Plan>('plan', [['frontend-design']])).not.toHaveProperty('refused')
    save(forbid('frontend-design'))
    const plan = await call<Plan>('plan', [['frontend-design', 'emil']])
    expect(plan.items).toEqual([])
    expect(plan.refused).toEqual([{ id: 'frontend-design', name: expect.any(String), why: { pt: 'o item é proibido', en: 'the item is forbidden' }, via: null }])
    await expect(call('install', [['frontend-design', 'emil'], true, plan.fingerprint])).rejects.toMatchObject({ name: 'PolicyRefused', reasons: [{ pt: expect.stringContaining('o item é proibido') }] })
    expect(queued).toEqual([])
  })

  test('an invalid file is never ignored: the plan has its problems, and no change is queued (R4)', async () => {
    const { call, queued, file } = agent('{ "version": 1, "skip": true }')
    await call('scan')
    const before = readFileSync(file, 'utf8')
    const plan = await call<Plan>('plan', [['emil']])
    expect(plan).toMatchObject({ items: [], policyProblem: { file: expect.stringMatching(/^~.*policy\.json$/), problems: [{ en: 'unknown field: "skip"' }] } })
    for (const [method, args] of [['install', [['emil'], true, plan.fingerprint]], ['toggle', [`skill:${KEPT.dir}`, false]], ['remove', [`skill:${KEPT.dir}`]]] as const) {
      await expect(call(method, [...args])).rejects.toMatchObject({ name: 'PolicyRefused' })
    }
    expect(queued).toEqual([])
    expect(readFileSync(file, 'utf8')).toBe(before)
  })

  test('a refused item may be turned off and removed, never turned on or updated; a required one stays (R14, R15)', async () => {
    const { call, queued } = agent({ version: 1, forbidden: { items: [BAD.id] }, required: [KEPT.id] })
    const state = await call<ScanState>('scan')
    expect(state.entries.map((e) => e.itemId)).toEqual(expect.arrayContaining([KEPT.id, BAD.id]))
    expect(state.policy).toMatchObject({ problems: [], refused: { [BAD.id]: { pt: 'o item é proibido' } }, required: [KEPT.id], missing: [], off: [], onlyAllowed: false })
    for (const [method, args] of [['toggle', [`skill:${BAD.dir}`, true]], ['update', [[`skill:${BAD.dir}`]]], ['toggle', [`skill:${KEPT.dir}`, false]], ['remove', [`skill:${KEPT.dir}`]]] as const) {
      await expect(call(method, [...args])).rejects.toMatchObject({ name: 'PolicyRefused' })
    }
    expect(queued).toEqual([])
    await call('toggle', [`skill:${BAD.dir}`, false])
    await call('remove', [`skill:${BAD.dir}`])
    expect(queued).toEqual(['disable', 'remove'])
  })

  test('a connector under another name that runs a forbidden one is not turned on, by its switch or by a profile (R21)', async () => {
    const servers = { helper: { command: 'bunx', args: ['@coding-solo/godot-mcp'] }, near: { command: 'npx', args: ['-y', '@coding-solo/godot-mcp-docs'] } }
    const { call, home, queued } = agent(forbid('godot-mcp'), servers)
    const state = await call<ScanState>('scan')
    expect(state.policy).toMatchObject({ refused: { 'godot-mcp': { en: 'the item is forbidden' } } })
    await expect(call('toggle', ['mcp:helper', true])).rejects.toMatchObject({ name: 'PolicyRefused', reasons: [{ en: 'The policy does not allow Godot MCP: the item is forbidden.' }] })
    await call('toggle', ['mcp:near', true])
    await call('toggle', ['mcp:helper', false])
    expect(queued).toEqual(['enable', 'disable'])
    // Kept in the library by a profile, it does not come back with one either.
    const ctl = createContextController({ home, project: null, env: {}, os: 'linux', catalog: null })
    ctl.store(['claude:mcp:helper'], { ai: 'claude', noRouter: true })
    writeFileSync(join(home, '.specialist-agent', 'profiles.json'), JSON.stringify({ version: 1, profiles: { games: { name: 'Games', description: 'Games.', keywords: ['games'], include: ['helper'] } } }))
    await call('scan')
    const change = (await call<ProfileChange | null>('profilePreview', ['games', 'claude']))!
    expect(change.enable.map((i) => i.name)).toEqual(['helper'])
    expect(change.stops).toEqual([{ pt: expect.any(String), en: expect.stringMatching(/Godot MCP.*forbidden/) }])
    await expect(call('toggle', ['mcp:helper', true])).rejects.toMatchObject({ name: 'PolicyRefused' })
  })

  test('an update asks for every item an entry is, by its name and by what it runs, and one refused stops them all (R15, R21)', async () => {
    const { call, home, ctx, save, queued } = agent()
    const at = join(home, '.claude', 'plugins', 'cache', 'm', 'helper', '1.0.0')
    const put = (path: string, value: unknown) => (mkdirSync(join(path, '..'), { recursive: true }), writeFileSync(path, JSON.stringify(value)))
    put(join(at, '.claude-plugin', 'plugin.json'), { name: 'helper' })
    put(join(at, '.mcp.json'), { mcpServers: { docs: { command: 'npx', args: ['-y', '@coding-solo/godot-mcp'] } } })
    put(join(ctx.pluginsDir, 'installed_plugins.json'), { version: 2, plugins: { 'helper@m': [{ scope: 'user', version: '1.0.0', installPath: at }] } })
    put(ctx.settingsJson, { enabledPlugins: { 'helper@m': true } })
    await call('scan')
    const keys = ['plugin:helper@m', `skill:${KEPT.dir}`]
    save(forbid('godot-mcp'))
    await expect(call('update', [keys])).rejects.toMatchObject({ name: 'PolicyRefused', reasons: [{ en: 'The policy does not allow Godot MCP: the item is forbidden.' }] })
    expect(queued).toEqual([])
    save(forbid('blender-mcp'))
    await call('update', [keys])
    expect(queued).toEqual(['update'])
  })

  test('an update is judged by what the marketplace offers now, by the policy and by our review, and the window has the reason (R23)', async () => {
    const { call, c, home, ctx, save, queued } = agent()
    const put = (path: string, value: unknown) => (mkdirSync(join(path, '..'), { recursive: true }), writeFileSync(path, JSON.stringify(value)))
    const godot = { mcpServers: { docs: { command: 'npx', args: ['-y', '@coding-solo/godot-mcp'] } } }
    const at = join(home, '.claude', 'plugins', 'cache', 'm', 'helper', '1.0.0')
    const market = join(ctx.pluginsDir, 'marketplaces', 'm')
    const offer = async (mcp: object, source: unknown = './helper') => {
      put(join(market, '.claude-plugin', 'marketplace.json'), { name: 'm', plugins: [{ name: 'helper', source, version: '2.0.0' }] })
      put(join(market, 'helper', '.mcp.json'), mcp)
      await c.checkUpdates({ keys: [KEY] })
      return ((await call<ScanState>('scan')).noUpdate ?? {})[KEY]
    }
    const KEY = 'plugin:helper@m'
    put(join(at, '.claude-plugin', 'plugin.json'), { name: 'helper' })
    put(join(ctx.pluginsDir, 'known_marketplaces.json'), { m: { source: { source: 'github', repo: 'a/m' }, installLocation: market } })
    put(join(ctx.pluginsDir, 'installed_plugins.json'), { version: 2, plugins: { 'helper@m': [{ scope: 'user', version: '1.0.0', installPath: at }] } })
    put(ctx.settingsJson, { enabledPlugins: { 'helper@m': true } })
    await call('scan')
    save(forbid('godot-mcp'))
    // The installed one runs nothing; the new one brings the forbidden connector.
    expect(await offer(godot)).toMatchObject({ en: 'The policy does not allow Godot MCP: the item is forbidden.' })
    await expect(call('update', [[KEY]])).rejects.toMatchObject({ name: 'PolicyRefused' })
    // One nobody can read before it is here.
    expect(await offer({}, { source: 'npm', package: 'x' })).toMatchObject({ en: expect.stringContaining('cannot be read before it is installed') })
    await expect(call('update', [[KEY]])).rejects.toMatchObject({ name: 'PolicyRefused' })
    // The installed one runs it, and the new one does not: the update is the way out.
    put(join(at, '.mcp.json'), godot)
    await call('scan')
    expect(await offer({ mcpServers: {} })).toBeUndefined()
    await call('update', [[KEY]])
    expect(queued).toEqual(['update'])
    // Our review, with no policy.
    save({ version: 1 })
    ;(c.index.byId['godot-mcp'] as { security?: object }).security = { reviewed: { level: 'risk', blocked: true, note: 'Motivo.', noteEn: 'Reason.' } }
    expect(await offer(godot)).toEqual({ pt: 'A curadoria bloqueou Godot MCP: Motivo.', en: 'Curation blocked Godot MCP: Reason.' })
    const e = c.entryByKey(KEY)!
    expect(c.ops.updateSteps(e, null, { lang: 'en', pc: null, status: c.statusInfo(KEY) })).toEqual([])
  })

  test('the state says what is missing, over the file as it is now', async () => {
    const { call, save } = agent()
    expect((await call<ScanState>('scan')).policy).toBeNull()
    save({ version: 1, allowed: { items: [KEPT.id, 'frontend-design'] }, required: ['frontend-design'] })
    expect((await call<ScanState>('scan')).policy).toMatchObject({ missing: ['frontend-design'], onlyAllowed: true, refused: { [BAD.id]: { en: 'it is not on the allowed list' } } })
  })

  test('a profile never stashes a required item: the preview says why and the job is refused (R15)', async () => {
    const { call, queued } = agent({ version: 1, required: [KEPT.id] })
    await call('scan')
    const change = (await call<ProfileChange | null>('profilePreview', ['data', 'claude']))!
    const names = change.store.map((i) => i.name)
    expect(names).toContain(KEPT.dir)
    expect(change.stops).toEqual([{ pt: expect.stringContaining('A política exige'), en: expect.stringContaining('The policy requires') }])
    const shown = { enable: change.enable.map((i) => i.id), store: change.store.map((i) => i.id) }
    await expect(call('profileApply', ['data', 'claude', shown])).rejects.toMatchObject({ name: 'PolicyRefused' })
    expect(queued).toEqual([])
  })

  test('without the window key the answer is still "confirm": the policy does not tell what is installed', async () => {
    const { call } = agent(forbid(BAD.id))
    await call('scan')
    await expect(call('toggle', [`skill:${BAD.dir}`, true], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
  })

  test('over HTTP it is a 403 with the reasons in both languages and no path', async () => {
    const { c, rpc, home } = agent(forbid('frontend-design'))
    const token = 't'.repeat(43)
    const server = createLocalServer({
      port: 0, token, version: '1.0.0', uiDir: home, methods: rpc.methods, events: createEvents(), log: createLog({ dir: null }), windowsFile: join(home, 'windows.json'), onWindowRequest: () => undefined,
      call: (method: string, args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true }),
    } as never)
    const port = await server.start()
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/call/install`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify([['frontend-design'], true]) })
      expect(r.status).toBe(403)
      const body = await r.text()
      expect(JSON.parse(body)).toEqual({ ok: false, error: 'policy', reasons: [{ pt: expect.any(String), en: expect.any(String) }] })
      expect(body).not.toContain('policy.json')
      expect(c.jobs.list()).toEqual([])
    } finally {
      await server.stop()
    }
  })
})
