// The "Hooks e permissões" calls in the agent (spec manager/hooks-and-permissions.md): reading needs no key and writes
// nothing; switching off and on only with the window key, as a queue job whose step stashes or restores. On the fake home
// of the core tests with a fake managed policy: the real ~/.claude, ~/.claude.json and managed policy are not touched.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { FAKE_KEYS, createReportHome } from '../../../../packages/core/test/report-home'
import { snapshot } from '../../../../packages/core/test/fake-home'
import type { HooksView } from '../../src/shared/types'
import { createEnv } from '../../src/agent/env'
import { createHooks, foldersToRead } from '../../src/agent/hooks'
import type { RunStep } from '../../src/agent/jobs'
import { createRpc } from '../../src/agent/rpc'
import { createUsage } from '../../src/agent/usage'
import { tempFolder } from '../temp-folder'

type Added = { kind: string; title: string; steps: RunStep[]; targets: string[]; meta: Record<string, unknown> }

function agent(lang: 'pt' | 'en' = 'pt') {
  const f = createReportHome()
  const ctx = createEnv({ home: f.home, os: 'linux', env: {} })
  let folders: string[] = [f.project]
  const added: Added[] = []
  const c = { jobs: { add: (j: Added) => (added.push(j), { id: String(added.length), ...j }) }, projectFolders: () => folders }
  const hooks = createHooks({ ctx, projects: () => c.projectFolders(), managedSettings: [f.managed] })
  const settings = { get: () => ({ lang }) }
  const rpc = createRpc({ c, ctx, settings, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => lang, hooks } as never)
  const call = (method: string, args: unknown[] = [], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<unknown>
  const view = () => call('hooksAndPermissions', [], false) as Promise<HooksView>
  /** Runs the job's steps as the queue would, and keeps what they logged. */
  async function run(job: Added) {
    const lines: string[] = []
    let ok = true
    for (const s of job.steps) if (s.run) ok = ((await s.run((t) => lines.push(t), {} as never)) as { ok?: boolean } | null)?.ok !== false && ok
    return { ok, log: lines.join('\n') }
  }
  return { f, call, view, added, run, setFolders: (x: string[]) => (folders = x) }
}

const userSettings = (home: string) => join(home, '.claude', 'settings.json')

describe('hooksAndPermissions (R1, R2)', () => {
  test('reads with no key and writes nothing; secrets masked and paths with ~', async () => {
    const { f, view } = agent()
    const before = snapshot(f.root)
    const v = await view()
    expect(v.hooks.find((h) => h.event === 'PreToolUse')).toMatchObject({ source: 'user', file: '~/.claude/settings.json', stashable: true, plainSecret: true })
    expect(v.permissions.find((p) => p.rule === 'Bash')).toMatchObject({ broad: true })
    expect(v.modes[0]).toMatchObject({ bypass: true })
    for (const s of Object.values(FAKE_KEYS)) expect(JSON.stringify(v)).not.toContain(s)
    expect(snapshot(f.root)).toEqual(before)
  })

  test('the project folders of the usage index are read, and no other', async () => {
    const { view, setFolders } = agent()
    expect(await view()).toMatchObject({ projects: 1 })
    expect((await view()).hooks.some((h) => h.source === 'project')).toBe(true)
    setFolders([])
    const none = await view()
    expect(none.projects).toBe(0)
    expect(none.hooks.some((h) => h.source === 'project')).toBe(false)
    expect(none.permissions.some((p) => p.source === 'local')).toBe(false)
  })

  test('the home folder is not read as a project: the user entries appear once and it does not count', async () => {
    const { f, view, setFolders } = agent()
    const once = await view()
    // Claude Code run in ~ puts the home folder in the usage index, with a trailing separator or not.
    setFolders([f.home, f.project, join(f.home, '.')])
    const v = await view()
    expect(v.projects).toBe(1)
    expect(v.hooks.map((h) => h.id).sort()).toEqual(once.hooks.map((h) => h.id).sort())
    expect(v.permissions.map((p) => p.id).sort()).toEqual(once.permissions.map((p) => p.id).sort())
    expect(v.hooks.filter((h) => h.event === 'PreToolUse' && h.source === 'user')).toHaveLength(1)
  })

  test('a folder that no longer exists is not read nor counted', async () => {
    const { f, view, setFolders } = agent()
    setFolders([f.project, join(f.root, 'worktree-apagado')])
    expect((await view()).projects).toBe(1)
  })
})

describe('foldersToRead (R1)', () => {
  const ctx = { home: '/h', claudeDir: '/cfg/.claude' }
  test('skips the home folder, the folder whose .claude is the user\'s, repeats and missing folders', () => {
    const exists = (d: string) => d !== '/gone'
    expect(foldersToRead(['/h', '/h/', '/cfg', '/dev/loja', '/dev/loja', '/gone'], ctx, exists)).toEqual(['/dev/loja'])
  })

  test('whether a folder exists is asked at most once a minute', () => {
    const f = createReportHome()
    const dir = join(f.root, 'worktree')
    mkdirSync(dir)
    let clock = 0
    const hooks = createHooks({ ctx: createEnv({ home: f.home, os: 'linux', env: {} }), projects: () => [dir], managedSettings: [f.managed], now: () => clock })
    expect(hooks.read('pt').projects).toBe(1)
    rmSync(dir, { recursive: true })
    clock += 30_000
    expect(hooks.read('pt').projects).toBe(1)
    clock += 31_000
    expect(hooks.read('pt').projects).toBe(0)
  })
})

describe('settingOff and settingOn (R6, R7)', () => {
  test('without the window key: refused, no job, nothing changed', async () => {
    const { f, call, view, added } = agent()
    const id = (await view()).hooks.find((h) => h.event === 'PreToolUse')!.id
    const before = snapshot(f.root)
    await expect(call('settingOff', [id], false)).rejects.toThrow('confirm')
    await expect(call('settingOn', [id], false)).rejects.toThrow('confirm')
    expect(added).toEqual([])
    expect(snapshot(f.root)).toEqual(before)
  })

  test('with the key: one job each, whose step stashes and restores byte for byte', async () => {
    const { f, call, view, added, run } = agent()
    const file = userSettings(f.home)
    const text = readFileSync(file, 'utf8')
    const id = (await view()).hooks.find((h) => h.event === 'PreToolUse')!.id
    const job = await call('settingOff', [id])
    expect(job).toMatchObject({ kind: 'disable', targets: [`setting:${id}`], title: 'Desligar PreToolUse (Bash)', meta: { source: 'window' } })
    // Nothing changes before the queue runs the job.
    expect(readFileSync(file, 'utf8')).toBe(text)
    const off = await run(added[0]!)
    expect(off.ok).toBe(true)
    expect(off.log).toContain('~/.claude/settings.json')
    expect(readFileSync(file, 'utf8')).not.toContain('curl')
    const v = await view()
    expect(v.stashed.map((s) => s.id)).toEqual([id])
    for (const s of Object.values(FAKE_KEYS)) expect(JSON.stringify(v)).not.toContain(s)

    expect(await call('settingOn', [id])).toMatchObject({ kind: 'enable', targets: [`setting:${id}`] })
    const on = await run(added[1]!)
    expect(on.ok).toBe(true)
    expect(on.log).toContain('exatamente como estava')
    expect(readFileSync(file, 'utf8')).toBe(text)
    expect((await view()).stashed).toEqual([])
  })

  test('an id not in the read, not switchable or not switched off adds no job; an id outside the format is refused', async () => {
    const { call, view, added } = agent()
    const v = await view()
    expect(await call('settingOff', ['hook:user:00000000:PreToolUse:0.0:00000000'])).toBeNull()
    expect(await call('settingOff', [v.hooks.find((h) => h.source === 'managed')!.id])).toBeNull()
    expect(await call('settingOff', [v.permissions.find((p) => p.source === 'managed')!.id])).toBeNull()
    expect(await call('settingOn', [v.hooks.find((h) => h.event === 'PreToolUse')!.id])).toBeNull()
    expect(added).toEqual([])
    await expect(call('settingOff', ['../../.claude/settings.json'])).rejects.toThrow()
    await expect(call('settingOn', [{ id: 'x' }])).rejects.toThrow()
    expect(added).toEqual([])
  })

  test('in English, the job title and its line are in English', async () => {
    const { call, view, added, run } = agent('en')
    const rule = (await view()).permissions.find((p) => p.rule === 'Read(./src/**)')!
    expect(await call('settingOff', [rule.id])).toMatchObject({ title: 'Switch off Read(./src/**)' })
    expect((await run(added[0]!)).log).toContain('The rest of the file stayed the same.')
  })
})

describe('an unreadable file (R8)', () => {
  test('a job into a file that became unreadable fails, logs no piece of it and leaves it untouched', async () => {
    const { f, call, view, added, run } = agent()
    const file = userSettings(f.home)
    const id = (await view()).hooks.find((h) => h.event === 'PreToolUse')!.id
    await call('settingOff', [id])
    const broken = `{ "hooks": ${FAKE_KEYS.anthropic}`
    writeFileSync(file, broken)
    const r = await run(added[0]!)
    expect(r.ok).toBe(false)
    expect(r.log).not.toContain(FAKE_KEYS.anthropic)
    expect(r.log).not.toContain('"hooks"')
    expect(readFileSync(file, 'utf8')).toBe(broken)
    // The read lists it with a fixed reason, and nothing of it can be switched off.
    const v = await view()
    expect(v.unreadable).toEqual([{ file: '~/.claude/settings.json', error: expect.stringContaining('JSON inválido') }])
    expect(await call('settingOff', [id])).toBeNull()
  })

  test('a restore into a file that became unreadable fails, and the entry stays switched off', async () => {
    const { f, call, view, added, run } = agent()
    const file = userSettings(f.home)
    const id = (await view()).permissions.find((p) => p.rule === 'WebFetch')!.id
    await call('settingOff', [id])
    expect((await run(added[0]!)).ok).toBe(true)
    await call('settingOn', [id])
    writeFileSync(file, '{ not json')
    const r = await run(added[1]!)
    expect(r.ok).toBe(false)
    expect(r.log).not.toContain('not json')
    expect(readFileSync(file, 'utf8')).toBe('{ not json')
    expect((await view()).stashed.map((s) => s.id)).toEqual([id])
  })
})

describe('the usage index folders (usage.md R23)', () => {
  test('projectFolders: each folder of the index once, also from a session that only called built-in tools', () => {
    const root = tempFolder('sa-ganchos-uso-')
    const ctx = { projectsDir: join(root, 'projects'), usageFile: join(root, 'usage.json') }
    const dir = join(ctx.projectsDir, '-proj')
    mkdirSync(dir, { recursive: true })
    const now = Date.now()
    const line = (cwd: string) => JSON.stringify({ type: 'assistant', cwd, timestamp: new Date(now - 864e5).toISOString(), message: { content: [{ type: 'tool_use', name: 'Read', input: {} }] } }) + '\n'
    const store = join(root, 'dev', 'loja')
    const site = join(root, 'dev', 'site')
    writeFileSync(join(dir, 'a.jsonl'), line(store))
    writeFileSync(join(dir, 'b.jsonl'), line(store))
    writeFileSync(join(dir, 'c.jsonl'), line(site))
    const u = createUsage(ctx)
    u.refresh({ now })
    expect(u.projectFolders().sort()).toEqual([store, site].sort())
    // A built-in tool counts nothing in the usage.
    expect(u.totals(30, now).count).toEqual({})
  })
})
