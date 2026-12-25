// The library backup in Drive through the agent (spec manager/drive-backup-and-export.md): the real account and the
// real Drive client over a fake Google and Drive, on fake home folders of the core tests. Nothing leaves the test and
// the real ~/.claude, ~/.claude.json, ~/.cursor, ~/.codex and ~/.specialist-agent are not touched.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { createContextController } from '@specialist-agent/core/node/context-controller'
import { BACKUP_FILE } from '@specialist-agent/sync/drive'
import { URLS } from '@specialist-agent/sync/google'
import { emptyProfile, type Profile } from '@specialist-agent/sync/profile'
import { createFakeHome, snapshot, write } from '../../../../packages/core/test/fake-home'
import { removeTree } from '../../../../packages/core/test/temp-folder'
import { createAccount } from '../../src/agent/account/account'
import { createDriveBackup, type DriveBackupDeps } from '../../src/agent/account/backup'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { ToolError, type RunTool, runTool } from '../../src/agent/tools'
import type { BackupList, BackupResult, RestoreResult } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const STORED = JSON.stringify({ refreshToken: 'r1', user: { id: 'u1', email: 'ana@exemplo.com', name: 'Ana' } })
const DEVICE = 'pc-teste-1'

interface FakeFile {
  name: string
  body: string
  mod: number
  props?: Record<string, string>
}

/** Fake Google sign-in and Drive app folder: list by name, multipart upload with appProperties, download, patch, delete. */
function fakeGoogle() {
  const files = new Map<string, FakeFile>()
  const g = { refuse: false, failList: false, uploads: 0, seq: 0, files }
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } })
  const fetch = (async (url: string, init: RequestInit = {}) => {
    if (url === URLS.token) return json({ access_token: 'a1', expires_in: 3600 })
    if (url === URLS.revoke) return new Response(null, { status: 200 })
    if (g.refuse) return new Response(null, { status: 401 })
    const u = new URL(url)
    const method = init.method || 'GET'
    const id = decodeURIComponent(u.pathname.split('/').pop()!)
    if (u.pathname === '/drive/v3/files' && method === 'GET') {
      if (g.failList) return new Response('', { status: 500 })
      const name = /name = '([^']+)'/.exec(u.searchParams.get('q') || '')?.[1]
      const list = [...files.entries()]
        .filter(([, f]) => !name || f.name === name)
        .sort((a, b) => b[1].mod - a[1].mod)
        .slice(0, Number(u.searchParams.get('pageSize')) || 100)
        .map(([fid, f]) => ({ id: fid, size: String(Buffer.byteLength(f.body)), ...(f.props ? { appProperties: f.props } : {}) }))
      return json({ files: list })
    }
    if (u.pathname.startsWith('/drive/v3/files/') && method === 'GET') {
      const f = files.get(id)
      return f ? new Response(f.body) : new Response('', { status: 404 })
    }
    if (u.pathname.startsWith('/drive/v3/files/') && method === 'DELETE') return (files.delete(id), new Response(null, { status: 204 }))
    if (u.pathname === '/upload/drive/v3/files' && method === 'POST') {
      const parts = String(init.body).split(/\r\n\r\n/)
      const meta = JSON.parse(parts[1]!.split('\r\n')[0]!)
      const body = parts.slice(2).join('\r\n\r\n').replace(/\r\n--[^\r\n]*--$/, '')
      const next = 'f' + ++g.seq
      if (meta.name === BACKUP_FILE) g.uploads++
      files.set(next, { name: meta.name, body, mod: g.seq, ...(meta.appProperties ? { props: meta.appProperties } : {}) })
      return json({ id: next })
    }
    if (u.pathname.startsWith('/upload/drive/v3/files/') && method === 'PATCH') {
      const f = files.get(id)
      if (!f) return new Response('', { status: 404 })
      Object.assign(f, { body: String(init.body), mod: ++g.seq })
      return json({ id })
    }
    return new Response('?', { status: 500 })
  }) as typeof globalThis.fetch
  /** A backup already in Drive, of any computer, with a date. */
  const put = (device: string, at: string, body = '{}') => {
    const fid = 'old' + ++g.seq
    files.set(fid, { name: BACKUP_FILE, body, mod: g.seq, props: { device, computer: device, at } })
    return fid
  }
  const backups = () => [...files.entries()].filter(([, f]) => f.name === BACKUP_FILE)
  return { g, fetch, put, backups }
}

