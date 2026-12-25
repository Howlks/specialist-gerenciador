// Update status and previous versions: pre-release, npm, git and marketplace failures (without saying
// "atualizado" without having checked) and the list of stored versions. All with a temporary folder and fake commands.
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import type { Catalog } from '../../src/shared/catalog'
import type { Entry } from '../../src/shared/types'
import { createClaude } from '../../src/agent/claude'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { type ExecLike, createExec } from '../../src/agent/exec'
import { createRegistry, createSettings } from '../../src/agent/store'
import { S, cmpVersion, createUpdater, npmOutdated } from '../../src/agent/status'
import { createVersions, whatsNew } from '../../src/agent/versions'
import type { CatalogItem } from '../../src/shared/catalog'
import { tempFolder } from '../temp-folder'

const tmp = () => tempFolder('sa-status-')
const SHA = '9f2c1ab3d4e5f60718293a4b5c6d7e8f90a1b2c3'
const can = { toggle: true, update: true, remove: true, open: true }
const skill: Entry = { key: 'skill:x', source: 'skill', id: 'x', itemId: null, kind: 'skill', name: 'X', enabled: true, commit: SHA, remote: 'https://github.com/dono/x.git', path: '/casa/x', can }
const prog: Entry = { key: 'program:ccusage', source: 'program', id: 'ccusage', itemId: null, kind: 'cli', name: 'ccusage', enabled: null, npm: 'ccusage', version: '15.2.0', can }
const plugin: Entry = { key: 'plugin:p@m', source: 'plugin', id: 'p@m', itemId: null, kind: 'plugin', name: 'P', enabled: true, version: '1.0.0', can }
const cat = { items: [] } as unknown as Catalog

type Output = { code: number | null; out: string; err: string; missing?: boolean }
const execWith = (tool: (cmd: string, args: string[]) => Output): ExecLike => ({
  has: () => true,
  which: () => null,
  tool: async (cmd, args = []) => tool(cmd, args),
  shell: async () => ({ code: 0, out: '', err: '' }),
  killAll() {},
})
const empty = { code: null, out: '', err: '', missing: true }

describe('version comparison', () => {
  test('the pre-release comes before the final, and pre-releases compare among themselves', () => {
    expect(cmpVersion('1.0.0', '1.0.0-beta')).toBe(1)
    expect(cmpVersion('1.0.0-beta', '1.0.0')).toBe(-1)
    expect(cmpVersion('1.0.0-rc.1', '1.0.0')).toBe(-1)
    expect(cmpVersion('1.0.0-beta', '1.0.0-rc.1')).toBe(-1)
    expect(cmpVersion('1.0.0-rc.2', '1.0.0-rc.10')).toBe(-1)
    expect(cmpVersion('1.0.0-rc.1', '1.0.0-rc.1')).toBe(0)
    expect(cmpVersion('1.0.0-alpha', '1.0.0-alpha.1')).toBe(-1)
    expect(cmpVersion('1.0.1-beta', '1.0.0')).toBe(1)
    expect(cmpVersion('v2.0', '2.0.0')).toBe(0)
    expect(cmpVersion('1.10.0', '1.9.9')).toBe(1)
    expect(cmpVersion('1.0.0+build.5', '1.0.0')).toBe(0)
  })

  test('a post-release comes after the final; only "-" or a pre-release marker make a pre-release', () => {
    expect(cmpVersion('1.0.0.post1', '1.0.0')).toBe(1)
    expect(cmpVersion('1.0.0', '1.0.0.post1')).toBe(-1)
    expect(cmpVersion('1.0.0_1', '1.0.0')).toBe(1)
    expect(cmpVersion('9.6p1', '9.6')).toBe(1)
    expect(cmpVersion('1.0.0-post1', '1.0.0')).toBe(1)
    expect(cmpVersion('1.0.0.post1', '1.0.0.post2')).toBe(-1)
    expect(cmpVersion('1.0.0.post1', '1.0.0-rc.1')).toBe(1)
    // Pre-release markers without "-" (Python): they still come before the final one.
    expect(cmpVersion('1.0.0rc1', '1.0.0')).toBe(-1)
    expect(cmpVersion('1.0.0a1', '1.0.0b1')).toBe(-1)
    expect(cmpVersion('1.0.0.dev1', '1.0.0')).toBe(-1)
    expect(cmpVersion('1.0.0-1', '1.0.0')).toBe(-1)
  })

  test('a plugin with a post-release installed does not see the final as an update', async () => {
    const claude = { refreshMarketplaces: async () => ({ ok: true, missing: false }), marketplaceLatest: () => ({ version: '1.0.0', source: {} }) }
    const r = await createUpdater({ claude: claude as never, exec: execWith(() => empty) }).check([{ ...plugin, version: '1.0.0.post1' }], cat)
    expect(r[plugin.key]).toMatchObject({ status: S.OK })
  })

  test('a plugin with a pre-release installed sees the final as an update', async () => {
    const claude = { refreshMarketplaces: async () => ({ ok: true, missing: false }), marketplaceLatest: () => ({ version: '1.0.0', source: {} }) }
    const { check } = createUpdater({ claude: claude as never, exec: execWith(() => empty) })
    const r = await check([{ ...plugin, version: '1.0.0-beta' }], cat)
    expect(r[plugin.key]).toMatchObject({ status: S.UPDATE, latest: '1.0.0' })
  })
})

