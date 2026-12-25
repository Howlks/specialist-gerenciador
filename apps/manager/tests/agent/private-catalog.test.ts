// The private catalog in the agent (core/private-catalog.md R16, R17): the real controller and calls over a fake home. The
// private catalog is written on the disk as the terminal keeps it; git never runs and no request leaves the test.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { removePrivateCatalog, savePrivateCatalog } from '@specialist-agent/core/node/private-catalog'
import { decodeCode, encodeSetup } from '@specialist-agent/core/codes'
import { deviceSnapshot } from '../../src/agent/account/snapshot'
import { bundledCatalogText } from '../../src/agent/catalog'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import { planCode } from '../../src/agent/versions'
import type { BootData, Plan, ScanState } from '../../src/shared/types'
import { emptyProfile } from '@specialist-agent/sync/profile'
import { tempFolder } from '../temp-folder'

const URL_ = 'https://git.example.test/acme/catalog'
const ITEM = { id: 'acme-review', name: 'Acme review', repo: 'acme/review-skill', kind: 'skill', env: ['ccpc'], sub: 'Our rules', i: { t: 'skilldir', url: 'https://github.com/acme/review-skill', dir: 'acme-review' } }
const OWN = { version: 1, items: [ITEM], packs: [{ id: 'acme-start', name: 'Acme start', mods: ['acme-review'] }] }
const PUBLIC = (JSON.parse(bundledCatalogText()) as { items: { id: string; name: string }[] }).items[0]!

beforeEach(() => vi.stubEnv('SA_NO_NET', '1'))
afterEach(() => vi.unstubAllEnvs())

function agent(own?: object) {
  const home = tempFolder('sa-private-agent-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  mkdirSync(ctx.data, { recursive: true })
  const save = (x: object, commit = 'a'.repeat(40)) => savePrivateCatalog(ctx.data, { url: URL_, commit, connector: false }, JSON.stringify(x))
  if (own) save(own)
  const events: [string, unknown][] = []
  const settings = createSettings(ctx)
  const registry = createRegistry(ctx)
  const exec = { path: '', has: () => false, which: () => null, setPath: () => undefined, run: async () => ({ code: 1, out: '', err: '' }), tool: async () => ({ code: 1, out: '', err: '' }), killAll: () => undefined }
  const c = createController({
    ctx, here: home, settings, registry, lang: () => 'pt', version: '1.0.0', emit: (ev, data) => void events.push([ev, data]),
    fetch: async () => Promise.reject(new Error('no network in this test')), openUrl: () => undefined, trash: async () => '/trash/x', exec: exec as never,
  })
  const account = { get: () => ({}), webSent: vi.fn() }
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => ({}) }, account, system: {}, autoLang: () => 'pt' } as never)
  const call = <T>(method: string, args: unknown[] = [], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<T>
  const skill = (dir: string) => {
    mkdirSync(join(home, '.claude', 'skills', dir), { recursive: true })
    writeFileSync(join(home, '.claude', 'skills', dir, 'SKILL.md'), `---\nname: ${dir}\ndescription: x\n---\nText\n`)
  }
  return { home, ctx, c, call, save, skill, events, account }
}

