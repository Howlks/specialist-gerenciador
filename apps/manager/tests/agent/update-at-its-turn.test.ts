// An update that waited in the queue is judged again when its turn comes (install-update-toggle-remove.md R6): the real
// controller, calls and queue over a fake home, with an `exec` that only writes down what would run.
import { createHash } from 'node:crypto'
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createJobs } from '../../src/agent/jobs'
import { createOps } from '../../src/agent/ops'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry, Job, Lang, ScanState, StatusInfo } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

beforeEach(() => vi.stubEnv('SA_NO_NET', '1'))
afterEach(() => vi.unstubAllEnvs())

const [HERE, LATER] = ['a', 'c'].map((x) => x.repeat(40)) as [string, string]
const ID = 'roblox'
const KEY = 'skill:roblox-game'

/** Runs `meanwhile` while the job of `ask` waits behind another one, and gives the job at its end. */
async function afterWaiting(jobs: Pick<ReturnType<typeof createJobs>, 'hold' | 'list'>, ask: () => Promise<Job | null> | Job | null, meanwhile: () => void) {
  let id = ''
  await jobs.hold(async () => {
    id = (await ask())!.id
    meanwhile()
  })
  const job = () => jobs.list().find((x) => x.id === id)!
  await vi.waitFor(() => expect(['done', 'error']).toContain(job().state), { timeout: 15000 })
  return job()
}

async function agent(lang: Lang) {
  const home = tempFolder('sa-turn-')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const dir = join(home, '.claude', 'skills', 'roblox-game')
  mkdirSync(ctx.data, { recursive: true })
  const place = () => {
    mkdirSync(join(dir, '.git'), { recursive: true })
    writeFileSync(join(dir, 'SKILL.md'), '---\nname: roblox-game\ndescription: x\n---\nText\n')
    writeFileSync(join(dir, '.git', 'HEAD'), `${HERE}\n`)
    writeFileSync(join(dir, '.git', 'config'), `[remote "origin"]\n\turl = https://github.com/${c.index.byId[ID]!.repo}.git\n`)
  }
  const ran: string[] = []
  /** What a slow check waits for. */
  const network = { answer: Promise.resolve() }
  let site = async (_url: string): Promise<Response> => Promise.reject(new Error('no network in this test'))
  const answer = { code: 0, out: '', err: '' }
  const tool = async (file: string, args: string[]) => {
    if (args[0] === 'ls-remote') await network.answer
    if (args[0] === '--version') return { ...answer, out: '2.1.300 (Claude Code)' }
    if (!args.includes('fetch') && !args.includes('checkout') && !/^plugin (marketplace )?update/.test(args.join(' '))) return { ...answer, code: 1 }
    ran.push(`${file} ${args.join(' ')}`)
    return answer
  }
  const exec = { path: '', has: () => true, which: () => null, setPath: () => undefined, run: async () => answer, shell: async () => answer, tool, killAll: () => undefined }
  const settings = createSettings(ctx)
  const registry = createRegistry(ctx)
  const c = createController({ ctx, here: home, settings, registry, lang: () => lang, version: '1.0.0', emit: () => undefined, fetch: (url: string) => site(url), openUrl: () => undefined, trash: async () => '/trash/x', exec: exec as never })
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => ({}) }, account: { get: () => ({}), webSent: vi.fn() }, system: {}, autoLang: () => lang } as never)
  const call = <T>(method: string, args: unknown[] = []) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<T>
  const release = (commit: string, more: object = {}) => {
    const item = { ...c.index.byId[ID]!, security: { commit, ...more } } as CatalogItem
    c.catalog.items[c.catalog.items.findIndex((m) => m.id === ID)] = c.index.byId[ID] = item
  }
  /** The catalog round, with one that is newer and releases `commit`. */
  const arrive = async (commit: string) => {
    const text = JSON.stringify({ ...c.catalog, updatedAt: new Date().toISOString(), items: c.catalog.items.map((m) => (m.id === ID ? { ...m, security: { ...m.security, commit } } : m)) })
    site = async (url) => (url.endsWith('/catalog.json') ? new Response(text) : url.endsWith('/app.json') ? new Response(JSON.stringify({ catalog: { sha256: createHash('sha256').update(text).digest('hex') } })) : new Response('', { status: 404 }))
    vi.stubEnv('SA_NO_NET', '')
    await c.refreshRemote()
    vi.stubEnv('SA_NO_NET', '1')
  }
  const shown = c.index.byId[ID]!.security!.commit!
  place()
  await call('scan')
  await c.checkUpdates({ keys: [KEY] })
  expect(c.statusInfo(KEY)).toMatchObject({ status: 'update', latest: shown.slice(0, 7) })
  const update = (meanwhile: () => void, key = KEY) => afterWaiting(c.jobs, () => call<Job | null>('update', [[key]]), meanwhile)
  return { c, call, ctx, dir, network, place, ran, shown, release, arrive, update }
}