describe('npm outdated', () => {
  test('only the output of the npm that answered counts', () => {
    expect(npmOutdated({ code: 1, out: '{"ccusage":{"current":"1.0.0","latest":"2.0.0"}}' })).toEqual({ ccusage: { current: '1.0.0', latest: '2.0.0' } })
    expect(npmOutdated({ code: 0, out: '' })).toEqual({})
    expect(npmOutdated({ code: 0, out: '{}' })).toEqual({})
    expect(npmOutdated({ code: null, out: '', missing: true })).toBeNull()
    expect(npmOutdated({ code: null, out: '{"ccus' })).toBeNull()
    expect(npmOutdated({ code: 1, out: '' })).toBeNull()
    expect(npmOutdated({ code: 1, out: '{"error":{"code":"ENOTFOUND"}}' })).toBeNull()
    expect(npmOutdated({ code: 0, out: 'não é json' })).toBeNull()
  })

  test('without npm or with npm dead, the program stays unknown with the reason, never up to date', async () => {
    const claude = { refreshMarketplaces: async () => ({ ok: true, missing: false }), marketplaceLatest: () => null }
    const without = await createUpdater({ claude: claude as never, exec: execWith(() => empty) }).check([prog], cat)
    expect(without[prog.key]).toMatchObject({ status: S.UNKNOWN, reason: 'no-npm' })
    const dead = await createUpdater({ claude: claude as never, exec: execWith(() => ({ code: null, out: '', err: '' })) }).check([prog], cat)
    expect(dead[prog.key]).toMatchObject({ status: S.UNKNOWN, reason: 'npm-failed' })
    const ok = await createUpdater({ claude: claude as never, exec: execWith(() => ({ code: 0, out: '{}', err: '' })) }).check([prog], cat)
    expect(ok[prog.key]).toMatchObject({ status: S.OK })
  })

  test('a program the catalog installs in an exact version goes to that one, never past it, and npm is not asked (R24)', async () => {
    const claude = { refreshMarketplaces: async () => ({ ok: true, missing: false }), marketplaceLatest: () => null }
    const exec = execWith((cmd) => {
      throw new Error(`asked ${cmd}`)
    })
    const pinned = { items: [{ id: 'ccusage', name: 'ccusage', i: { t: 'cmd', c: ['npm install -g ccusage@15.3.0'] } }] } as unknown as Catalog
    const at = async (version: string | null) => (await createUpdater({ claude: claude as never, exec }).check([{ ...prog, itemId: 'ccusage', version }], pinned))[prog.key]
    expect(await at('15.2.0')).toMatchObject({ status: S.UPDATE, latest: '15.3.0' })
    expect(await at('15.3.0')).toMatchObject({ status: S.OK })
    // The person already has a newer one: it is not taken back.
    expect(await at('16.0.0')).toMatchObject({ status: S.OK })
    expect(await at(null)).toMatchObject({ status: S.UNKNOWN })
  })
})