describe('private catalog in the agent', () => {
  test('joins it at the start, marked, with a plan that warns; the public one stays apart (R17)', async () => {
    const { c, call } = agent(OWN)
    const boot = await call<BootData>('boot')
    expect(boot.catalog.items.find((m) => m.id === ITEM.id)).toMatchObject({ private: true })
    expect(boot.catalog.items.find((m) => m.id === ITEM.id)!.security).toBeUndefined()
    expect(boot.state.privateCatalog).toEqual({ url: URL_, items: 1, packs: 1, problems: [] })
    expect(c.publicIndex.byId[ITEM.id]).toBeUndefined()
    expect((await call<Plan>('plan', [[ITEM.id]])).warnings).toContainEqual({ k: 'private', ids: [ITEM.id] })
  })

  test('one with a problem is left out whole and says why; an unreadable configuration too (R9)', async () => {
    const { c, ctx, call } = agent({ ...OWN, items: [{ ...ITEM, name: PUBLIC.name }] })
    const { state, catalog } = await call<BootData>('boot')
    expect(catalog.items.some((m) => m.id === ITEM.id)).toBe(false)
    expect(state.privateCatalog!.problems.length).toBeGreaterThan(0)
    expect(c.privateUnread()).toBe(true)
    writeFileSync(join(ctx.data, 'private-catalog', 'config.json'), '{ broken')
    expect(c.privateUnread()).toBe(true)
    expect((await call<ScanState>('scan')).privateCatalog).toMatchObject({ url: null, items: 0 })
  })

  test('takes what the terminal adds and removes while it runs, on the next read, and tells the windows (R17)', async () => {
    const { ctx, call, save, events } = agent()
    expect((await call<BootData>('boot')).state.privateCatalog).toBeNull()
    save(OWN)
    expect((await call<ScanState>('scan')).privateCatalog).toMatchObject({ items: 1 })
    expect(events.filter(([ev]) => ev === 'catalog')).toHaveLength(1)
    await call('scan')
    expect(events.filter(([ev]) => ev === 'catalog')).toHaveLength(1)
    removePrivateCatalog(ctx.data)
    expect((await call<ScanState>('scan')).privateCatalog).toBeNull()
    expect(events.filter(([ev]) => ev === 'catalog')).toHaveLength(2)
  })

  test('the account gets nothing of it: not the item, not a thing with its name; with a problem, the last list stays (R16)', async () => {
    const { c, ctx, call, save, skill, account } = agent(OWN)
    skill('acme-review')
    skill('my-notes')
    expect(c.accountEntries()).toBeNull() // before the first read
    await call('scan')
    expect(c.entries.map((e) => e.itemId)).toContain(ITEM.id)
    const device = (entries: ReturnType<typeof c.accountEntries>) => deviceSnapshot(emptyProfile(), { id: 'pc', name: 'PC', os: 'linux', app: '1', entries, pc: null })
    const sent = JSON.stringify(device(c.accountEntries()))
    expect(sent).toContain('my-notes')
    expect(sent).not.toMatch(/acme/i)
    // "Na web" keeps the record here and sends nothing about it.
    await call('webExport', ['skill:acme-review'])
    expect(account.webSent).not.toHaveBeenCalled()
    await call('webExport', ['skill:my-notes'])
    expect(account.webSent).toHaveBeenCalledTimes(1)
    save({ ...OWN, items: [{ ...ITEM, name: PUBLIC.name }] }, 'b'.repeat(40))
    expect(c.accountEntries()).toBeNull()
    expect(ctx.data).toContain(ctx.home)
  })

  test('a link, a code and the version code never carry or reach a private item (R16)', async () => {
    const { c, call } = agent(OWN)
    expect(c.handleRequest([ITEM.id], 'link')).toBe(false)
    expect(c.handleRequest([ITEM.id], 'app')).toBe(false)
    expect(c.handleRequest([PUBLIC.id], 'link')).toBe(true)
    expect(await call('decode', [encodeSetup([PUBLIC.id, ITEM.id])])).toEqual([PUBLIC.id])
    const code = planCode([{ itemId: PUBLIC.id }, { itemId: ITEM.id }] as never, c.index.byId)
    expect(decodeCode(code)).toEqual([PUBLIC.id])
  })

  test('the security report and what goes to the internet know only the public one (R16, R17)', async () => {
    const { call, skill } = agent(OWN)
    skill('acme-review')
    await call('scan')
    const report = JSON.stringify(await call('securityReport'))
    expect(report).not.toContain('Acme review')
    vi.stubEnv('SA_NO_NET', '')
    expect(await call('changelog', ['skill:acme-review'])).not.toMatchObject({ notes: expect.any(String) })
  })
})
