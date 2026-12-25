// An update that waited in the queue is judged again when its turn comes (install-update-toggle-remove.md R6): the real
// controller, calls and queue over a fake home, with an `exec` that only writes down what would run.
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createJobs } from '../../src/agent/jobs'
import { createOps } from '../../src/agent/ops'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry, Job, Lang, StatusInfo } from '../../src/shared/types'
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
  const answer = { code: 0, out: '', err: '' }
  const exec = { path: '', has: () => true, which: () => null, setPath: () => undefined, run: async () => answer, shell: async () => answer, tool: async (file: string, args: string[]) => (args.includes('fetch') || args.includes('checkout') ? (ran.push(`${file} ${args.join(' ')}`), answer) : { ...answer, code: 1 }), killAll: () => undefined }
  const settings = createSettings(ctx)
  const registry = createRegistry(ctx)
  const c = createController({ ctx, here: home, settings, registry, lang: () => lang, version: '1.0.0', emit: () => undefined, fetch: async () => Promise.reject(new Error('no network in this test')), openUrl: () => undefined, trash: async () => '/trash/x', exec: exec as never })
  const rpc = createRpc({ c, ctx, settings, registry, selfUpdate: { get: () => ({}) }, account: { get: () => ({}), webSent: vi.fn() }, system: {}, autoLang: () => lang } as never)
  const call = <T>(method: string, args: unknown[] = []) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<T>
  const release = (commit: string, more: object = {}) => void ((c.index.byId as Record<string, unknown>)[ID] = { ...c.index.byId[ID], security: { commit, ...more } })
  const shown = c.index.byId[ID]!.security!.commit!
  place()
  await call('scan')
  await c.checkUpdates({ keys: [KEY] })
  expect(c.statusInfo(KEY)).toMatchObject({ status: 'update', latest: shown.slice(0, 7) })
  const update = (meanwhile: () => void) => afterWaiting(c.jobs, () => call<Job | null>('update', [[KEY]]), meanwhile)
  return { ctx, dir, place, ran, shown, release, update }
}

const forbid = { version: 1, forbidden: { items: [ID] } }
const CHANGES: [string, (a: Awaited<ReturnType<typeof agent>>) => void, Record<Lang, string>][] = [
  ['the policy refuses it', ({ ctx }) => writeFileSync(join(ctx.data, 'policy.json'), JSON.stringify(forbid)), { pt: 'A política não deixa usar', en: 'The policy does not allow' }],
  ['the catalog releases another commit', ({ release }) => release(LATER), { pt: 'não é mais o que você viu', en: 'no longer what you saw' }],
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