describe('git and marketplace without an answer', () => {
  test('without git or without an answer from the repository, the skill stays unknown with the reason', async () => {
    const claude = { refreshMarketplaces: async () => ({ ok: true, missing: false }), marketplaceLatest: () => null }
    const without = await createUpdater({ claude: claude as never, exec: execWith(() => empty) }).check([skill], cat)
    expect(without[skill.key]).toMatchObject({ status: S.UNKNOWN, reason: 'no-git' })
    const silent = await createUpdater({ claude: claude as never, exec: execWith(() => ({ code: 128, out: '', err: 'fatal' })) }).check([skill], cat)
    expect(silent[skill.key]).toMatchObject({ status: S.UNKNOWN, reason: 'git-failed' })
    const ok = await createUpdater({ claude: claude as never, exec: execWith(() => ({ code: 0, out: `${SHA}\tHEAD\n`, err: '' })) }).check([skill], cat)
    expect(ok[skill.key]).toMatchObject({ status: S.OK })
  })

  test('a marketplace that did not update: the plugin does not show as up to date; the new version already known still shows', async () => {
    const exec = execWith(() => empty)
    const equal = { refreshMarketplaces: async () => ({ ok: false, missing: true }), marketplaceLatest: () => ({ version: '1.0.0', source: {} }) }
    expect((await createUpdater({ claude: equal as never, exec }).check([plugin], cat))[plugin.key]).toMatchObject({ status: S.UNKNOWN, reason: 'no-claude' })
    const failed = { ...equal, refreshMarketplaces: async () => ({ ok: false, missing: false }) }
    expect((await createUpdater({ claude: failed as never, exec }).check([plugin], cat))[plugin.key]).toMatchObject({ status: S.UNKNOWN, reason: 'marketplace-failed' })
    const fresh = { ...equal, marketplaceLatest: () => ({ version: '1.1.0', source: {} }) }
    expect((await createUpdater({ claude: fresh as never, exec }).check([plugin], cat))[plugin.key]).toMatchObject({ status: S.UPDATE, latest: '1.1.0' })
    // After installing or updating (without updating the marketplaces), the computer's copy counts.
    expect((await createUpdater({ claude: equal as never, exec }).check([plugin], cat, { refresh: false }))[plugin.key]).toMatchObject({ status: S.OK })
  })

  test('a marketplace that fails leaves only its own plugins unknown', async () => {
    const requests: (string | undefined)[] = []
    const claude = {
      refreshMarketplaces: async (mkt?: string) => (requests.push(mkt), { ok: mkt !== 'quebrado', missing: false }),
      marketplaceLatest: () => ({ version: '1.0.0', source: {} }),
    }
    const other: Entry = { ...plugin, key: 'plugin:q@quebrado', id: 'q@quebrado' }
    const r = await createUpdater({ claude: claude as never, exec: execWith(() => empty) }).check([plugin, other, { ...plugin, key: 'plugin:p2@m', id: 'p2@m' }], cat)
    expect(requests).toEqual(['m', 'quebrado'])
    expect(r[plugin.key]).toMatchObject({ status: S.OK })
    expect(r['plugin:p2@m']).toMatchObject({ status: S.OK })
    expect(r[other.key]).toMatchObject({ status: S.UNKNOWN, reason: 'marketplace-failed' })
  })

  test('updating a plugin: a marketplace that did not update stops before the plugin update', async () => {
    const ctx = createEnv({ home: tmp(), os: 'linux', env: {} })
    const calls: string[] = []
    const exec = execWith((_cmd, args) => {
      calls.push(args.slice(0, 3).join(' '))
      return args[1] === 'marketplace' ? { code: 1, out: '', err: 'falhou ao baixar' } : { code: 0, out: '{}', err: '' }
    })
    const r = await createClaude(ctx, exec).updatePlugin('p@m')
    expect(r.ok).toBe(false)
    expect(r.out).toContain('falhou ao baixar')
    expect(calls).toEqual(['plugin marketplace update'])
    const ok = execWith((_cmd, args) => (calls.push(args.slice(0, 2).join(' ')), { code: 0, out: '{}', err: '' }))
    calls.length = 0
    expect((await createClaude(ctx, ok).updatePlugin('p@m')).ok).toBe(true)
    // The version read before the plugin command (claude-code-version.md R2) is not a plugin call.
    expect(calls.filter((c) => c !== '--version')).toEqual(['plugin marketplace', 'plugin update'])
  })
})

