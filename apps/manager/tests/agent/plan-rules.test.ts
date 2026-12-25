// Rules inside an install plan (manager/install-plan-and-advanced-use.md R25): planned with their text and file, and written
// only as shown. On a fake home, with a fake download: nothing reaches the network or the real ~/.claude.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { loadCatalog } from '../../src/agent/catalog'
import { createEnv } from '../../src/agent/env'
import type { RunStep } from '../../src/agent/jobs'
import { createOps } from '../../src/agent/ops'
import { createRpc } from '../../src/agent/rpc'
import type { Catalog, CatalogItem } from '../../src/shared/catalog'
import type { Plan } from '../../src/shared/types'
import { fakeHome, put, snapshot } from '../fake-home'

const TEXT: Record<string, string> = { 'rule-a': 'Answer in one sentence.', 'rule-b': 'Change only what was asked.' }
const COMMIT = 'a'.repeat(40)
const rule = (id: string, level = 'ok') =>
  ({ id, name: id, what: id, repo: 'owner/rules', kind: 'rule', env: ['ccpc'], cats: [], deps: [], need: [], req: {}, os: { win: 1, mac: 1, linux: 1 }, gh: { stars: 5, license: 'MIT' }, i: { t: 'rulefile', file: `rules/${id}.md`, commit: COMMIT, sha256: createHash('sha256').update(TEXT[id]!).digest('hex') }, security: { level, commit: COMMIT, reading: { coverage: 'full', read: 1 } } }) as unknown as CatalogItem
const link = { ...rule('rule-a'), id: 'page', name: 'page', kind: 'app', i: { t: 'info', msg: 'Read it.' } } as unknown as CatalogItem

type Added = { steps: RunStep[]; targets: string[]; meta: { elsewhere: string[] } }