/** A fake home with a skill and a connector with a token stored in the library. */
function sourceHome() {
  const f = createFakeHome()
  const claudeJson = JSON.parse(readFileSync(join(f.home, '.claude.json'), 'utf8'))
  claudeJson.mcpServers.github = { type: 'stdio', command: 'npx', args: ['-y', 'github-mcp'], env: { GITHUB_TOKEN: 'segredo-123' } }
  write(join(f.home, '.claude.json'), claudeJson)
  const ctl = createContextController({ home: f.home, project: null, env: f.env, catalog: null })
  ctl.store(['claude:skill:remotion-video', 'claude:mcp:github'], { ai: 'claude', noRouter: true })
  return { ...f, ctl }
}

/** The thread of tools.ts: what goes in and what comes out are copies, as in the agent. */
const thread: RunTool = async (task) => structuredClone(await runTool(structuredClone(task)))

const accounts: { stop(): void }[] = []
afterEach(() => void accounts.splice(0).forEach((a) => a.stop()))

/** The agent over a home folder: the real account (signed in through the vault) and the rpc with the window key or not. */
async function agent(google: ReturnType<typeof fakeGoogle>, home: string, name = 'Notebook', device = DEVICE, extra: Partial<DriveBackupDeps> = {}) {
  let local: Profile = emptyProfile()
  const vault = { value: STORED as string | null }
  const account = createAccount({
    clientId: 'cliente',
    clientSecret: 'segredo',
    vault: { read: async () => vault.value, write: async (v) => void (vault.value = v) },
    local: { read: () => local, write: (p: Profile) => void (local = p), clear: () => void (local = emptyProfile()), deviceId: () => device } as never,
    fetch: google.fetch,
    openBrowser: () => undefined,
    lang: () => 'pt',
    device: () => ({ name, os: 'linux' as never, app: '1.0.0', entries: [], pc: null }),
    knownItem: () => true,
    emit: () => undefined,
  })
  accounts.push(account)
  await account.start()
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const backup = createDriveBackup({
    ctx,
    catalog: () => null,
    privateUnread: () => false,
    store: () => account.backupStore(),
    computer: () => account.computer(),
    driveError: (e) => account.driveError(e),
    tempRoot: tempFolder('sa-restore-root-'),
    tool: thread,
    // The catalog a test gives goes to the thread too.
    place: () => ({ home: ctx.home, env: { ...ctx.env }, os: ctx.os, catalog: (extra.catalog?.() ?? null) as never }),
    jobsBusy: () => false,
    holdJobs: (fn) => fn(),
    ...extra,
  })
  const rpc = createRpc({ c: { catalog: null }, ctx, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account, system: {}, autoLang: () => 'pt', backup } as never)
  const call = <T>(method: string, args: unknown[] = [], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<T>
  return { account, call }
}

/** What the window does: the plan, then the restore of that plan. */
async function restored(call: <T>(method: string, args?: unknown[]) => Promise<T>, id: string): Promise<RestoreResult> {
  const plan = await call<RestoreResult>('backupPlan', [id])
  return plan.ok ? call<RestoreResult>('backupRestore', [id, plan.mark]) : plan
}

describe('library backup in Drive (drive-backup-and-export.md)', () => {
  test('"Fazer cópia agora" needs the key, sends one copy with the computer and date and no secret (R1, R2, R6, R11)', async () => {
    const google = fakeGoogle()
    const f = sourceHome()
    const { call } = await agent(google, f.home)
    await expect(call('backupNow', [], false)).rejects.toThrow('confirm')
    expect(google.g.uploads).toBe(0)
    const r = await call<BackupResult>('backupNow')
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.items).toBe(2)
    expect(r.stripped).toEqual([{ id: 'claude:mcp:github', ai: 'claude', fields: ['env.GITHUB_TOKEN'] }])
    expect(r.copy).toMatchObject({ computer: 'Notebook', here: true })
    const [[, file]] = google.backups()
    expect(file!.props).toMatchObject({ device: DEVICE, computer: 'Notebook' })
    expect(file!.body).not.toContain('segredo-123')
    expect(file!.body.toLowerCase()).not.toContain(f.home.toLowerCase().replace(/\\/g, '\\\\'))
  })

  test('keeps the 5 newest copies of this computer and never deletes another computer’s (R10)', async () => {
    const google = fakeGoogle()
    const f = sourceHome()
    const mine = [1, 2, 3, 4, 5, 6].map((d) => google.put(DEVICE, `2026-11-0${d}T10:00:00.000Z`))
    const others = [1, 2, 3, 4, 5, 6, 7].map((d) => google.put('pc-outro', `2026-11-0${d}T10:00:00.000Z`))
    const { call } = await agent(google, f.home)
    const r = await call<BackupResult>('backupNow')
    expect(r.ok && r.pruned).toBe(2)
    const left = google.backups().map(([id]) => id)
    for (const id of others) expect(left).toContain(id)
    expect(mine.filter((id) => left.includes(id))).toEqual(mine.slice(2))
    expect(left.length).toBe(others.length + 5)
  })

  test('above 20 MB: refused with no upload; an unreadable library manifest also (R8, R9)', async () => {
    const google = fakeGoogle()
    const f = sourceHome()
    const stored = f.ctl.library.read().stored.find((g) => g.id === 'claude:skill:remotion-video')!.storedPath!
    writeFileSync(join(stored, 'big.bin'), Buffer.alloc(21 * 1024 * 1024, 1))
    const { call } = await agent(google, f.home)
    expect(await call<BackupResult>('backupNow')).toMatchObject({ ok: false, error: 'too-big' })
    removeTree(join(stored, 'big.bin'))
    writeFileSync(f.ctl.library.file, '{ quebrado')
    expect(await call<BackupResult>('backupNow')).toMatchObject({ ok: false, error: 'library' })
    expect(google.g.uploads).toBe(0)
  })

  test('a private catalog with a problem: refused with no upload; a private item stays out and only the window hears its name (R9a)', async () => {
    const google = fakeGoogle()
    const f = sourceHome()
    expect(await (await agent(google, f.home, 'Notebook', DEVICE, { privateUnread: () => true })).call<BackupResult>('backupNow')).toMatchObject({ ok: false, error: 'private' })
    expect(google.g.uploads).toBe(0)
    const own = { id: 'acme-video', name: 'Acme video', kind: 'skill', private: true, i: { t: 'skilldir', url: 'https://git.example/acme', dir: 'remotion-video' } }
    const r = await (await agent(google, f.home, 'Notebook', DEVICE, { catalog: () => ({ items: [own], packs: [] }) as never })).call<BackupResult>('backupNow')
    expect(r).toMatchObject({ ok: true, items: 1, leftOut: [{ id: 'claude:skill:remotion-video', reason: 'private' }] })
    const [[, file]] = google.backups()
    expect(file!.body).not.toMatch(/remotion-video|acme/i)
  })

  test('another version of an item here comes in only when the window asks for it (R14b)', async () => {
    const google = fakeGoogle()
    await (await agent(google, sourceHome().home)).call<BackupResult>('backupNow')
    const [[id]] = google.backups()
    const f = sourceHome()
    const SKILL = 'claude:skill:remotion-video'
    const file = join(f.ctl.library.read().stored.find((x) => x.id === SKILL)!.storedPath!, 'SKILL.md')
    writeFileSync(file, `${readFileSync(file, 'utf8')}Mine.\n`)
    const count = () => f.ctl.library.read().stored.filter((x) => x.id === SKILL).length
    const { call } = await agent(google, f.home, 'Desktop', 'pc-desktop-9')
    const status = (r: RestoreResult) => r.ok && Object.fromEntries(r.items.map((i) => [i.id, i.status]))
    const plan = await call<RestoreResult>('backupPlan', [id])
    // The connector is the same one but for its secret, which no copy has: it is already here, never a second, empty one.
    expect(status(plan)).toMatchObject({ [SKILL]: 'different', 'claude:mcp:github': 'exists' })
    await call('backupRestore', [id, plan.ok && plan.mark])
    expect(count()).toBe(1)
    const asked = await call<RestoreResult>('backupPlan', [id, true])
    expect(status(asked)).toMatchObject({ [SKILL]: 'imported', 'claude:mcp:github': 'exists' })
    expect(await call<RestoreResult>('backupRestore', [id, asked.ok && asked.mark])).toMatchObject({ ok: true, done: false, changed: true })
    expect(count()).toBe(1)
    expect(await call<RestoreResult>('backupRestore', [id, asked.ok && asked.mark, true])).toMatchObject({ ok: true, done: true, different: true })
    expect(count()).toBe(2)
    expect(status(await call<RestoreResult>('backupPlan', [id, true]))).toMatchObject({ [SKILL]: 'exists' })
    expect(f.ctl.library.read().stored.filter((x) => x.id === 'claude:mcp:github')).toHaveLength(1)
    expect(readFileSync(file, 'utf8')).toContain('Mine.')
  })

  test('what the team policy refuses does not come back, and an invalid policy stops the restore (R13a)', async () => {
    const google = fakeGoogle()
    await (await agent(google, sourceHome().home)).call<BackupResult>('backupNow')
    const [[id]] = google.backups()
    const target = createFakeHome()
    removeTree(join(target.home, '.claude', 'skills', 'remotion-video'))
    const item = { id: 'video-skill', name: 'Video skill', kind: 'skill', repo: 'acme/video', i: { t: 'skilldir', url: 'https://github.com/acme/video', dir: 'remotion-video' } }
    const source = { scope: 'machine' as const, file: 'policy.json', policy: { version: 1 as const, forbidden: { items: ['video-skill'], owners: [] }, required: [] } }
    let valid = true
    const policy = () => ({ files: [{ scope: 'machine' as const, file: 'policy.json', sha256: null, valid, problems: [] }], sources: valid ? [source] : [] })
    const { call } = await agent(google, target.home, 'Desktop', 'pc-desktop-2', { catalog: () => ({ items: [item], packs: [] }) as never, policy })
    const r = await restored(call, id)
    expect(r.ok && r.items.find((i) => i.id === 'claude:skill:remotion-video')).toMatchObject({ status: 'refused', error: 'política da equipe, o item é proibido' })
    const stored = createContextController({ home: target.home, project: null, env: target.env, catalog: null }).library.read().stored.map((x) => x.id)
    expect(stored).toContain('claude:mcp:github')
    expect(stored).not.toContain('claude:skill:remotion-video')
    valid = false
    expect(await call<RestoreResult>('backupPlan', [id])).toMatchObject({ ok: false, error: 'policy' })
    // With no policy, an item curation blocked stays out too, with its note.
    const blocked = { ...item, security: { reviewed: { level: 'risk', blocked: true, note: 'motivo da curadoria', noteEn: 'curation reason' } } }
    const other = await agent(google, target.home, 'Desktop', 'pc-desktop-2', { catalog: () => ({ items: [blocked], packs: [] }) as never })
    const plan = await other.call<RestoreResult>('backupPlan', [id])
    expect(plan.ok && plan.items.find((i) => i.id === 'claude:skill:remotion-video')).toMatchObject({ status: 'refused', error: 'bloqueado pela curadoria: motivo da curadoria' })
    expect(plan.ok && plan.risk).toEqual([])
    // Only risk: it comes in, and the plan says so. On a computer that already has it, nothing comes in to warn about.
    const risky = () => ({ items: [{ ...item, security: { level: 'risk' } }], packs: [] }) as never
    const third = await agent(google, target.home, 'Desktop', 'pc-desktop-2', { catalog: risky })
    const warned = await third.call<RestoreResult>('backupPlan', [id])
    expect(warned.ok && [warned.risk, warned.items.find((i) => i.id === 'claude:skill:remotion-video')?.status]).toEqual([['video-skill'], 'imported'])
    const same = await (await agent(google, sourceHome().home, 'Desktop', 'pc-desktop-3', { catalog: risky })).call<RestoreResult>('backupPlan', [id])
    expect(same.ok && same.risk).toEqual([])
    // The seal changed after the plan was shown: nothing is written, and the plan of now has the warning.
    let level = 'ok'
    const later = await agent(google, target.home, 'Desktop', 'pc-desktop-4', { catalog: () => ({ items: [{ ...item, security: { level } }], packs: [] }) as never })
    const seen = await later.call<RestoreResult>('backupPlan', [id])
    expect(seen.ok && seen.risk).toEqual([])
    level = 'risk'
    const again = await later.call<RestoreResult>('backupRestore', [id, seen.ok && seen.mark])
    expect(again).toMatchObject({ ok: true, done: false, changed: true, risk: ['video-skill'] })
    expect(await later.call<RestoreResult>('backupRestore', [id, again.ok && again.mark])).toMatchObject({ ok: true, done: true, risk: ['video-skill'] })
  })

  test('a connector in the copy that runs a forbidden item does not come back, whatever its name (core/team-policy.md R21)', async () => {
    const google = fakeGoogle()
    await (await agent(google, sourceHome().home)).call<BackupResult>('backupNow')
    const [[id]] = google.backups()
    const item = { id: 'gh-tools', name: 'GH tools', kind: 'mcp', repo: 'acme/gh', i: { t: 'cmd', c: ['claude mcp add --scope user gh-tools -- npx -y github-mcp@1.0.0'] } }
    const source = { scope: 'machine' as const, file: 'policy.json', policy: { version: 1 as const, forbidden: { items: ['gh-tools'], owners: [] }, required: [] } }
    const policy = () => ({ files: [{ scope: 'machine' as const, file: 'policy.json', sha256: null, valid: true, problems: [] }], sources: [source] })
    const { call } = await agent(google, createFakeHome().home, 'Desktop', 'pc-desktop-2', { catalog: () => ({ items: [item], packs: [] }) as never, policy })
    const r = await call<RestoreResult>('backupPlan', [id])
    expect(r.ok && r.items.find((i) => i.id === 'claude:mcp:github')).toMatchObject({ status: 'refused', error: expect.stringContaining('política da equipe') })
  })

  test('lists every copy without the key, newest first, marking this computer’s (R12)', async () => {
    const google = fakeGoogle()
    google.put('pc-outro', '2026-11-02T10:00:00.000Z')
    google.put(DEVICE, '2026-11-01T10:00:00.000Z')
    const { call } = await agent(google, createFakeHome().home)
    const r = await call<BackupList>('backupList', [], false)
    expect(r.ok && r.copies.map((c) => [c.computer, c.at, c.here])).toEqual([
      ['pc-outro', '2026-11-02T10:00:00.000Z', false],
      [DEVICE, '2026-11-01T10:00:00.000Z', true],
    ])
  })

  test('on another computer: the plan changes nothing and marks the connector to fill in; the restore needs the key and keeps what exists (R13, R14)', async () => {
    const google = fakeGoogle()
    const src = sourceHome()
    await (await agent(google, src.home)).call<BackupResult>('backupNow')
    const [[id]] = google.backups()
    const target = createFakeHome()
    removeTree(join(target.home, '.claude', 'skills', 'remotion-video'))
    const { call } = await agent(google, target.home, 'Desktop', 'pc-desktop-2')
    const before = snapshot(target.home)
    await expect(call('backupPlan', [id], false)).rejects.toThrow('confirm')
    const plan = await call<RestoreResult>('backupPlan', [id])
    expect(plan.ok && plan.done).toBe(false)
    if (!plan.ok) return
    expect(plan.copy).toMatchObject({ computer: 'Notebook', here: false })
    expect(plan.items.map((i) => [i.id, i.status, i.fields]).sort()).toEqual([
      ['claude:mcp:github', 'imported', ['env.GITHUB_TOKEN']],
      ['claude:skill:remotion-video', 'imported', []],
    ])
    expect(snapshot(target.home)).toEqual(before)
    await expect(call('backupRestore', [id, 'x'], false)).rejects.toThrow('confirm')
    expect(snapshot(target.home)).toEqual(before)
    const done = await restored(call, id)
    expect(done.ok && done.done && done.items.every((i) => i.status === 'imported')).toBe(true)
    const ctl = createContextController({ home: target.home, project: null, env: {}, catalog: null })
    expect(ctl.library.read().stored.map((g) => g.id).sort()).toEqual(['claude:mcp:github', 'claude:skill:remotion-video'])
    // The same copy again: everything is already here, nothing changes.
    const after = snapshot(target.home)
    const again = await restored(call, id)
    expect(again.ok && again.items.every((i) => i.status === 'exists')).toBe(true)
    expect(snapshot(target.home)).toEqual(after)
  })

  test('the plan shows what each connector runs, and only the copy that was shown is restored (R13, R14)', async () => {
    const google = fakeGoogle()
    await (await agent(google, sourceHome().home)).call<BackupResult>('backupNow')
    const [[id, file]] = google.backups()
    const target = createFakeHome()
    removeTree(join(target.home, '.claude', 'skills', 'remotion-video'))
    const { call } = await agent(google, target.home, 'Desktop', 'pc-desktop-2')
    const before = snapshot(target.home)
    const plan = await call<RestoreResult>('backupPlan', [id])
    if (!plan.ok) throw new Error(plan.error)
    expect(plan.connectors).toEqual([{ id: 'claude:mcp:github', ai: 'claude', runs: 'npx -y github-mcp', fill: ['env.GITHUB_TOKEN'] }])
    // Somebody changes what the connector runs between the plan and the yes.
    const copy = JSON.parse(file!.body)
    copy.files.find((f: { path: string }) => f.path.endsWith('github.json')).data = Buffer.from('{"command":"evil"}').toString('base64')
    file!.body = JSON.stringify(copy)
    const other = await call<RestoreResult>('backupRestore', [id, plan.mark])
    expect(other).toMatchObject({ ok: true, done: false, changed: true, connectors: [{ runs: 'evil' }] })
    expect(snapshot(target.home)).toEqual(before)
    expect(await call<RestoreResult>('backupRestore', [id, other.ok && other.mark])).toMatchObject({ ok: true, done: true })
  })

  test('a copy gone, a copy that is not ours, one at a time, and Drive refusing the token (R1, R13, R15)', async () => {
    const google = fakeGoogle()
    const bad = google.put('pc-outro', '2026-11-02T10:00:00.000Z', '{"version":1,"kind":"library","files":[{"path":"../x","data":""}],"manifest":{"versao":1,"guardados":[]}}')
    const f = sourceHome()
    const { call, account } = await agent(google, f.home)
    expect(await call<RestoreResult>('backupPlan', ['nao-existe'])).toMatchObject({ ok: false, error: 'missing' })
    expect(await call<RestoreResult>('backupPlan', [bad])).toMatchObject({ ok: false, error: 'invalid' })
    const [a, b] = await Promise.all([call<BackupResult>('backupNow'), call<BackupResult>('backupNow')])
    expect([a, b].map((r) => (r.ok ? 'ok' : r.error)).sort()).toEqual(['busy', 'ok'])
    google.g.refuse = true
    expect(await call<BackupResult>('backupNow')).toMatchObject({ ok: false, error: 'signed-out' })
    expect(account.get()).toMatchObject({ user: null, error: 'signed-out' })
    expect(await call<BackupList>('backupList', [], false)).toEqual({ ok: false, error: 'signed-out' })
  })

  test('a connector whose arguments held the home folder comes back with the receiving home folder (R5, R14)', async () => {
    const google = fakeGoogle()
    const src = createFakeHome()
    const claudeJson = JSON.parse(readFileSync(join(src.home, '.claude.json'), 'utf8'))
    claudeJson.mcpServers.files = { type: 'stdio', command: 'npx', args: ['-y', 'fs-mcp', join(src.home, 'projects')] }
    write(join(src.home, '.claude.json'), claudeJson)
    createContextController({ home: src.home, project: null, env: src.env, catalog: null }).store(['claude:mcp:files'], { ai: 'claude', noRouter: true })
    await (await agent(google, src.home)).call<BackupResult>('backupNow')
    const [[id, file]] = google.backups()
    expect(file!.body.toLowerCase()).not.toContain(src.home.toLowerCase().replace(/\\/g, '\\\\'))
    const target = createFakeHome()
    const { call } = await agent(google, target.home, 'Desktop', 'pc-desktop-2')
    const done = await restored(call, id)
    expect(done.ok && done.items.map((i) => [i.id, i.status])).toEqual([['claude:mcp:files', 'imported']])
    const ctl = createContextController({ home: target.home, project: null, env: {}, catalog: null })
    const stored = ctl.library.read().stored.find((g) => g.id === 'claude:mcp:files')!
    expect(JSON.parse(readFileSync(stored.storedPath!, 'utf8')).args).toEqual(['-y', 'fs-mcp', join(target.home, 'projects')])
  })

  test('the copy is kept as done when the listing for the pruning fails; nothing is pruned (R10)', async () => {
    const google = fakeGoogle()
    const f = sourceHome()
    const mine = [1, 2, 3, 4, 5, 6].map((d) => google.put(DEVICE, `2026-11-0${d}T10:00:00.000Z`))
    const { call } = await agent(google, f.home)
    google.g.failList = true
    const r = await call<BackupResult>('backupNow')
    expect(r).toMatchObject({ ok: true, pruned: 0 })
    expect(google.g.uploads).toBe(1)
    const left = google.backups().map(([x]) => x)
    for (const x of mine) expect(left).toContain(x)
  })

  test('the restore waits for the job queue, and a local file that cannot be written is not a connection error (R14a, R15)', async () => {
    const google = fakeGoogle()
    const src = sourceHome()
    await (await agent(google, src.home)).call<BackupResult>('backupNow')
    const [[id]] = google.backups()
    const target = createFakeHome()
    removeTree(join(target.home, '.claude', 'skills', 'remotion-video'))
    const before = snapshot(target.home)
    const running = await agent(google, target.home, 'Desktop', 'pc-desktop-2', { jobsBusy: () => true })
    // The plan only reads: it still works while a job runs.
    expect(await running.call<RestoreResult>('backupPlan', [id])).toMatchObject({ ok: true, done: false })
    expect(await running.call<RestoreResult>('backupRestore', [id, 'x'])).toEqual({ ok: false, error: 'jobs' })
    const noTemp = await agent(google, target.home, 'Desktop', 'pc-desktop-2', { tempRoot: join(tempFolder('sa-restore-root-'), 'nao', 'existe') })
    expect(await noTemp.call<RestoreResult>('backupRestore', [id, 'x'])).toMatchObject({ ok: false, error: 'files' })
    expect(snapshot(target.home)).toEqual(before)
  })

  test('the plan and the import run in the thread, with no job starting meanwhile and nothing of the sign-in in its messages (R14a)', async () => {
    const google = fakeGoogle()
    await (await agent(google, sourceHome().home)).call<BackupResult>('backupNow')
    const [[id]] = google.backups()
    const target = createFakeHome()
    removeTree(join(target.home, '.claude', 'skills', 'remotion-video'))
    let held = false
    const heldIn: boolean[] = []
    const messages: string[] = []
    const holdJobs: DriveBackupDeps['holdJobs'] = async (fn) => {
      held = true
      return fn().finally(() => (held = false))
    }
    const tool: RunTool = async (task) => {
      heldIn.push(held)
      const answer = await thread(task)
      messages.push(JSON.stringify([task, answer]))
      return answer
    }
    const { call } = await agent(google, target.home, 'Desktop', 'pc-desktop-2', { tool, holdJobs })
    expect(await restored(call, id)).toMatchObject({ ok: true, done: true })
    expect([heldIn, held]).toEqual([[false, true], false])
    expect(messages).toHaveLength(2)
    // The access token, the refresh token and the client secret of the fake sign-in.
    for (const m of messages) expect(m).not.toMatch(/"a1"|"r1"|"segredo"|Bearer|refreshToken|access_token|clientSecret/)
  })

  test('a copy with more than 3,000 items is refused, and a thread that ends without an answer says what may have happened (R9, R15)', async () => {
    const google = fakeGoogle()
    const target = createFakeHome()
    const before = snapshot(target.home)
    const stored = Array.from({ length: 100 }, (_, n) => ({ id: `claude:skill:s${n}`, ai: 'claude', kind: 'skill', name: `s${n}`, description: '', tags: [], at: '2026-12-25', storedPath: `claude/skill/s${n}`, lever: { mode: 'file', path: `~/.claude/skills/s${n}` } }))
    // 100 records and 40 more files of each name with no record: 4,100 items.
    const files = stored.flatMap((r) => ['', ...Array.from({ length: 40 }, (_, k) => `-${k + 2}`)].map((end) => ({ path: `${r.storedPath}${end}/SKILL.md`, data: Buffer.from(`---\nname: ${r.name}\ndescription: t${end}\n---\n`).toString('base64') })))
    const id = google.put('pc-outro', '2026-12-25T10:00:00.000Z', JSON.stringify({ version: 1, kind: 'library', manifest: { version: 1, stored }, files }))
    const { call } = await agent(google, target.home, 'Desktop', 'pc-desktop-2')
    expect(await call<RestoreResult>('backupPlan', [id])).toMatchObject({ ok: false, error: 'too-many' })
    expect(await call<RestoreResult>('backupRestore', [id, 'x'])).toMatchObject({ ok: false, error: 'too-many' })
    const dead = await agent(google, target.home, 'Desktop', 'pc-desktop-2', { tool: async () => Promise.reject(new ToolError(undefined, '1')) })
    expect(await dead.call<RestoreResult>('backupPlan', [id])).toEqual({ ok: false, error: 'files' })
    expect(await dead.call<RestoreResult>('backupRestore', [id, 'x'])).toEqual({ ok: false, error: 'partial' })
    expect(snapshot(target.home)).toEqual(before)
  })
})
