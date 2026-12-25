// The Git backup from the window (spec manager/git-backup-screen.md): every plan needs the key, nothing is sent or brought
// without the plan the person saw, and the checks before it. With fake homes and a bare repository in a temporary folder:
// the network, the person's git configuration and the real ~/.specialist-agent are not touched.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { systemGit } from '@specialist-agent/core/node/git-backup'
import type { GitBackupInfo, GitPullResult, GitPushResult, GitSent } from '../../src/shared/types'
import type { PolicyFiles } from '../../src/shared/policy'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { runTool } from '../../src/agent/tools'
import { fakeHome, put, skill } from '../fake-home'

const SKILL = 'claude:skill:remotion-video'
const NOTES = 'claude:skill:notes'
const PUBLIC = [{ id: 'video-skill', name: 'Video skill', kind: 'skill', repo: 'acme/video', i: { t: 'skilldir', url: 'https://github.com/acme/video', dir: 'remotion-video' } }]

/** One computer, with two skills in its library when `stored`. */
function computer({ stored = true, items = PUBLIC as object[] } = {}) {
  const f = fakeHome()
  const config = join(f.root, 'gitconfig')
  writeFileSync(config, '[user]\n\tname = Ana\n\temail = ana@example.com\n[init]\n\tdefaultBranch = main\n')
  const git = systemGit({ ...process.env, HOME: f.home, USERPROFILE: f.home, GIT_CONFIG_GLOBAL: config, GIT_CONFIG_NOSYSTEM: '1' })
  const ctx = createEnv({ home: f.home, os: process.platform === 'win32' ? 'win' : 'linux', env: {} })
  const ctl = createContextController({ home: f.home, project: null, env: {}, catalog: null })
  if (stored) {
    put(join(f.home, '.claude', 'skills', 'notes', 'SKILL.md'), skill('notes', 'Takes notes.'))
    ctl.store([SKILL, NOTES], { ai: 'claude', noRouter: true })
  }
  const state = { jobs: false, held: false, heldIn: [] as boolean[], unread: false, policy: { files: [], sources: [] } as PolicyFiles, tools: [] as string[] }
  const c = { catalog: { items, packs: [] }, entryByKey: () => null, index: { byId: {} }, installedIndex: { byId: {} }, jobs: { busy: () => state.jobs, hold: async (fn: () => Promise<unknown>) => ((state.held = true), fn().finally(() => (state.held = false))) }, projectFolders: () => [], privateUnread: () => state.unread }
  const tool = async (task: Parameters<typeof runTool>[0]) => {
    state.tools.push(task.tool)
    state.heldIn.push(state.held)
    return structuredClone(await runTool(structuredClone(task), git))
  }
  const rpc = createRpc({ c, ctx, settings: { get: () => ({ lang: 'en' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'en', policy: { read: () => state.policy }, tool } as never)
  const call = <T>(method: string, args: unknown[] = [], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<T>
  return { ...f, git, state, call, library: () => ctl.library.read().stored.map((s) => s.id), storedPath: (id: string) => ctl.library.read().stored.find((s) => s.id === id)!.storedPath! }
}

function bare(f: ReturnType<typeof computer>) {
  const url = join(f.root, 'backup.git')
  expect(f.git(['init', '--bare', '--quiet', '-b', 'main', url]).code).toBe(0)
  return url
}

const planOf = <R extends { ok: boolean }>(r: R) => {
  if (!r.ok || !('plan' in r)) throw new Error(JSON.stringify(r))
  return r as R & { plan: NonNullable<Extract<R, { plan: unknown }>['plan']>; state: string }
}
async function sendAll(f: ReturnType<typeof computer>, url: string) {
  const { plan } = planOf(await f.call<GitPushResult>('gitPush', [url, null]))
  return f.call<GitPushResult>('gitPush', [url, plan.sent])
}

describe('the Git backup', { timeout: 120_000 }, () => {
  test('before the first send there is no repository; a plan needs the key and a well-formed argument (R2, R4)', async () => {
    const a = computer()
    expect(await a.call<GitBackupInfo>('gitBackup', [], false)).toEqual({ ok: true, remote: null, commits: [] })
    for (const [m, args] of [['gitPush', ['git@h:x', null]], ['gitPull', [null, null]]] as const) await expect(a.call(m, [...args], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    for (const bad of [{ at: 'now', mark: '0'.repeat(64) }, { at: new Date().toISOString(), mark: 'x' }, 'x']) await expect(a.call('gitPush', [null, bad])).rejects.toMatchObject({ name: 'ArgumentError' })
    await expect(a.call('gitPull', [null, 'x'])).rejects.toMatchObject({ name: 'ArgumentError' })
    expect(a.state.tools).toEqual(['gitInfo'])
    expect(await a.call('gitPush', [null, null])).toMatchObject({ ok: false, error: 'noUrl' })
    expect(await a.call('gitPush', ['https://ana:secret@h/x', null])).toMatchObject({ ok: false, error: 'url' })
  })

  test('a send goes only after the plan, and only while it is still the plan (R4, R5)', async () => {
    const a = computer()
    const url = bare(a)
    const first = planOf(await a.call<GitPushResult>('gitPush', [url, null]))
    expect(first).toMatchObject({ state: 'plan', plan: { privacy: 'unknown', branch: 'main', removed: [], changed: [] } })
    expect(first.plan.added.map((x) => x.id)).toContain(SKILL)
    expect(a.git(['-C', url, 'rev-parse', '--verify', 'main']).code).not.toBe(0)

    // Something changed in the library since: nothing is sent, and the new plan comes back.
    const file = join(a.storedPath(NOTES), 'SKILL.md')
    writeFileSync(file, `${readFileSync(file, 'utf8')}More.\n`)
    const again = planOf(await a.call<GitPushResult>('gitPush', [url, first.plan.sent]))
    expect(again).toMatchObject({ state: 'plan', changed: true })
    expect(a.git(['-C', url, 'rev-parse', '--verify', 'main']).code).not.toBe(0)

    const sent = await a.call<GitPushResult>('gitPush', [url, again.plan.sent])
    expect(sent).toMatchObject({ ok: true, state: 'sent', items: 2, commit: expect.stringMatching(/^[0-9a-f]{7}$/) })
    expect(a.git(['-C', url, 'show', 'main:manifest.json']).out).toContain(SKILL)

    // The address is kept, the history shows the send, and there is nothing else to send.
    expect(await a.call<GitBackupInfo>('gitBackup', [], false)).toMatchObject({ ok: true, remote: expect.stringContaining('backup.git'), commits: [{ lines: expect.arrayContaining([`+ ${SKILL}`]) }] })
    expect(await a.call('gitPush', [null, null])).toMatchObject({ ok: true, state: 'same' })
  })

  test('a pull on another computer goes into the library, never over what is there (R7)', async () => {
    const a = computer()
    const url = bare(a)
    expect(await sendAll(a, url)).toMatchObject({ state: 'sent' })
    const b = computer({ stored: false })
    const { plan, state } = planOf(await b.call<GitPullResult>('gitPull', [url, null]))
    expect(state).toBe('plan')
    expect(plan.items.find((i) => i.id === NOTES)).toMatchObject({ status: 'imported' })
    expect(b.library()).toEqual([])
    expect(await b.call('gitPull', [url, '0'.repeat(64)])).toMatchObject({ state: 'plan', changed: true })
    expect(b.library()).toEqual([])
    // The library is written in the thread of git, and no job starts meanwhile.
    expect(b.state.heldIn).toEqual([false, true])
    expect(await b.call('gitPull', [url, plan.mark])).toMatchObject({ ok: true, state: 'done' })
    expect([b.state.heldIn, b.state.held]).toEqual([[false, true, true], false])
    expect(b.library()).toContain(NOTES)
    expect(await b.call('gitPull', [null, null])).toMatchObject({ ok: true, state: 'nothing' })
  })

  test('another version of an item here comes in only when the window asks for it (R7)', async () => {
    const a = computer()
    const url = bare(a)
    await sendAll(a, url)
    const b = computer()
    const file = join(b.storedPath(NOTES), 'SKILL.md')
    writeFileSync(file, `${readFileSync(file, 'utf8')}Mine.\n`)
    const notes = () => b.library().filter((id) => id === NOTES).length
    const first = await b.call<GitPullResult>('gitPull', [url, null, false])
    expect(first).toMatchObject({ ok: true, state: 'nothing', plan: { different: false, items: expect.arrayContaining([expect.objectContaining({ id: NOTES, status: 'different' })]) } })
    expect(notes()).toBe(1)
    const { plan } = planOf(await b.call<GitPullResult>('gitPull', [url, null, true]))
    expect(plan).toMatchObject({ different: true, changes: true })
    expect(plan.items.find((i) => i.id === NOTES)).toMatchObject({ status: 'imported' })
    // The mark is of the plan with the other version: without asking for it, nothing comes in.
    await b.call('gitPull', [url, plan.mark, false])
    expect(notes()).toBe(1)
    expect(await b.call('gitPull', [url, plan.mark, true])).toMatchObject({ ok: true, state: 'done' })
    expect(notes()).toBe(2)
    expect(readFileSync(file, 'utf8')).toContain('Mine.')
    expect(await b.call('gitPull', [url, null, true])).toMatchObject({ ok: true, state: 'nothing' })
  })

  test('what the policy refuses and what curation blocked stays out, with the reason; a risk is named (R7)', async () => {
    const a = computer()
    const url = bare(a)
    await sendAll(a, url)
    const b = computer({ stored: false })
    b.state.policy = { files: [], sources: [{ scope: 'machine', file: 'policy.json', policy: { version: 1, forbidden: { items: ['video-skill'], owners: [] }, required: [] } }] }
    expect(planOf(await b.call<GitPullResult>('gitPull', [url, null])).plan.refused).toMatchObject([{ id: SKILL, by: 'policy', why: { en: 'the item is forbidden' } }])
    const reviewed = (blocked: boolean) => [{ ...PUBLIC[0], security: { level: 'risk', reviewed: { level: 'risk', blocked, note: 'motivo', noteEn: 'reason' } } }]
    const c = computer({ stored: false, items: reviewed(true) })
    expect(planOf(await c.call<GitPullResult>('gitPull', [url, null])).plan.refused).toMatchObject([{ id: SKILL, by: 'curation', why: { pt: 'motivo', en: 'reason' } }])
  })

  test('an invalid policy, an unread private catalog, a job and another send stop it before git runs (R6)', async () => {
    const a = computer()
    const url = bare(a)
    a.state.jobs = true
    expect(await a.call('gitPush', [url, null])).toMatchObject({ ok: false, error: 'jobs' })
    a.state.jobs = false
    a.state.unread = true
    expect(await a.call('gitPush', [url, null])).toMatchObject({ ok: false, error: 'private' })
    a.state.unread = false
    a.state.policy = { files: [{ scope: 'machine', file: join(a.home, 'policy.json'), sha256: null, valid: false, problems: [] }], sources: [] }
    for (const m of ['gitPush', 'gitPull']) expect(await a.call(m, [url, null])).toMatchObject({ ok: false, error: 'policy', detail: '~/policy.json' })
    a.state.policy = { files: [], sources: [] }
    expect(a.state.tools).toEqual([])
    const [one, two] = await Promise.all([a.call('gitPush', [url, null]), a.call('gitPull', [url, null])])
    expect(one).toMatchObject({ ok: true })
    expect(two).toMatchObject({ ok: false, error: 'busy' })
    expect(existsSync(join(a.home, '.specialist-agent', 'git-backup.json'))).toBe(false)
  })

  test('a private item never goes, and the error of git comes back as its code (R6, R8)', async () => {
    const own = { id: 'acme-notes', name: 'Acme notes', kind: 'skill', private: true, i: { t: 'skilldir', url: 'https://git.example/acme', dir: 'notes' } }
    const a = computer({ items: [own] })
    const url = bare(a)
    const { plan } = planOf(await a.call<GitPushResult>('gitPush', [url, null]))
    expect(plan.leftOut).toContainEqual(expect.objectContaining({ id: NOTES, reason: 'private' }))
    expect(plan.added.map((x) => x.id)).not.toContain(NOTES)
    await a.call('gitPush', [url, plan.sent satisfies GitSent])
    expect(a.git(['-C', url, 'log', '-p', '--all', '--text']).out).not.toContain('notes')
    expect(await a.call('gitPush', [join(a.root, 'other.git'), null])).toMatchObject({ ok: false, error: 'otherUrl' })
    expect(await computer().call('gitPull', [join(a.root, 'missing.git'), null])).toMatchObject({ ok: false, error: 'git', detail: expect.stringMatching(/repository/i) })
  })
})