describe('previous versions', () => {
  const NEW = '1111111222222233333334444444555555566666'
  const folder: Entry = { key: 'folder:kokoro', source: 'folder', id: 'kokoro', itemId: 'kokoro', kind: 'lib', name: 'Kokoro', enabled: null, path: '/casa/kokoro', can }
  const kokoro = { id: 'kokoro', repo: 'hexgrad/kokoro', i: { t: 'pip', dir: 'kokoro', pkgs: 'kokoro soundfile' } } as unknown as CatalogItem
  const byId: Record<string, CatalogItem> = { kokoro, x: { id: 'x', repo: 'dono/x', i: { t: 'cmd', c: [] } } as unknown as CatalogItem }
  /** Fake uv pip freeze, with the kokoro version the test picks. */
  const withFreeze = (version: () => string) => ({ tool: async () => ({ code: 0, err: '', out: `kokoro==${version()}\nsoundfile==0.12.1\n` }) })
  const plug: Entry = { ...plugin, itemId: 'x' }

  test('a folder with pip only stores each different pip; the same commit with a different pip also stays', async () => {
    let kv = '0.9.1'
    const v = createVersions({ ctx: { data: tmp() }, exec: withFreeze(() => kv) as never })
    for (const x of ['0.9.1', '0.9.2', '0.9.3']) {
      kv = x
      await v.beforeUpdate([folder], byId)
    }
    kv = '0.9.2'
    await v.beforeUpdate([folder], byId)
    expect(v.all()[folder.key]?.pip).toEqual({ kokoro: '0.9.2', soundfile: '0.12.1' })
    // Only the repeated one (0.9.2) left the middle of the list: the others follow behind it.
    v.markUsed(folder.key)
    expect(v.previous(folder.key)?.pip?.kokoro).toBe('0.9.3')
    v.markUsed(folder.key)
    expect(v.previous(folder.key)?.pip?.kokoro).toBe('0.9.1')
    const v2 = createVersions({ ctx: { data: tmp() }, exec: withFreeze(() => kv) as never })
    const withCommit: Entry = { ...folder, commit: SHA, remote: 'https://github.com/hexgrad/kokoro' }
    kv = '1.0.0'
    await v2.beforeUpdate([withCommit], byId)
    kv = '1.1.0'
    await v2.beforeUpdate([withCommit], byId)
    v2.markUsed(folder.key)
    expect(v2.previous(folder.key)?.pip?.kokoro).toBe('1.0.0')
  })

  test('an update that changed nothing: the stored version equal to the one in use leaves and the useful one goes back to the top', async () => {
    const ctx = { data: tmp() }
    const v = createVersions({ ctx })
    const old = { ...skill, itemId: 'x', commit: NEW }
    await v.beforeUpdate([old], byId)
    // Updated from NEW to SHA; then a second update fails and stays on SHA.
    const current = { ...old, commit: SHA }
    await v.beforeUpdate([current], byId)
    expect(v.previous(skill.key)?.commit).toBe(SHA)
    expect(await v.check([current], byId)).toBe(true)
    expect(v.previous(skill.key)?.commit).toBe(NEW)
    expect(createVersions({ ctx }).previous(skill.key)?.commit).toBe(NEW)
    // An update that changed something: the stored one stays.
    await v.beforeUpdate([current], byId)
    expect(await v.check([{ ...current, commit: '2'.repeat(40) }], byId)).toBe(false)
    expect(v.previous(skill.key)?.commit).toBe(SHA)
  })

  test('a folder with pip: without the current pip there is no way to know whether it is the same, and the version stays', async () => {
    let failure = false
    const exec = { tool: async () => (failure ? { code: 1, out: '', err: 'sem uv' } : { code: 0, err: '', out: 'kokoro==0.9.1\nsoundfile==0.12.1\n' }) }
    const v = createVersions({ ctx: { data: tmp() }, exec: exec as never })
    await v.beforeUpdate([folder], byId)
    failure = true
    expect(await v.check([folder], byId)).toBe(false)
    failure = false
    expect(await v.check([folder], byId)).toBe(true)
    expect(v.previous(folder.key)).toBeNull()
  })

  test('manual rollback (plugin through the page): leaves the list when the version in use becomes equal to the stored one', async () => {
    const ctx = { data: tmp() }
    const v = createVersions({ ctx })
    await v.beforeUpdate([{ ...plug, version: '1.0.0' }], byId)
    await v.beforeUpdate([{ ...plug, version: '1.1.0' }], byId)
    // On 1.2.0; the rollback to 1.1.0 ended as a manual step.
    expect(await v.check([{ ...plug, version: '1.2.0' }], byId)).toBe(false)
    expect(v.previous(plug.key)?.version).toBe('1.1.0')
    // The user downloaded 1.1.0: the next read removes the used one and "Voltar" offers 1.0.0.
    expect(await v.check([{ ...plug, version: '1.1.0' }], byId)).toBe(true)
    expect(v.previous(plug.key)?.version).toBe('1.0.0')
    expect(createVersions({ ctx }).previous(plug.key)?.version).toBe('1.0.0')
  })

  test('the version being stored for an update does not leave during a read in the middle', async () => {
    let loose: (() => void) | null = null
    const exec = { tool: () => new Promise((r) => (loose = () => r({ code: 0, err: '', out: 'kokoro==0.9.1\n' }))) }
    const v = createVersions({ ctx: { data: tmp() }, exec: exec as never })
    const currentPlug = { ...plug, version: '1.0.0' }
    // Stores the plugin (right away) and waits for the folder's pip.
    const storing = v.beforeUpdate([currentPlug, folder], byId)
    await new Promise((r) => setTimeout(r, 10))
    expect(await v.check([currentPlug], byId)).toBe(false)
    loose!()
    await storing
    expect(v.previous(plug.key)?.version).toBe('1.0.0')
  })

  test('an update stored in the middle of the check does not leave because of the read from before it', async () => {
    let hold: Promise<void> | null = null
    const exec = { tool: async () => (await hold, { code: 0, err: '', out: 'kokoro==0.9.2\nsoundfile==0.12.1\n' }) }
    const v = createVersions({ ctx: { data: tmp() }, exec: exec as never })
    await v.beforeUpdate([folder, { ...plug, version: '0.9.0' }], byId)
    const currentPlug = { ...plug, version: '1.0.0' }
    // The read (plugin on 1.0.0) waits for the folder's pip; meanwhile, the plugin update stores 1.0.0.
    let release: (() => void) | null = null
    hold = new Promise((r) => (release = r))
    const checking = v.check([folder, currentPlug], byId)
    await new Promise((r) => setTimeout(r, 10))
    hold = null
    await v.beforeUpdate([currentPlug], byId)
    release!()
    await checking
    expect(v.previous(plug.key)?.version).toBe('1.0.0')
  })

  test('a folder with a different pip already read: does not read the pip again until .venv changes', async () => {
    const dir = tmp()
    const sp = join(dir, '.venv', 'lib', 'python3.12', 'site-packages')
    mkdirSync(sp, { recursive: true })
    const here: Entry = { ...folder, path: dir }
    let kv = '0.9.1'
    let reads = 0
    const exec = { tool: async () => (reads++, { code: 0, err: '', out: `kokoro==${kv}\nsoundfile==0.12.1\n` }) }
    const v = createVersions({ ctx: { data: tmp() }, exec: exec as never })
    await v.beforeUpdate([here], byId)
    // Updated to 0.9.2: the first read sees a different pip and the following ones do not even call uv.
    kv = '0.9.2'
    reads = 0
    utimesSync(sp, new Date(1_000_000), new Date(1_000_000))
    expect(await v.check([here], byId)).toBe(false)
    expect(await v.check([here], byId)).toBe(false)
    expect(reads).toBe(1)
    expect(v.previous(here.key)?.pip?.kokoro).toBe('0.9.1')
    // The user went back to 0.9.1 outside the app: site-packages changed, the pip is read again and the stored one leaves.
    kv = '0.9.1'
    utimesSync(sp, new Date(2_000_000), new Date(2_000_000))
    expect(await v.check([here], byId)).toBe(true)
    expect(reads).toBe(2)
    expect(v.previous(here.key)).toBeNull()
  })

  test('what\'s new by commit starts at the commit in use, not at the one stored before the last update', async () => {
    const v = createVersions({ ctx: { data: tmp() } })
    await v.beforeUpdate([{ ...skill, itemId: 'x', commit: NEW }], byId)
    const c = await whatsNew({ ...skill, commit: SHA }, byId.x, { status: 'update', latest: '3333333' }, v.previous(skill.key), undefined, 'pt')
    expect(c?.compare).toBe(`https://github.com/dono/x/compare/${SHA}...3333333`)
    const without = await whatsNew({ ...skill, commit: undefined }, byId.x, { status: 'update', latest: '3333333' }, v.previous(skill.key), undefined, 'pt')
    expect(without?.compare).toBe(`https://github.com/dono/x/compare/${NEW}...3333333`)
  })

  test('what\'s new for a finished job (Fila): starts at the version stored before the update', async () => {
    const v = createVersions({ ctx: { data: tmp() } })
    // On NEW, updated to SHA: the stored one is NEW and the one in use, SHA.
    await v.beforeUpdate([{ ...skill, itemId: 'x', commit: NEW }], byId)
    const after = { ...skill, commit: SHA }
    const done = await whatsNew(after, byId.x, { status: 'current' }, v.previous(skill.key), undefined, 'pt')
    expect(done?.compare).toBe(`https://github.com/dono/x/compare/${NEW}...HEAD`)
    // Before the check runs again, the status still says "atualizar" to the version already in use.
    const stillOld = await whatsNew(after, byId.x, { status: 'update', latest: SHA.slice(0, 7) }, v.previous(skill.key), undefined, 'pt')
    expect(stillOld?.compare).toBe(`https://github.com/dono/x/compare/${NEW}...${SHA.slice(0, 7)}`)
    // With no stored version, the one in use counts.
    expect((await whatsNew(after, byId.x, { status: 'current' }, null, undefined, 'pt'))?.compare).toBe(`https://github.com/dono/x/compare/${SHA}...HEAD`)
  })

  test('what\'s new by version: the "de" follows the same rule', async () => {
    const v = createVersions({ ctx: { data: tmp() } })
    await v.beforeUpdate([{ ...plug, version: '1.0.0' }], byId)
    const pending = await whatsNew({ ...plug, version: '1.1.0' }, byId.x, { status: 'update', latest: '1.2.0' }, v.previous(plug.key), undefined, 'pt')
    expect(pending?.from).toBe('1.1.0')
    const done = await whatsNew({ ...plug, version: '1.1.0' }, byId.x, { status: 'current', latest: '1.1.0' }, v.previous(plug.key), undefined, 'pt')
    expect(done?.from).toBe('1.0.0')
  })
})