const forbid = { version: 1, forbidden: { items: [ID] } }
const CHANGES: [string, (a: Awaited<ReturnType<typeof agent>>) => void, Record<Lang, string>][] = [
  ['the policy refuses it', ({ ctx }) => writeFileSync(join(ctx.data, 'policy.json'), JSON.stringify(forbid)), { pt: 'A política não deixa usar', en: 'The policy does not allow' }],
  ['the catalog releases another commit', ({ release }) => release(LATER), { pt: 'não é mais a que você viu', en: 'no longer the one you saw' }],
  ['our review blocks it', ({ release, shown }) => release(shown, { reviewed: { level: 'risk', blocked: true, note: 'Motivo.', noteEn: 'Reason.' } }), { pt: 'A curadoria bloqueou', en: 'Curation blocked' }],
  ['another folder takes its place', ({ ctx, dir, place }) => (renameSync(dir, join(ctx.data, 'moved')), place()), { pt: 'não é mais o mesmo no disco', en: 'is not the same on the disk any more' }],
]

describe('an update that waited in the queue', () => {
  test('goes in as it was shown when nothing changed, with nothing asked', async () => {
    const a = await agent('en')
    const job = await a.update(() => undefined)
    expect([job.state, job.approval]).toEqual(['done', null])
    expect(a.ran).toEqual([expect.stringContaining(`fetch origin ${a.shown}`), expect.stringContaining(`checkout --detach ${a.shown}`)])
    expect(job.log.join('\n')).not.toContain('! ')
  }, 60000)

  test.each(CHANGES.flatMap(([name, change, text]) => (['pt', 'en'] as const).map((lang) => [name, lang, change, text[lang]] as const)))('does not run when %s, and the log says why (%s)', async (_name, lang, change, text) => {
    const a = await agent(lang)
    const job = await a.update(() => change(a))
    expect(a.ran).toEqual([])
    expect(job).toMatchObject({ state: 'error', results: { [KEY]: 'error' } })
    expect(job.log.join('\n')).toContain(text)
    // What shows in the window is the first step in red, and the others not started.
    expect(job.steps.filter((s) => s.k !== 'header').map((s) => s.state)).toEqual(['error', 'skipped'])
  }, 60000)

  test('that stopped at another version is checked again on its own: the new version shows, nothing else runs, and one more click brings it', async () => {
    const a = await agent('en')
    await a.update(() => a.release(LATER))
    await vi.waitFor(() => expect(a.c.statusInfo(KEY)).toMatchObject({ status: 'update', latest: LATER.slice(0, 7) }), { timeout: 15000 })
    expect([a.ran, a.c.jobs.list().length]).toEqual([[], 1])
    expect((await a.update(() => undefined)).state).toBe('done')
    expect(a.ran).toEqual([expect.stringContaining(`fetch origin ${LATER}`), expect.stringContaining(`checkout --detach ${LATER}`)])
  }, 60000)

  test('does not go to the newest commit when the catalog no longer has the released one it showed', async () => {
    const a = await agent('en')
    // Gone before the click, with the window still showing it: at its turn the catalog says the same as when asked.
    delete a.c.index.byId[ID]!.security
    expect(a.c.statusInfo(KEY)).toMatchObject({ status: 'update', latest: a.shown.slice(0, 7) })
    const job = await a.update(() => undefined)
    expect(a.ran).toEqual([])
    expect([job.state, job.log.join('\n')]).toEqual(['error', expect.stringContaining('no longer the one you saw')])
  }, 60000)

  test('is not needed when a new catalog arrives before the click: the version on the screen follows it, without the network', async () => {
    const a = await agent('en')
    await a.arrive(LATER)
    expect(a.c.stateForWindow()).toMatchObject({ checking: false, statuses: { [KEY]: { status: 'update', latest: LATER.slice(0, 7) } } })
    // The version already here: nothing to update.
    await a.arrive(HERE)
    expect(a.c.statusInfo(KEY)).toMatchObject({ status: 'current' })
    expect([a.ran, a.c.jobs.list()]).toEqual([[], []])
  }, 60000)

  test('a catalog that arrives in the middle of a check counts too', async () => {
    const a = await agent('en')
    const mine = join(a.dir, '..', 'mine')
    mkdirSync(join(mine, '.git'), { recursive: true })
    writeFileSync(join(mine, 'SKILL.md'), '---\nname: mine\ndescription: x\n---\nText\n')
    writeFileSync(join(mine, '.git', 'HEAD'), `${HERE}\n`)
    writeFileSync(join(mine, '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/me/mine.git\n')
    await a.call<ScanState>('scan')
    let answer = () => {}
    a.network.answer = new Promise((done) => (answer = done))
    const check = a.c.checkUpdates()
    await a.arrive(LATER)
    expect(a.c.stateForWindow()).toMatchObject({ checking: true, statuses: { [KEY]: { latest: a.shown.slice(0, 7) } } })
    answer()
    await check
    expect(a.c.statusInfo(KEY)).toMatchObject({ status: 'update', latest: LATER.slice(0, 7) })
  }, 60000)

  test('a plugin whose marketplace or policy changes meanwhile does not come in, and its new version shows on its own', async () => {
    const a = await agent('en')
    const PLUGIN = 'plugin:helper@m'
    const put = (path: string, value: unknown) => (mkdirSync(dirname(path), { recursive: true }), writeFileSync(path, JSON.stringify(value)))
    const market = join(a.ctx.pluginsDir, 'marketplaces', 'm')
    const at = join(a.ctx.pluginsDir, 'cache', 'm', 'helper', '1.0.0')
    const offer = (version: string) => put(join(market, '.claude-plugin', 'marketplace.json'), { name: 'm', plugins: [{ name: 'helper', source: './helper', version }] })
    offer('2.0.0')
    put(join(at, '.claude-plugin', 'plugin.json'), { name: 'helper' })
    put(join(at, '.mcp.json'), { mcpServers: { docs: { command: 'npx', args: ['-y', '@coding-solo/godot-mcp'] } } })
    put(join(market, 'helper', '.mcp.json'), { mcpServers: { docs: { command: 'npx', args: ['-y', '@coding-solo/godot-mcp'] } } })
    put(join(a.ctx.pluginsDir, 'known_marketplaces.json'), { m: { source: { source: 'github', repo: 'a/m' }, installLocation: market } })
    put(join(a.ctx.pluginsDir, 'installed_plugins.json'), { version: 2, plugins: { 'helper@m': [{ scope: 'user', version: '1.0.0', installPath: at }] } })
    put(a.ctx.settingsJson, { enabledPlugins: { 'helper@m': true } })
    await a.call<ScanState>('scan')
    await a.c.checkUpdates({ keys: [PLUGIN], refresh: false })
    expect(a.c.statusInfo(PLUGIN)).toMatchObject({ status: 'update', latest: '2.0.0' })
    const moved = await a.update(() => offer('3.0.0'), PLUGIN)
    expect([moved.state, moved.log.join('\n')]).toEqual(['error', expect.stringContaining('the marketplace now offers 3.0.0')])
    expect(a.ran).toEqual(['claude plugin marketplace update m'])
    await vi.waitFor(() => expect(a.c.statusInfo(PLUGIN)).toMatchObject({ status: 'update', latest: '3.0.0' }), { timeout: 15000 })
    a.ran.length = 0
    // The policy says no before the marketplace is even asked.
    const refused = await a.update(() => put(join(a.ctx.data, 'policy.json'), { version: 1, forbidden: { items: ['godot-mcp'] } }), PLUGIN)
    expect([refused.state, refused.log.join('\n')]).toEqual(['error', expect.stringContaining('The policy does not allow Godot MCP')])
    expect(a.ran).toEqual([])
  }, 60000)
})

test.each(['folder', 'program'] as const)('a %s installed by the recipe of the catalog does not run the old one when it changes, nor a new commit of it', async (source) => {
  const home = tempFolder('sa-turn-')
  const dir = join(home, 'tool')
  mkdirSync(dir)
  const item = (all: string, commit = LATER) => ({ id: 'tool', name: 'Tool', repo: 'a/tool', os: { win: true, mac: true, linux: true }, i: { t: 'repo', url: 'https://github.com/a/tool', dir: 'tool', all: [all] }, security: { commit } }) as unknown as CatalogItem
  const e = { key: `${source}:tool`, source, id: 'tool', itemId: 'tool', kind: 'app', name: 'Tool', enabled: null, path: source === 'folder' ? dir : null, remote: source === 'folder' ? 'https://github.com/a/tool.git' : null, can: { toggle: false, update: true, remove: true, open: false } } as unknown as Entry
  const ran = async (later: CatalogItem | null) => {
    let byId: Record<string, CatalogItem> = { tool: item('make one') }
    const commands: string[] = []
    const write = async (command: string) => (commands.push(command), { code: 0, out: '', err: '' })
    const exec = { has: () => true, tool: (file: string, args: string[]) => write(`${file} ${args.join(' ')}`), shell: write, killAll: () => undefined }
    const ops = createOps({ ctx: createEnv({ home, os: 'linux', env: {} }), claude: {} as never, exec: exec as never, trash: async () => false, registry: { get: () => ({ version: 1, items: {} }), unmark() {} }, items: () => byId })
    const jobs = createJobs({ exec: exec as never })
    const job = await afterWaiting(jobs, () => jobs.add({ kind: 'update', title: 'x', steps: ops.updateSteps(e, byId.tool, { lang: 'en', pc: null }) }), () => (byId = later ? { tool: later } : {}))
    return { commands: commands.length, last: commands.at(-1), state: job.state }
  }
  expect(await ran(item('make one'))).toMatchObject({ last: 'make one', state: 'done' })
  for (const later of [item('make two'), item('make one', HERE), null]) expect(await ran(later)).toEqual({ commands: 0, last: undefined, state: 'error' })
})

test('a program goes in the version the catalog had, or not at all; another item of the same job goes on', async () => {
  const tool = (version: string) => ({ id: 'tool', name: 'Tool', repo: 'a/tool', i: { t: 'cmd', c: [`npm install -g tool@${version}`] } }) as unknown as CatalogItem
  const entry = (id: string, itemId: string | null) => ({ key: `program:${id}`, source: 'program', id, itemId, kind: 'app', name: id, npm: id, enabled: null, can: { toggle: false, update: true, remove: true, open: false } }) as unknown as Entry
  const status = (latest: string): StatusInfo => ({ status: 'update', latest })
  const update = async (meanwhile: () => void) => {
    const ran: string[] = []
    const exec = { has: () => true, tool: async (file: string, args: string[]) => (ran.push(`${file} ${args.join(' ')}`), { code: 0, out: '', err: '' }), killAll: () => undefined }
    const ops = createOps({ ctx: createEnv({ home: tempFolder('sa-turn-'), os: 'linux', env: {} }), claude: {} as never, exec: exec as never, trash: async () => false, registry: { get: () => ({ version: 1, items: {} }), unmark() {} }, items: () => byId })
    const jobs = createJobs({ exec: exec as never })
    const steps = [...ops.updateSteps(entry('tool', 'tool'), byId.tool, { lang: 'en', pc: null, status: status('1.1.0') }), ...ops.updateSteps(entry('other', null), null, { lang: 'en', pc: null, status: status('2.0.0') })]
    const job = await afterWaiting(jobs, () => jobs.add({ kind: 'update', title: 'x', steps }), meanwhile)
    return { ran, results: job.results }
  }
  let byId: Record<string, CatalogItem> = { tool: tool('1.1.0') }
  expect(await update(() => (byId = { tool: tool('1.1.0') }))).toEqual({ ran: ['npm install -g tool@1.1.0', 'npm install -g other@2.0.0'], results: { 'program:tool': 'ok', 'program:other': 'ok' } })
  expect(await update(() => (byId = { tool: tool('1.2.0') }))).toEqual({ ran: ['npm install -g other@2.0.0'], results: { 'program:tool': 'error', 'program:other': 'ok' } })
})
