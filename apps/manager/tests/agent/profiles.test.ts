// The "Perfis" calls (manager/profiles-screen.md) over a fake home: the reads write nothing, the writes keep the rest of
// profiles.json, and a job changes only what the window showed. No real AI folder is touched.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, expect, test, vi } from 'vitest'
import { loadCatalog } from '../../src/agent/catalog'
import { createEnv } from '../../src/agent/env'
import type { RunStep } from '../../src/agent/jobs'
import { MANAGER_SERVER_NAME, measurementKey, measurementsToDisk } from 'specialist-context'
import { createProfiles, readDraft } from '../../src/agent/profiles'
import { createRpc } from '../../src/agent/rpc'
import { type ProfileChange, type ProfileDraft, type ProfileSaved, type ProfilesView } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

vi.mock('specialist-context', async (original) => (await import('@specialist-agent/core/test/only-judged')).onlyJudged(original))

function write(file: string, text: string | object) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof text === 'string' ? text : JSON.stringify(text, null, 2))
}
const skill = (name: string, description: string) => `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n`

function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {}
  const walk = (dir: string) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, d.name)
      if (d.isDirectory()) walk(p)
      else out[relative(root, p).replace(/\\/g, '/')] = readFileSync(p, 'utf8')
    }
  }
  walk(root)
  return out
}

const SECRET = 'not-a-real-value-1234'
const { cat } = loadCatalog(createEnv({ home: tempFolder('sa-pf-'), os: 'linux', env: {} }))