describe('previous versions in the agent (queue and read of what is installed)', () => {
  const C0 = 'a'.repeat(40)
  const C1 = 'b'.repeat(40)
  const C2 = 'c'.repeat(40)
  const KEY = 'skill:x'

  /** The agent in a fake home, with an empty PATH (no real command runs) and skill x on some commit. */
  function agent(home: string, o: { npmLs?: () => Promise<void> | null } = {}) {
    const ctx = createEnv({ home: home, os: 'linux', env: {} })
    const real = createExec({ os: ctx.os, env: {}, home: home, path: tempFolder('sa-path-') })
    // With `npmLs`, the read of the programs (the fake `npm ls`) waits for the promise it returns.
    const exec: typeof real = !o.npmLs
      ? real
      : {
          ...real,
          has: (cmd: string) => cmd === 'npm' || real.has(cmd),
          tool: async (cmd, args = [], opts) => (cmd === 'npm' && args[0] === 'ls' ? (await o.npmLs!(), { code: 0, out: '{}', err: '' }) : real.tool(cmd, args, opts)),
        }
    let notify: (() => void) | null = null
    const c = createController({
      ctx, here: home, settings: createSettings(ctx), registry: createRegistry(ctx), lang: () => 'pt', version: '0.0.0', emit: () => {},
      fetch: async () => new Response('', { status: 404 }), openUrl: () => {}, trash: async () => false, exec, onChanged: () => notify?.(),
    })
    /** Waits for the end of what comes after the next job (the rescan). */
    const afterJob = () => new Promise<void>((r) => (notify = r))
    return { c, ctx, afterJob }
  }
  function skillNoCommit(home: string, commit: string) {
    const dir = join(home, '.claude', 'skills', 'x')
    mkdirSync(join(dir, '.git'), { recursive: true })
    writeFileSync(join(dir, 'SKILL.md'), '---\nname: x\ndescription: teste\n---\n')
    writeFileSync(join(dir, '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/dono/x.git\n')
    writeFileSync(join(dir, '.git', 'HEAD'), commit + '\n')
  }
  /** Stores versions C0 and C1 (C1 on top), as two updates done. */
  async function withHistory(c: ReturnType<typeof agent>['c'], home: string) {
    skillNoCommit(home, C0)
    await c.rescan()
    await c.versions.beforeUpdate(c.entries, c.index.byId)
    skillNoCommit(home, C1)
    await c.rescan()
    await c.versions.beforeUpdate(c.entries, c.index.byId)
  }

  test('an update that ends without changing the commit: the stored one leaves and the useful one goes back to the top', async () => {
    const home = tmp()
    const { c, afterJob } = agent(home)
    await withHistory(c, home)
    expect(c.versions.previous(KEY)?.commit).toBe(C1)
    // A read in the middle, with the job still in the queue, does not touch the stored one.
    let release: (() => void) | null = null
    c.jobs.add({ kind: 'update', title: 'x', targets: [KEY], steps: [{ k: 'fn', label: 'git pull', run: () => new Promise((r) => (release = () => r({ ok: false }))) }] })
    await new Promise((r) => setTimeout(r, 20))
    await c.rescan()
    expect(c.versions.previous(KEY)?.commit).toBe(C1)
    const end = afterJob()
    release!()
    await end
    expect(c.versions.previous(KEY)?.commit).toBe(C0)
  })

  test('an update cancelled in the queue: the stored one leaves as soon as it leaves the queue', async () => {
    const home = tmp()
    const { c, afterJob } = agent(home)
    await withHistory(c, home)
    let release: (() => void) | null = null
    c.jobs.add({ kind: 'enable', title: 'outra', steps: [{ k: 'fn', label: 'espera', run: () => new Promise((r) => (release = () => r({ ok: true }))) }] })
    const job = c.jobs.add({ kind: 'update', title: 'x', targets: [KEY], steps: [{ k: 'fn', label: 'git pull', run: () => ({ ok: true }) }] })
    await new Promise((r) => setTimeout(r, 20))
    const end = afterJob()
    expect(c.jobs.cancel(job.id)).toBe(true)
    await end
    expect(c.versions.previous(KEY)?.commit).toBe(C0)
    release!()
  })

  test('an update that ends in the middle of a read: the version stored before it stays', async () => {
    const home = tmp()
    let hold: Promise<void> | null = null
    const { c, afterJob } = agent(home, { npmLs: () => hold })
    await withHistory(c, home)
    let releaseJob: (() => void) | null = null
    c.jobs.add({ kind: 'update', title: 'x', targets: [KEY], steps: [{ k: 'fn', label: 'git pull', run: () => new Promise((r) => (releaseJob = () => (skillNoCommit(home, C2), r({ ok: true })))) }] })
    await new Promise((r) => setTimeout(r, 20))
    // Scan: the read sees the skill on C1 and waits for `npm ls`; meanwhile, the update goes to C2 and finishes.
    let releaseNpm: (() => void) | null = null
    hold = new Promise((r) => (releaseNpm = r))
    const reading = c.rescan()
    await new Promise((r) => setTimeout(r, 20))
    const end = afterJob()
    releaseJob!()
    await new Promise((r) => setTimeout(r, 20))
    hold = null
    releaseNpm!()
    await reading
    await end
    expect(c.entries.find((e) => e.key === KEY)?.commit).toBe(C2)
    expect(c.versions.previous(KEY)?.commit).toBe(C1)
  })

  test('the agent restarted with the update lost: the first read removes the stored one', async () => {
    const home = tmp()
    await withHistory(agent(home).c, home)
    const { c } = agent(home)
    expect(c.versions.previous(KEY)?.commit).toBe(C1)
    await c.rescan()
    expect(c.versions.previous(KEY)?.commit).toBe(C0)
  })

  test('rollback with an ok result: only the used version leaves (the read after it does not remove one more)', async () => {
    const home = tmp()
    const { c, afterJob } = agent(home)
    await withHistory(c, home)
    skillNoCommit(home, C2)
    await c.rescan()
    const end = afterJob()
    c.jobs.add({ kind: 'rollback', title: 'x', targets: [KEY], steps: [{ k: 'header', key: KEY, label: 'x' }, { k: 'fn', label: 'git reset', run: () => (skillNoCommit(home, C1), { ok: true }) }] })
    await end
    expect(c.versions.previous(KEY)?.commit).toBe(C0)
  })

  test('rollback done by the person: the next read removes the version already in use', async () => {
    const home = tmp()
    const { c } = agent(home)
    await withHistory(c, home)
    // Really updated from C1 to C2: the stored one stays.
    skillNoCommit(home, C2)
    await c.rescan()
    expect(c.versions.previous(KEY)?.commit).toBe(C1)
    // The user went back to C1 outside the app: "Voltar" now offers C0.
    skillNoCommit(home, C1)
    await c.rescan()
    expect(c.versions.previous(KEY)?.commit).toBe(C0)
  })
})
