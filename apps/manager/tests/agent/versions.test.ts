// Roll back, skip version and what's new: what is stored before updating, the rollback steps, the warning
// hidden only for the skipped version and the release notes. All with a temporary folder, fake commands and network.
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { decodeCode } from '@specialist-agent/core/codes'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry, StatusInfo } from '../../src/shared/types'
import { createRpc } from '../../src/agent/rpc'
import { versionsFile, capture, withSkipped, rollbackHow, createVersions, whatsNew, pipPackages, rollbackSteps, versionPage, freezeVersions } from '../../src/agent/versions'
import { tempFolder } from '../temp-folder'

const tmp = () => tempFolder('sa-versoes-')
const SHA = '9f2c1ab3d4e5f60718293a4b5c6d7e8f90a1b2c3'
const NEW = '1111111222222233333334444444555555566666'
const T = { rollback: (x: string) => `Voltar ${x}`, rollbackPage: (x: string, v: string) => `Baixe ${v} de ${x}`, replaced: (x: string) => x }
const can = { toggle: true, update: true, remove: true, open: true }
const skill: Entry = { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: 'Roblox', enabled: true, commit: SHA, remote: 'https://github.com/brockmartin/roblox-game-skill.git', path: '/casa/.claude/skills/roblox-game', can }
const npmProg: Entry = { key: 'program:ccusage', source: 'program', id: 'ccusage', itemId: 'ccusage', kind: 'cli', name: 'ccusage', enabled: null, npm: 'ccusage', version: '15.2.0', can }
const folder: Entry = { key: 'folder:kokoro', source: 'folder', id: 'kokoro', itemId: 'kokoro', kind: 'lib', name: 'Kokoro', enabled: null, path: '/casa/SpecialistAgent/kokoro', can }
const plugin: Entry = { key: 'plugin:superpowers@x', source: 'plugin', id: 'superpowers@x', itemId: 'superpowers', kind: 'plugin', name: 'Superpowers', enabled: true, version: '6.3.1', can }
const mcp: Entry = { key: 'mcp:playwright', source: 'mcp', id: 'playwright', itemId: 'playwright-mcp', kind: 'mcp', name: 'Playwright', enabled: true, version: 'latest', can }
const item = (id: string, extra: Partial<CatalogItem> = {}) => ({ id, repo: 'dono/' + id, i: { t: 'cmd', c: [] }, ...extra }) as unknown as CatalogItem
const byId: Record<string, CatalogItem> = {
  roblox: item('roblox', { repo: 'brockmartin/roblox-game-skill' }),
  ccusage: item('ccusage', { repo: 'ryoppippi/ccusage' }),
  kokoro: item('kokoro', { repo: 'hexgrad/kokoro', i: { t: 'pip', dir: 'kokoro', pkgs: '"kokoro>=0.9.4" soundfile' } }),
  superpowers: item('superpowers', { repo: 'obra/superpowers' }),
}

/** Fake uv pip freeze. */
const exec = { tool: async (cmd: string, args: string[]) => ({ code: 0, err: '', out: cmd === 'uv' && args[1] === 'freeze' ? 'Kokoro==0.9.4\nsoundfile==0.12.1\ntorch==2.5.0\n' : '' }) }

describe('what is stored before updating', () => {
  test('commit, npm version and plugin version; "latest" and nothing do not count', () => {
    expect(capture(skill, byId.roblox, { code: 'SA-x' })).toMatchObject({ commit: SHA, version: null, repo: 'brockmartin/roblox-game-skill', code: 'SA-x' })
    expect(capture(npmProg, byId.ccusage, { code: 'SA-x' })).toMatchObject({ npm: 'ccusage', version: '15.2.0' })
    expect(capture(plugin, byId.superpowers, { code: '' })?.version).toBe('6.3.1')
    expect(capture(mcp, null, { code: '' })).toBeNull()
    expect(capture({ ...skill, commit: 'não é commit' }, null, { code: '' })).toBeNull()
  })

  test('pip: only the item\'s packages, with the freeze version', () => {
    expect(pipPackages('"kokoro>=0.9.4" soundfile torch[cuda]==2.5')).toEqual(['kokoro', 'soundfile', 'torch'])
    expect(freezeVersions('Kokoro==0.9.4\nsoundfile==0.12.1\nnumpy==2.0\n', ['kokoro', 'soundfile'])).toEqual({ kokoro: '0.9.4', soundfile: '0.12.1' })
  })

  test('keeps up to 5 per item, with the SA- code of the plan; rollback removes the used one; skip stays written', async () => {
    const ctx = { data: tmp() }
    let day = 1
    const v = createVersions({ ctx, exec: exec as never, now: () => new Date(`2026-11-0${day++}T12:00:00Z`) })
    const code = await v.beforeUpdate([skill, folder], byId)
    expect(decodeCode(code)).toEqual(['roblox', 'kokoro'])
    expect(v.previous(folder.key)?.pip).toEqual({ kokoro: '0.9.4', soundfile: '0.12.1' })
    for (let i = 0; i < 6; i++) await v.beforeUpdate([{ ...skill, commit: String(i).repeat(40) }], byId)
    const saved = JSON.parse(readFileSync(versionsFile(ctx), 'utf8'))
    expect(saved.previous[skill.key]).toHaveLength(5)
    expect(v.previous(skill.key)?.commit).toBe('5'.repeat(40))
    v.markUsed(skill.key)
    expect(v.previous(skill.key)?.commit).toBe('4'.repeat(40))
    v.ignore(plugin.key, '6.4.2')
    expect(createVersions({ ctx }).ignored()).toEqual({ [plugin.key]: '6.4.2' })
    v.ignore(plugin.key, null)
    expect(createVersions({ ctx }).ignored()).toEqual({})
  })
})