function agent() {
  const home = tempFolder('sa-pf-')
  write(join(home, '.claude', 'skills', 'video-cut', 'SKILL.md'), skill('video-cut', 'Edit video with ffmpeg.'))
  write(join(home, '.claude', 'skills', 'sql-helper', 'SKILL.md'), skill('sql-helper', 'Postgres and SQL queries.'))
  write(join(home, '.claude.json'), { mcpServers: { weather: { type: 'stdio', command: 'npx', args: ['weather-mcp', '--key', SECRET] } } })
  write(join(home, '.cursor', 'skills', 'csv-data', 'SKILL.md'), skill('csv-data', 'CSV files.'))
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const queue: { kind: string; title: string; targets: string[]; steps: RunStep[] }[] = []
  const c = { catalog: cat, index: { byId: {} }, installedIndex: { byId: {} }, hw: null, jobs: { add: (j: (typeof queue)[number]) => (queue.push(j), { id: '1', ...j }) }, entryByKey: () => null, handleRequest: () => true, pendingRequest: null, projectFolders: () => [] }
  const rpc = createRpc({ c, ctx, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
  const call = <T,>(method: string, args: unknown[] = [], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<T>
  async function run() {
    const log: string[] = []
    let ok = true
    for (const s of queue.at(-1)!.steps) if (s.k === 'fn') ok = !!(await s.run!((x: string) => void log.push(x), {} as never, undefined as never, undefined as never))?.ok && ok
    return { ok, log: log.join('\n') }
  }
  const file = join(home, '.specialist-agent', 'profiles.json')
  return { home, call, queue, run, file, profiles: () => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown> }
}

const MINE: ProfileDraft = { id: 'mine', name: 'Meu', description: 'Só vídeo.', keywords: ['video'], categories: [], include: [], exclude: [] }
const shown = (c: ProfileChange | null) => ({ enable: c!.enable.map((i) => i.id), store: c!.store.map((i) => i.id), ...(c!.tools ? { tools: c!.tools } : {}) })

describe('reading (R2, R6, R9)', () => {
  test('each AI with its items, and no path, command or secret; nothing is written', async () => {
    const a = agent()
    const before = snapshot(a.home)
    const v = await a.call<ProfilesView>('profiles', [], false)
    expect(v.ais.map((x) => x.ai)).toEqual(['claude', 'cursor'])
    expect(v.error).toBeNull()
    const claude = v.ais[0]!
    expect(claude.items.map((i) => i.name)).toEqual(expect.arrayContaining(['video-cut', 'sql-helper', 'weather']))
    expect(claude.total).toBe(claude.items.filter((i) => i.enabled).reduce((n, i) => n + i.tokens, 0))
    expect(claude.items.find((i) => i.name === 'weather')).toMatchObject({ kind: 'mcp', estimated: true, manageable: true })
    const known = ['id', 'name', 'kind', 'tokens', 'enabled', 'manageable', 'estimated', 'stored', 'pinned', 'hooks', 'reason', 'tools', 'namesOnly']
    for (const x of v.ais) for (const i of x.items) for (const k of Object.keys(i)) expect(known).toContain(k)
    const text = JSON.stringify(v)
    expect(text).not.toContain(SECRET)
    expect(text).not.toContain('SKILL.md')
    expect(v.profiles.find((p) => p.id === 'video')).toMatchObject({ origin: 'default', activeIn: [] })
    expect(v.profiles.find((p) => p.id === 'video')!.by.claude!.savings).toBeGreaterThan(0)
    await a.call('profilePreview', [MINE, 'claude'], false)
    await a.call('restorePreview', ['claude'], false)
    expect(snapshot(a.home)).toEqual(before)
  })

  test('the default profiles come in the language of the window', async () => {
    const a = agent()
    const env = createEnv({ home: a.home, os: 'linux', env: {} })
    const names = (lang: 'pt' | 'en') => createProfiles({ ctx: env, catalog: () => cat }).view(lang).profiles.map((p) => p.description)
    expect(names('pt')).not.toEqual(names('en'))
  })

  test('the preview says what turns on, what is stashed, what is left and which files change', async () => {
    const a = agent()
    const c = (await a.call<ProfileChange>('profilePreview', [MINE, 'claude']))!
    expect(c.store.map((i) => i.name).sort()).toEqual(['sql-helper', 'weather'])
    expect(c.enable).toEqual([])
    expect(c.restart).toBe(true)
    expect(c.files.every((f) => f.startsWith('~'))).toBe(true)
    expect(JSON.stringify(c)).not.toContain(SECRET)
    expect(await a.call('profilePreview', ['nope', 'claude'])).toBeNull()
    expect(await a.call('profilePreview', [MINE, 'codex'])).toBeNull()
    expect(await a.call('restorePreview', ['claude'])).toBeNull()
  })
})

test('an item goes to the library and comes back by itself, and one of the same name kept later does not come in its place (core/team-policy.md R23)', async () => {
  const a = agent()
  const servers = () => (JSON.parse(readFileSync(join(a.home, '.claude.json'), 'utf8')) as { mcpServers: Record<string, unknown> }).mcpServers
  const move = async (id: string, on: boolean) => {
    await a.call('libraryMove', [id, 'claude', on, shown(await a.call<ProfileChange>('libraryPreview', [id, 'claude', on]))])
    expect(await a.run()).toMatchObject({ ok: true })
  }
  const first = servers()
  await move('claude:mcp:weather', false)
  write(join(a.home, '.claude.json'), { mcpServers: { weather: { type: 'stdio', command: 'other' } } })
  await move('claude:mcp:weather', false)
  expect(servers()).not.toHaveProperty('weather')
  const kept = (await a.call<ProfilesView>('profiles')).ais[0]!.items.filter((i) => i.name === 'weather')
  expect(kept).toHaveLength(2)
  await move(kept[0]!.id, true)
  expect(servers().weather).toEqual(first.weather)
})

describe('writing profiles.json (R5, R7, R10 to R14)', () => {
  test('saves the user\'s own whole, a default only where it differs, and keeps every other key', async () => {
    const a = agent()
    write(a.file, { version: 1, other: { kept: true }, pinned: ['weather'] })
    expect((await a.call<ProfileSaved>('profileSave', [MINE, true])).ok).toBe(true)
    const video = (await a.call<ProfilesView>('profiles')).profiles.find((p) => p.id === 'video')!
    const { id, name, description, keywords, categories, include } = video
    const r = await a.call<ProfileSaved>('profileSave', [{ id, name, description, keywords, categories, include, exclude: ['weather'] }, false])
    expect(r.ok && r.view.profiles.find((p) => p.id === 'video')!.origin).toBe('changed')
    expect(a.profiles()).toMatchObject({ version: 1, other: { kept: true }, pinned: ['weather'], profiles: { mine: { name: 'Meu', keywords: ['video'] }, video: { exclude: ['weather'] } } })
    expect(Object.keys((a.profiles().profiles as Record<string, object>).video!)).toEqual(['exclude'])
    expect(await a.call('profileSave', [MINE, true])).toMatchObject({ ok: false, code: 'exists' })
  })

  test('delete: the user\'s own goes, a changed default comes back, an untouched one and an active one are refused', async () => {
    const a = agent()
    await a.call('profileSave', [MINE, true])
    await a.call('profileApply', ['mine', 'claude', shown(await a.call<ProfileChange>('profilePreview', ['mine', 'claude']))])
    expect((await a.run()).ok).toBe(true)
    expect(await a.call('profileDelete', ['mine'])).toMatchObject({ ok: false, code: 'active', detail: 'Claude Code' })
    await a.call('profileRestore', ['claude', shown(await a.call<ProfileChange>('restorePreview', ['claude']))])
    await a.run()
    const gone = await a.call<ProfileSaved>('profileDelete', ['mine'])
    expect(gone.ok && gone.view.profiles.some((p) => p.id === 'mine')).toBe(false)
    expect(await a.call('profileDelete', ['video'])).toMatchObject({ ok: false, code: 'default' })
  })

  test('the pin and the limit', async () => {
    const a = agent()
    const pinned = await a.call<ProfileSaved>('profilePin', ['weather', true])
    expect(pinned.ok && pinned.view.ais[0]!.items.find((i) => i.name === 'weather')!.pinned).toBe(true)
    expect((await a.call<ProfileChange>('profilePreview', [MINE, 'claude']))!.store.map((i) => i.name)).toEqual(['sql-helper'])
    const limit = await a.call<ProfileSaved>('budgetSave', ['claude', 2000])
    expect(limit.ok && limit.view.ais[0]!.budget).toBe(2000)
    const none = await a.call<ProfileSaved>('budgetSave', ['claude', null])
    expect(none.ok && none.view.ais[0]!.budget).toBeNull()
    for (const bad of [0, -1, 1.5, '5', Infinity]) await expect(a.call('budgetSave', ['claude', bad])).rejects.toThrow('budget')
    await expect(a.call('budgetSave', ['nope', 5])).rejects.toThrow('ai')
  })

  test('an unreadable profiles.json stays the same, byte for byte, and the error names it', async () => {
    const a = agent()
    write(a.file, '{ "pinned": [ broken')
    expect((await a.call<ProfilesView>('profiles')).error).toBe('~/.specialist-agent/profiles.json')
    for (const [m, args] of [['profileSave', [MINE, true]], ['profileDelete', ['video']], ['profilePin', ['weather', true]], ['budgetSave', ['claude', 10]]] as const)
      expect(await a.call(m, [...args])).toMatchObject({ ok: false, code: 'unreadable', detail: '~/.specialist-agent/profiles.json' })
    expect(readFileSync(a.file, 'utf8')).toBe('{ "pinned": [ broken')
  })

  test('a draft out of shape is refused', () => {
    expect(readDraft(MINE)).toEqual(MINE)
    for (const bad of [{ id: 'Pin' }, { id: 'pin' }, { id: '../x' }, { name: '' }, { name: 'x'.repeat(41) }, { description: '' }, { keywords: ['two words'] }, { keywords: ['x'.repeat(25)] }, { keywords: Array(61).fill(0).map((_, i) => 'w' + i) }, { categories: 'video' }, { include: [''] }, { exclude: [3] }, { tools: [] }, { tools: { weather: [] } }, { tools: { weather: 'now' } }, { tools: { weather: [''] } }, { tools: { '': ['now'] } }])
      expect(readDraft({ ...MINE, ...bad })).toBeNull()
    expect(readDraft({ ...MINE, extra: 1 })).toEqual(MINE)
    expect(readDraft({ ...MINE, tools: { weather: ['now'] } })).toEqual({ ...MINE, tools: { weather: ['now'] } })
  })
})

describe('applying and going back (R16, R17, R19)', () => {
  test('the job applies what was shown, and going back leaves the files as they were, with the router and its connector', async () => {
    const a = agent()
    const before = snapshot(a.home)
    await a.call('profileSave', [MINE, true])
    const plan = await a.call<ProfileChange>('profilePreview', ['mine', 'claude'])
    await a.call('profileApply', ['mine', 'claude', shown(plan)])
    expect(a.queue.at(-1)).toMatchObject({ kind: 'profile', title: 'Aplicar o perfil Meu no Claude Code', targets: ['profile:claude'] })
    const r = await a.run()
    expect(r.ok).toBe(true)
    expect(r.log).toContain('sql-helper')
    expect(r.log).not.toContain(SECRET)
    expect(existsSync(join(a.home, '.claude', 'skills', 'sql-helper'))).toBe(false)
    const v = await a.call<ProfilesView>('profiles')
    expect(v.ais[0]).toMatchObject({ profile: 'mine', library: { items: 2 } })
    expect(v.profiles.find((p) => p.id === 'mine')!.activeIn).toEqual(['claude'])
    await a.call('profileRestore', ['claude', shown(await a.call<ProfileChange>('restorePreview', ['claude']))])
    expect(a.queue.at(-1)!.kind).toBe('restore')
    expect((await a.run()).ok).toBe(true)
    const after = snapshot(a.home)
    // The router stays once it is created (core/controller-router-and-suggestion.md R4).
    const { [MANAGER_SERVER_NAME]: connector, ...servers } = JSON.parse(after['.claude.json']!).mcpServers
    expect(connector).toBeDefined()
    expect({ mcpServers: servers }).toEqual(JSON.parse(before['.claude.json']!))
    delete before['.claude.json']
    for (const f of Object.keys(before)) expect([f, after[f]]).toEqual([f, before[f]])
    expect(await a.call('profileRestore', ['claude', { enable: [], store: [] }])).toBeNull()
  })

  test('a profile with tools: the confirmation says which leave, the job turns them off and going back gives the file as it was', async () => {
    const a = agent()
    const config = { type: 'stdio', command: 'npx', args: ['weather-mcp', '--key', SECRET] }
    const tools = ['now', 'week', 'alerts'].map((name) => ({ name, description: `Weather: ${name}` }))
    write(join(a.home, '.specialist-agent', 'mcp-measurements.json'), measurementsToDisk({ [measurementKey(config)]: { at: '2026-12-25T00:00:00.000Z', tools } }) as object)
    write(a.file, { version: 1, router: false, profiles: { sky: { name: 'Sky', description: 'Only the sky.', keywords: ['sky'], tools: { weather: ['now'] } } } })
    write(join(a.home, '.claude', 'settings.json'), '{\n  "permissions": { "deny": ["Read(./.env)"] }\n}')
    const files = () => Object.fromEntries(Object.entries(snapshot(a.home)).filter(([f]) => !f.startsWith('.specialist-agent') && !f.endsWith('.sa-bak')))
    const before = files()
    const c = await a.call<ProfileChange>('profilePreview', ['sky', 'claude'])
    expect(c.tools).toEqual([{ connector: 'weather', on: 1, total: 3, off: ['week', 'alerts'] }])
    expect(c.files).toContain('~/.claude/settings.json')
    expect(files()).toEqual(before)
    await a.call('profileApply', ['sky', 'claude', shown(c)])
    expect((await a.run()).ok).toBe(true)
    expect(JSON.parse(readFileSync(join(a.home, '.claude', 'settings.json'), 'utf8'))).toEqual({ permissions: { deny: ['Read(./.env)', 'mcp__weather__week', 'mcp__weather__alerts'] } })
    const back = await a.call<ProfileChange>('restorePreview', ['claude'])
    expect(back.tools).toEqual([{ connector: 'weather', on: 0, total: 0, off: [] }])
    await a.call('profileRestore', ['claude', shown(back)])
    expect((await a.run()).ok).toBe(true)
    expect(files()).toEqual(before)
  })

  test('the tools chosen in the editor: read with their weight, saved, kept when not sent, taken out when none is left', async () => {
    const a = agent()
    const config = { type: 'stdio', command: 'npx', args: ['weather-mcp', '--key', SECRET] }
    const tools = ['now', 'week', 'alerts'].map((name) => ({ name, description: `Weather: ${name}` }))
    write(join(a.home, '.specialist-agent', 'mcp-measurements.json'), measurementsToDisk({ [measurementKey(config)]: { at: '2026-12-25T00:00:00.000Z', tools } }) as object)
    const v = await a.call<ProfilesView>('profiles')
    expect(v.ais.map((x) => [x.ai, x.toolFilter])).toEqual([['claude', true], ['cursor', false]])
    const weather = v.ais[0]!.items.find((i) => i.name === 'weather')!
    expect(weather.tools!.map((x) => [x.name, x.on])).toEqual([['now', true], ['week', true], ['alerts', true]])
    expect(weather.tools!.every((x) => x.tokens > 0)).toBe(true)
    const mine = { ...MINE, tools: { weather: ['now', 'gone'] } }
    const c = (await a.call<ProfileChange>('profilePreview', [mine, 'claude']))!
    expect(c).toMatchObject({ tools: [{ connector: 'weather', on: 1, total: 3 }], unknown: [{ connector: 'weather', tools: ['gone'] }] })
    expect(existsSync(a.file)).toBe(false)
    const saved = () => (a.profiles().profiles as Record<string, { tools?: object }>).mine!.tools
    await a.call('profileSave', [mine, true])
    expect(saved()).toEqual(mine.tools)
    await a.call('profileSave', [{ ...MINE, name: 'Outro' }, false])
    expect(saved()).toEqual(mine.tools)
    // The list changes between the confirmation and the job: nothing is applied.
    const before = snapshot(join(a.home, '.claude'))
    await a.call('profileApply', ['mine', 'claude', shown(c)])
    await a.call('profileSave', [{ ...MINE, tools: { weather: ['week'] } }, false])
    expect((await a.run()).log).toMatch(/^! .*Não mudei nada/)
    expect(snapshot(join(a.home, '.claude'))).toEqual(before)
    await a.call('profileSave', [{ ...MINE, tools: {} }, false])
    expect(saved()).toBeUndefined()
  })

  test('the tools of a connector changed in the profile between the confirmation and the job: nothing changes', async () => {
    const a = agent()
    const config = { type: 'stdio', command: 'npx', args: ['weather-mcp', '--key', SECRET] }
    const tools = ['now', 'week', 'alerts'].map((name) => ({ name, description: `Weather: ${name}` }))
    write(join(a.home, '.specialist-agent', 'mcp-measurements.json'), measurementsToDisk({ [measurementKey(config)]: { at: '2026-12-25T00:00:00.000Z', tools } }) as object)
    const sky = (weather: string[]) => write(a.file, { version: 1, profiles: { sky: { name: 'Sky', description: 'Only the sky.', keywords: ['sky'], tools: { weather } } } })
    sky(['now'])
    const plan = shown(await a.call<ProfileChange>('profilePreview', ['sky', 'claude']))
    sky(['week'])
    const before = snapshot(a.home)
    // A window that does not send the tools is refused as well.
    for (const sent of [plan, { enable: plan.enable, store: plan.store }]) {
      await a.call('profileApply', ['sky', 'claude', sent])
      const r = await a.run()
      expect([r.ok, r.log]).toEqual([false, expect.stringMatching(/^! .*Não mudei nada/)])
    }
    expect(snapshot(a.home)).toEqual(before)
    for (const bad of [{ tools: 'x' }, { tools: [{}] }, { tools: [{ connector: 'weather', on: 1, total: 3, off: [3] }] }]) await expect(a.call('profileApply', ['sky', 'claude', { ...plan, ...bad }])).rejects.toThrow('plan')
  })

  test('something installed between the confirmation and the job: nothing changes, and the log says why', async () => {
    const a = agent()
    const plan = await a.call<ProfileChange>('profilePreview', ['video', 'claude'])
    await a.call('profileApply', ['video', 'claude', shown(plan)])
    write(join(a.home, '.claude', 'skills', 'newcomer', 'SKILL.md'), skill('newcomer', 'Just arrived.'))
    const before = snapshot(a.home)
    const r = await a.run()
    expect(r.ok).toBe(false)
    expect(r.log).toMatch(/^! .*Não mudei nada/)
    expect(snapshot(a.home)).toEqual(before)
  })

  test('a request from the terminal is shown for a known profile, an AI of this computer and, to go back, an active one', async () => {
    const a = agent()
    const p = createProfiles({ ctx: createEnv({ home: a.home, os: 'linux', env: {} }), catalog: () => cat })
    const before = snapshot(a.home)
    expect(p.canShow({ profile: { id: 'video', ai: 'claude' } })).toBe(true)
    expect(p.canShow({ profile: { id: 'nope', ai: 'claude' } })).toBe(false)
    expect(p.canShow({ profile: { id: 'video', ai: 'codex' } })).toBe(false)
    expect(p.canShow({ restore: { ai: 'claude' } })).toBe(false)
    expect(snapshot(a.home)).toEqual(before)
    const c = (await a.call<ProfileChange>('profilePreview', ['video', 'claude']))!
    await a.call('profileApply', ['video', 'claude', shown(c)])
    expect((await a.run()).ok).toBe(true)
    expect(p.canShow({ restore: { ai: 'claude' } })).toBe(true)
    expect(p.canShow({ restore: { ai: 'cursor' } })).toBe(false)
  })

  test('without the window key nothing is written nor queued', async () => {
    const a = agent()
    const before = snapshot(a.home)
    const ids = { enable: [], store: [] }
    for (const [m, args] of [['profileSave', [MINE, true]], ['profileDelete', ['video']], ['profilePin', ['weather', true]], ['budgetSave', ['claude', 10]], ['profileApply', ['video', 'claude', ids]], ['profileRestore', ['claude', ids]]] as const)
      await expect(a.call(m, [...args], false)).rejects.toMatchObject({ name: 'NeedsConfirmation', stored: false })
    expect(a.queue).toEqual([])
    expect(snapshot(a.home)).toEqual(before)
    // The sessions behind the cache warning are a read (cache-cost-warning.md R7).
    expect(await a.call('sessions', [], false)).toEqual({ count: 0, tokens: 0, sessions: [] })
  })
})