function agent({ level, offline = false, failing = [] }: { level?: string; offline?: boolean; failing?: string[] } = {}) {
  const f = fakeHome()
  put(join(f.home, '.claude', 'CLAUDE.md'), 'Mine.\n')
  put(join(f.home, '.codex', 'config.toml'), '')
  put(join(f.home, '.codex', 'AGENTS.md'), 'Mine.\n')
  put(join(f.home, '.cursor', 'mcp.json'), '{}')
  const ctx = createEnv({ home: f.home, os: 'linux', env: {} })
  const catalog = { ...loadCatalog(ctx).cat, items: [rule('rule-a', level), rule('rule-b'), link], packs: [] } as Catalog
  const urls: string[] = []
  const fetch = async (url: string) => {
    urls.push(url)
    if (offline || failing.some((id) => url.includes(id))) throw new TypeError('fetch failed')
    return new Response(TEXT[/(rule-\w)\.md$/.exec(url)![1]!])
  }
  const exec = { has: () => false, which: () => null, tool: async () => ({ code: 0, out: '', err: '' }), shell: async () => ({ code: 0, out: '', err: '' }), killAll() {} }
  const added: Added[] = []
  const ops = createOps({ ctx, claude: {} as never, exec, trash: async () => '', registry: { get: () => ({}) as never, unmark() {} } })
  const c = { catalog, index: indexCatalog(catalog), ops, hw: null, version: () => '4.0.0', entryByKey: () => null, pendingRequest: null, handleRequest: () => true, jobs: { add: (j: Added) => (added.push(j), { id: '1', ...j }) }, projectFolders: () => [] }
  const rpc = createRpc({ c, ctx, fetch, settings: { get: () => ({ lang: 'en' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'en' } as never)
  const call = <T>(method: string, args: unknown[], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<T>
  async function run(job: Added) {
    const lines: string[] = []
    const ok: boolean[] = []
    for (const s of job.steps) if (s.run) ok.push(((await s.run((t) => lines.push(t), {} as never)) as { ok: boolean }).ok)
    return { ok, log: lines.join('\n') }
  }
  return { ...f, call, added, run, urls }
}

const status = (p: Plan) => p.items.map((i) => [i.id, i.status])
const IDS = ['rule-a', 'rule-b', 'page']

test('the plan shows the text and the file and writes nothing; the job writes both, and marks neither as an item of Claude Code', async () => {
  const a = agent()
  const before = snapshot(a.root)
  const p = await a.call<Plan>('plan', [IDS])
  expect(status(p)).toEqual([['rule-a', 'install'], ['rule-b', 'install'], ['page', 'manual']])
  expect(p.rules!.map((r) => [r.plan!.text, r.plan!.targets.map((t) => [t.file.replaceAll('\\', '/'), t.action])])).toEqual([
    [TEXT['rule-a'], [['~/.claude/rules/rule-a.md', 'create']]],
    [TEXT['rule-b'], [['~/.claude/rules/rule-b.md', 'create']]],
  ])
  expect(p.steps.filter((s) => s.k === 'fn').map((s) => s.label!.replaceAll('\\', '/'))).toEqual(['Write the rule rule-a in ~/.claude/rules/rule-a.md', 'Write the rule rule-b in ~/.claude/rules/rule-b.md'])
  expect(JSON.stringify(p.steps)).not.toContain('rules install')
  expect(snapshot(a.root)).toEqual(before)
  await a.call('install', [IDS, false, p.fingerprint])
  expect(a.urls).toHaveLength(2)
  expect(a.added[0]!.meta.elsewhere).toEqual(['rule-a', 'rule-b'])
  expect(existsSync(join(a.home, '.claude', 'rules'))).toBe(false)
  expect((await a.run(a.added[0]!)).ok).toEqual([true, true])
  expect(readFileSync(join(a.home, '.claude', 'rules', 'rule-b.md'), 'utf8')).toContain(TEXT['rule-b'])
  // Again: nothing to do, and the plan says so by skipping them.
  expect(status(await a.call<Plan>('plan', [IDS]))).toEqual([['rule-a', 'skip'], ['rule-b', 'skip'], ['page', 'manual']])
})

test('two rules of one file: the second is planned over the first, and the text of the person stays', async () => {
  const a = agent()
  const file = join(a.home, '.codex', 'AGENTS.md')
  const p = await a.call<Plan>('plan', [IDS, 'codex'])
  expect(p.rules!.map((r) => r.plan!.targets[0]!.action)).toEqual(['add', 'add'])
  await a.call('install', [IDS, false, p.fingerprint, 'window', 'codex'])
  const r = await a.run(a.added[0]!)
  expect(r.ok).toEqual([true, true])
  expect(r.log).toContain('Copy of how it was: ')
  const text = readFileSync(file, 'utf8')
  expect(text.startsWith('Mine.\n')).toBe(true)
  expect(text).toContain(TEXT['rule-a'])
  expect(text).toContain(TEXT['rule-b'])
})

test('a file that changes: before the click the plan is refused, and in the queue it stays as it is', async () => {
  const a = agent()
  const file = join(a.home, '.codex', 'AGENTS.md')
  const p = await a.call<Plan>('plan', [IDS, 'codex'])
  writeFileSync(file, 'Other.\n')
  await expect(a.call('install', [IDS, false, p.fingerprint, 'window', 'codex'])).rejects.toThrow('plan-changed')
  const again = await a.call<Plan>('plan', [IDS, 'codex'])
  await a.call('install', [IDS, false, again.fingerprint, 'window', 'codex'])
  writeFileSync(file, 'Late.\n')
  const r = await a.run(a.added[0]!)
  expect(r.ok).toEqual([false, false])
  expect(r.log).toContain('changed after the plan')
  expect(readFileSync(file, 'utf8')).toBe('Late.\n')
})

test('a rule that cannot go is skipped with its reason and the rest installs: no internet, an AI without a file, a taken name', async () => {
  const off = agent({ offline: true })
  const p = await off.call<Plan>('plan', [IDS])
  expect(status(p)).toEqual([['rule-a', 'skip'], ['rule-b', 'skip'], ['page', 'manual']])
  expect(p.rules!.map((r) => r.error)).toEqual(['network', 'network'])
  expect(off.urls).toHaveLength(2)
  const a = agent()
  expect((await a.call<Plan>('plan', [IDS, 'cursor'])).rules!.map((r) => r.plan!.problems[0]!.problem)).toEqual(['noUserFile', 'noUserFile'])
  put(join(a.home, '.claude', 'rules', 'rule-a.md'), 'By hand.\n')
  const taken = await a.call<Plan>('plan', [IDS])
  expect(status(taken)).toEqual([['rule-a', 'skip'], ['rule-b', 'install'], ['page', 'manual']])
  await a.call('install', [IDS, false, taken.fingerprint])
  expect((await a.run(a.added[0]!)).ok).toEqual([true])
  expect(readFileSync(join(a.home, '.claude', 'rules', 'rule-a.md'), 'utf8')).toBe('By hand.\n')
})

test('a download that failed is not kept: the next plan of the same items has the rule', async () => {
  const failing = ['rule-a']
  const a = agent({ failing })
  const p = await a.call<Plan>('plan', [IDS])
  expect(status(p)).toEqual([['rule-a', 'skip'], ['rule-b', 'install'], ['page', 'manual']])
  failing.length = 0
  const again = await a.call<Plan>('plan', [IDS])
  expect(status(again).slice(0, 2)).toEqual([['rule-a', 'install'], ['rule-b', 'install']])
  // Only the one that was missing is downloaded.
  expect(a.urls.map((u) => /(rule-\w)\.md$/.exec(u)![1])).toEqual(['rule-a', 'rule-b', 'rule-a'])
  expect(again.fingerprint).not.toBe(p.fingerprint)
})

test('the risk seal asks for the check, and without the window key nothing is downloaded or run', async () => {
  const a = agent({ level: 'risk' })
  const p = await a.call<Plan>('plan', [IDS])
  expect(p.rules![0]!.plan!.warn).toBe(true)
  await expect(a.call('install', [IDS, false, p.fingerprint])).rejects.toThrow('warnings')
  await a.call('install', [IDS, true, p.fingerprint])
  expect(a.added).toHaveLength(1)
  const b = agent()
  const shown = await b.call<Plan>('plan', [IDS], false)
  expect(shown.rules).toBeUndefined()
  expect(shown.steps.some((s) => s.text?.includes('rules install rule-a'))).toBe(true)
  await expect(b.call('install', [IDS, false, shown.fingerprint], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
  expect(b.urls).toEqual([])
})