describe('roll back version', () => {
  const saved = (e: Entry, extra = {}) => ({ ...capture(e, byId[e.itemId || ''], { code: 'SA-x' })!, ...extra })

  test('git rolls back with reset --keep (nothing is deleted), npm with package@version, pip with the stored versions', () => {
    expect(rollbackHow(saved(skill), skill)).toBe('git')
    expect(rollbackSteps(saved(skill), skill, T)[1]).toMatchObject({ k: 'exec', file: 'git', args: ['-C', expect.stringContaining('roblox-game'), 'reset', '--keep', SHA] })
    expect(rollbackSteps(saved(npmProg), npmProg, T)[1]).toEqual({ k: 'exec', file: 'npm', args: ['install', '-g', 'ccusage@15.2.0'], label: 'Voltar ccusage' })
    const p = { ...capture(folder, byId.kokoro, { code: '', pip: { kokoro: '0.9.4', soundfile: '0.12.1' } })! }
    expect(rollbackHow(p, folder)).toBe('pip')
    expect(rollbackSteps(p, folder, T)[1]).toMatchObject({ k: 'shell', cmd: 'uv pip install --torch-backend=auto "kokoro==0.9.4" "soundfile==0.12.1"', cwd: folder.path })
  })

  test('plugin and program without npm: the version page on GitHub, as a manual step', () => {
    const v = saved(plugin)
    expect(rollbackHow(v, plugin)).toBe('page')
    expect(rollbackSteps(v, plugin, T)[1]).toEqual({ k: 'open', url: versionPage('obra/superpowers', '6.3.1'), label: 'Baixe 6.3.1 de Superpowers' })
    expect(versionPage('obra/superpowers', '6.3.1')).toBe('https://github.com/obra/superpowers/releases?q=6.3.1&expanded=true')
    expect(rollbackHow(v, skill)).toBeNull()
    expect(rollbackHow(null, skill)).toBeNull()
  })
})

describe('skip a version', () => {
  test('hides only the skipped version; the next one notifies again', () => {
    const st: Record<string, StatusInfo> = { a: { status: 'update', latest: '6.4.2' }, b: { status: 'update', latest: '7.0.0' }, c: { status: 'current' } }
    const r = withSkipped(st, { a: '6.4.2', b: '6.4.2', c: '1.0' })
    expect(r.a).toEqual({ status: 'current', latest: '6.4.2', ignored: '6.4.2' })
    expect(r.b.status).toBe('update')
    expect(r.c).toEqual({ status: 'current' })
  })
})

describe('what\'s new', () => {
  test('by commit: comparison link, without calling the network', async () => {
    let called = false
    const c = await whatsNew(skill, byId.roblox, { status: 'update', latest: NEW.slice(0, 7) }, null, async () => ((called = true), new Response('{}')), 'pt')
    expect(c?.compare).toBe(`https://github.com/brockmartin/roblox-game-skill/compare/${SHA}...1111111`)
    expect(called).toBe(false)
  })

  test('by version: Release notes, text only, and a link only to the item\'s own repository', async () => {
    const requests: string[] = []
    const f = async (url: string) => {
      requests.push(url)
      if (url.endsWith('/tags/v6.4.2')) return new Response('', { status: 404 })
      return Response.json({ name: 'v6.4.2', body: '## Novo\n<script>alert(1)</script>- skill nova', html_url: 'https://evil.example/x' })
    }
    const c = await whatsNew(plugin, byId.superpowers, { status: 'update', latest: '6.4.2' }, null, f, 'pt')
    expect(requests).toEqual(['https://api.github.com/repos/obra/superpowers/releases/tags/v6.4.2', 'https://api.github.com/repos/obra/superpowers/releases/tags/6.4.2'])
    expect(c).toMatchObject({ title: 'v6.4.2', to: '6.4.2', url: 'https://github.com/obra/superpowers/releases' })
    expect(c?.notes).toBe('## Novo\nalert(1)- skill nova')
  })

  test('version tags give 404: does not use the latest Release (it would be text from another version)', async () => {
    const requests: string[] = []
    const f = async (url: string) => {
      requests.push(url)
      return url.endsWith('/latest') ? Response.json({ name: 'v9.9.9', body: 'outra versão' }) : new Response('', { status: 404 })
    }
    const c = await whatsNew(plugin, byId.superpowers, { status: 'update', latest: '6.4.2' }, null, f, 'pt')
    expect(requests.some((u) => u.endsWith('/latest'))).toBe(false)
    expect(c).toMatchObject({ to: '6.4.2', notes: null, title: null })
  })

  test('without internet: only the versions link; without a repository: nothing', async () => {
    const c = await whatsNew(plugin, byId.superpowers, { status: 'update', latest: '6.4.2' }, null, undefined, 'en')
    expect(c).toMatchObject({ notes: null, url: 'https://github.com/obra/superpowers/releases' })
    expect(await whatsNew(mcp, null, null, null, undefined, 'pt')).toBeNull()
  })
})

describe('window calls', () => {
  function setup() {
    const versions = createVersions({ ctx: { data: tmp() } })
    const jobs: { kind: string; steps: unknown[]; targets: string[] }[] = []
    const order: string[] = []
    const entries = [skill, plugin]
    const c = {
      index: { byId }, installedIndex: { byId },
      catalog: {},
      hw: null,
      versions: { ...versions, beforeUpdate: async (l: Entry[], b: Record<string, CatalogItem>) => (order.push('guardou'), versions.beforeUpdate(l, b)) },
      entryByKey: (k: string) => entries.find((e) => e.key === k) || null,
      ops: { updateSteps: (e: Entry) => [{ k: 'header', key: e.key, label: e.name }, { k: 'exec', file: 'git', args: ['pull'] }] },
      jobs: { add: (j: { kind: string; steps: unknown[]; targets: string[] }) => (order.push('fila'), jobs.push(j), { id: '1', ...j }) },
      statusInfo: () => ({ status: 'update', latest: '6.4.2' }),
      requests: [] as unknown[][],
      handleRequest(...a: unknown[]) {
        this.requests.push(a)
      },
      pendingRequest: null,
      pushState: () => undefined,
      stateForWindow: () => ({ ok: true }),
    }
    const settings = { get: () => ({ lang: 'pt' }) }
    const rpc = createRpc({ c, ctx: { home: '/no-home' }, settings, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
    // Like the real window: with the window key.
    const windowCall = (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<any>
    return { rpc, jobs, order, versions, windowCall, c }
  }

  test('update stores the version before queueing; rollback uses the stored one', async () => {
    const { jobs, order, windowCall, rpc, c } = setup()
    await windowCall('update', [skill.key])
    expect(order).toEqual(['guardou', 'fila'])
    // Without the window key, a rollback becomes a pending request and nothing goes to the queue.
    await expect(rpc.call('rollback', [skill.key], { languages: [], confirmed: false })).rejects.toThrow('confirm')
    expect(c.requests.at(-1)).toEqual([[skill.key], 'link', 'rollback'])
    expect(jobs).toHaveLength(1)
    const job = await windowCall('rollback', skill.key)
    expect(job?.kind).toBe('rollback')
    expect(jobs.at(-1)!.steps[1]).toMatchObject({ file: 'git', args: expect.arrayContaining(['reset', '--keep', SHA]) })
    expect(await windowCall('rollback', plugin.key)).toBeNull()
  })

  test('skip checks the key and the version', async () => {
    const { rpc, versions, windowCall } = setup()
    // Without the window key, not even the metadata changes (#131).
    await expect(rpc.call('ignoreVersion', [plugin.key, '6.4.2'], { languages: [], confirmed: false })).rejects.toThrow('confirm')
    expect(versions.ignored()).toEqual({})
    await windowCall('ignoreVersion', plugin.key, '6.4.2')
    expect(versions.ignored()).toEqual({ [plugin.key]: '6.4.2' })
    await expect(windowCall('ignoreVersion', plugin.key, '6.4.2; rm -rf /')).rejects.toThrow()
    await expect(windowCall('ignoreVersion', 'nao:existe', '1.0')).rejects.toThrow()
  })
})
