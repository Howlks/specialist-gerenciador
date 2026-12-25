// "Regras e sobreposição" in the agent (spec manager/rules-and-overlap.md): reading needs no key and writes nothing; the
// CLAUDE.md of a project and the library move only with the window key, never over a file. On a fake home: the real
// ~/.claude and ~/.specialist-agent are not touched.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import type { ChangeIds, OverlapView, ProfileChange, RuleApplyResult, RulePlanResult, RuleRequest, RulesView, UnifyResult } from '../../src/shared/types'
import { createEnv } from '../../src/agent/env'
import type { RunStep } from '../../src/agent/jobs'
import { createRpc } from '../../src/agent/rpc'
import { runTool } from '../../src/agent/tools'
import { fakeHome, put, skill, snapshot } from '../fake-home'

type Added = { kind: string; title: string; steps: RunStep[]; targets: string[] }

function agent(lang: 'pt' | 'en' = 'en', { catalog = null, fetch }: { catalog?: unknown; fetch?: unknown } = {}) {
  const f = fakeHome()
  const project = join(f.root, 'shop')
  put(join(f.home, '.claude', 'CLAUDE.md'), 'Answer in short sentences.\n')
  put(join(f.home, '.claude', 'rules', 'commits.md'), 'Write the commit message in the imperative.\n')
  put(join(project, 'AGENTS.md'), 'Run the tests before a commit.\n')
  put(join(project, '.claude', 'rules', 'shop.md'), 'Prices have two decimals.\n')
  const ctx = createEnv({ home: f.home, os: process.platform === 'win32' ? 'win' : 'linux', env: {} })
  const added: Added[] = []
  const c = { catalog, entryByKey: () => null, index: { byId: {} }, installedIndex: { byId: {} }, jobs: { add: (j: Added) => (added.push(j), { id: String(added.length), ...j }) }, projectFolders: () => [project] }
  const rpc = createRpc({ c, ctx, fetch, settings: { get: () => ({ lang }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => lang, tool: async (task: Parameters<typeof runTool>[0]) => structuredClone(await runTool(structuredClone(task))) } as never)
  const call = <T>(method: string, args: unknown[] = [], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<T>
  async function run(job: Added) {
    const lines: string[] = []
    let ok = true
    for (const s of job.steps) if (s.run) ok = ((await s.run((t) => lines.push(t), {} as never)) as { ok?: boolean } | null)?.ok !== false && ok
    return { ok, log: lines.join('\n') }
  }
  return { ...f, project, call, added, run }
}

const ids = (c: ProfileChange): ChangeIds => ({ enable: c.enable.map((i) => i.id), store: c.store.map((i) => i.id) })
const RULE = 'claude:rule:commits'

describe('rules (R2 to R5)', () => {
  test('reads with no key and writes nothing: the files of every conversation, with ~, and the projects by id', async () => {
    const a = agent()
    const before = snapshot(a.root)
    const v = await a.call<RulesView>('rules', [null], false)
    const claude = v.ais.find((x) => x.ai === 'claude')!
    expect(claude.files.find((x) => x.id === RULE)).toMatchObject({ kind: 'rule', state: 'on', movable: true, path: expect.stringMatching(/^~/) })
    expect(claude.files.find((x) => x.name.endsWith('CLAUDE.md'))).toMatchObject({ kind: 'instructions', state: 'always', movable: false })
    expect(claude.total).toBeGreaterThan(0)
    expect(v).toMatchObject({ project: null, unify: null, projects: [{ id: expect.stringMatching(/^[0-9a-f]{16}$/) }] })
    expect(JSON.stringify(v.ais)).not.toContain('shop.md')
    expect(snapshot(a.root)).toEqual(before)
  })

  test('a project adds its own files, which do not move from here; a wrong id is refused and an unknown one is no project', async () => {
    const a = agent()
    const { projects } = await a.call<RulesView>('rules', [null])
    const v = await a.call<RulesView>('rules', [projects[0]!.id])
    expect(v.project).toBe(projects[0]!.id)
    expect(v.ais.find((x) => x.ai === 'claude')!.files.find((x) => x.path.includes('shop.md'))).toMatchObject({ state: 'project', movable: false })
    expect(v.unify).toMatchObject({ status: 'create', text: '@AGENTS.md' })
    await expect(a.call('rules', [a.project])).rejects.toThrow('project')
    expect(await a.call<RulesView>('rules', ['0'.repeat(16)])).toMatchObject({ project: null, unify: null })
  })
})

describe('unifyRules (R6)', () => {
  test('only with the key; creates the file, and a second time says it exists', async () => {
    const a = agent()
    const id = (await a.call<RulesView>('rules', [null])).projects[0]!.id
    const file = join(a.project, 'CLAUDE.md')
    await expect(a.call('unifyRules', [id], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    expect(existsSync(file)).toBe(false)
    expect(await a.call<UnifyResult>('unifyRules', [id])).toMatchObject({ ok: true })
    expect(readFileSync(file, 'utf8')).toBe('@AGENTS.md\n')
    expect(await a.call<UnifyResult>('unifyRules', [id])).toMatchObject({ ok: false, error: 'exists' })
    expect(await a.call<RulesView>('rules', [id])).toMatchObject({ unify: { status: 'uses' } })
  })

  test('a CLAUDE.md that showed up after the read stays as it was; a folder the agent does not know is refused', async () => {
    const a = agent()
    const id = (await a.call<RulesView>('rules', [null])).projects[0]!.id
    writeFileSync(join(a.project, 'CLAUDE.md'), 'mine\n')
    expect(await a.call<UnifyResult>('unifyRules', [id])).toMatchObject({ ok: false, error: 'exists' })
    expect(readFileSync(join(a.project, 'CLAUDE.md'), 'utf8')).toBe('mine\n')
    await expect(a.call('unifyRules', ['f'.repeat(16)])).rejects.toThrow('project')
  })
})

const TEXT = 'Write short answers.\n'
const own = (over: Partial<RuleRequest> = {}) => ({ do: 'install', from: { name: 'style.md', text: TEXT }, ais: ['claude'], project: null, ...over }) as RuleRequest
type Shown = Extract<RulePlanResult, { ok: true }>['plan']

describe('rulePlan and ruleApply (R12 to R15)', () => {
  const plan = async (a: ReturnType<typeof agent>, r: RuleRequest) => {
    const p = await a.call<RulePlanResult>('rulePlan', [r])
    if (!p.ok) throw p
    return p.plan as Shown
  }

  test('both need the key; the plan writes nothing, and the change runs, is listed and leaves again', async () => {
    const a = agent()
    const codex = join(a.home, '.codex', 'AGENTS.md')
    put(codex, 'My own text.\n')
    const r = own({ ais: ['claude', 'codex'] })
    const before = snapshot(a.root)
    await expect(a.call('rulePlan', [r], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    const p = await plan(a, r)
    expect(p).toMatchObject({ name: 'style', text: expect.stringContaining('short answers'), problems: [] })
    expect(p.targets.map((x) => [x.ais, x.action])).toEqual([[['claude'], 'create'], [['codex'], 'add']])
    expect(p.targets.every((x) => x.file.startsWith('~'))).toBe(true)
    await expect(a.call('ruleApply', [r, p.mark, false], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    expect(snapshot(a.root)).toEqual(before)

    const done = await a.call<Extract<RuleApplyResult, { ok: true }>>('ruleApply', [r, p.mark, false])
    expect(done).toMatchObject({ ok: true, failed: [] })
    expect(done.done).toHaveLength(2)
    expect(done.done[1]!.copy).toMatch(/^~/)
    expect(readFileSync(codex, 'utf8')).toContain('Write short answers.')
    expect((await a.call<RulesView>('rules', [null], false)).installed).toEqual([{ name: 'style', ais: ['claude', 'codex'], project: null }])

    const out: RuleRequest = { do: 'remove', name: 'style', ais: ['claude', 'codex'], project: null }
    const gone = await a.call('ruleApply', [out, (await plan(a, out)).mark, false])
    expect(gone).toMatchObject({ ok: true, failed: [] })
    expect(gone).not.toHaveProperty('unrecorded')
    expect(readFileSync(codex, 'utf8')).toBe('My own text.\n')
    // The record the terminal's `remove --undo` reads (core/cli-update-and-list.md R12).
    const record = join(a.home, '.specialist-agent', 'removals.json')
    expect(JSON.parse(readFileSync(record, 'utf8')).removals).toMatchObject([{ items: [{ kind: 'rule', name: 'style', ais: ['claude'] }, { kind: 'rule', name: 'style', ais: ['codex'], from: codex }] }])
    // One that cannot be noted still leaves, and says so.
    rmSync(record)
    mkdirSync(record)
    expect(await a.call('ruleApply', [r, (await plan(a, r)).mark, false])).toMatchObject({ ok: true })
    expect(await a.call('ruleApply', [out, (await plan(a, out)).mark, false])).toMatchObject({ ok: true, failed: [], unrecorded: true })
    expect(existsSync(join(a.home, '.claude', 'rules', 'style.md'))).toBe(false)
  })

  test('only the plan that was read runs: another text, or a file that changed, is refused and nothing is written', async () => {
    const a = agent()
    const p = await plan(a, own())
    const before = snapshot(a.root)
    expect(await a.call('ruleApply', [own({ from: { name: 'style', text: 'Other.' } } as never), p.mark, false])).toMatchObject({ ok: false, error: 'planChanged' })
    expect(snapshot(a.root)).toEqual(before)
    put(join(a.home, '.claude', 'rules', 'style.md'), 'mine\n')
    expect(await a.call('ruleApply', [own(), p.mark, false])).toMatchObject({ ok: false, error: 'planChanged' })
    expect((await plan(a, own())).problems).toMatchObject([{ ai: 'claude', problem: 'taken' }])
    expect(readFileSync(join(a.home, '.claude', 'rules', 'style.md'), 'utf8')).toBe('mine\n')
  })

  test('a request of another shape, a project that is not known and a bad text are refused', async () => {
    const a = agent()
    for (const bad of [null, {}, own({ ais: [] }), own({ ais: ['nobody'] as never }), own({ project: a.project }), { ...own(), do: 'other' }, own({ project: 'f'.repeat(16) })]) await expect(a.call('rulePlan', [bad])).rejects.toThrow()
    expect(await a.call('rulePlan', [own({ from: { name: 'style', text: ' ' } } as never)])).toMatchObject({ ok: false, error: 'empty' })
    expect(await a.call('rulePlan', [own({ from: { id: 'rule-none' } } as never)])).toMatchObject({ ok: false, error: 'unknown' })
  })

  test('a team policy that cannot be read stops the plan and the change', async () => {
    const a = agent()
    put(join(a.home, '.specialist-agent', 'policy.json'), JSON.stringify({ version: 1, broken: true, required: 'x' }))
    const p = await plan(a, own())
    expect(p.stops?.length).toBeGreaterThan(0)
    await expect(a.call('ruleApply', [own(), p.mark, false])).rejects.toMatchObject({ name: 'PolicyRefused' })
    expect(existsSync(join(a.home, '.claude', 'rules', 'style.md'))).toBe(false)
  })

  test('a catalog rule: downloaded once at its commit, and one with a risk only after it was read', async () => {
    const commit = 'a'.repeat(40)
    const item = (level: string) => ({ id: 'rule-tone', name: 'Tone', repo: 'owner/rules', kind: 'rule', env: ['ccpc'], cats: [], deps: [], need: [], req: {}, os: { win: 1, mac: 1, linux: 1 }, gh: { stars: 5, license: 'MIT' }, i: { t: 'rulefile', file: 'rules/tone.md', commit, sha256: createHash('sha256').update(TEXT).digest('hex') }, security: { level, commit, reading: { coverage: 'full', read: 1 } } })
    const asked: string[] = []
    const fetch = async (url: unknown) => (asked.push(String(url)), new Response(TEXT))
    const r = own({ from: { id: 'rule-tone' } } as never)
    const file = (a: ReturnType<typeof agent>) => join(a.home, '.claude', 'rules', 'rule-tone.md')
    const a = agent('en', { catalog: { items: [item('ok')], packs: [], cats: [] }, fetch })
    const p = await plan(a, r)
    expect(p.warn).toBeUndefined()
    expect(await a.call('ruleApply', [r, p.mark, false])).toMatchObject({ ok: true })
    expect(readFileSync(file(a), 'utf8')).toContain('Write short answers.')
    expect(asked).toHaveLength(1)
    expect(asked[0]).toContain(commit)

    const b = agent('en', { catalog: { items: [item('risk')], packs: [], cats: [] }, fetch })
    const risky = await plan(b, r)
    expect(risky.warn).toBe(true)
    expect(await b.call('ruleApply', [r, risky.mark, false])).toMatchObject({ ok: false })
    expect(existsSync(file(b))).toBe(false)
    expect(await b.call('ruleApply', [r, risky.mark, true])).toMatchObject({ ok: true })
  })
})

describe('libraryPreview and libraryMove (R7)', () => {
  test('stores a rule and brings it back, as jobs, only with the key and only for the plan shown', async () => {
    const a = agent()
    const file = join(a.home, '.claude', 'rules', 'commits.md')
    const before = snapshot(a.root)
    const plan = (await a.call<ProfileChange>('libraryPreview', [RULE, 'claude', false], false))!
    expect(plan).toMatchObject({ store: [{ id: RULE }], enable: [] })
    expect(plan.savings).toBeGreaterThan(0)
    expect(snapshot(a.root)).toEqual(before)
    await expect(a.call('libraryMove', [RULE, 'claude', false, ids(plan)], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    expect(a.added).toEqual([])

    await a.call('libraryMove', [RULE, 'claude', false, { enable: [], store: ['claude:rule:other'] }])
    expect(await a.run(a.added[0]!)).toMatchObject({ ok: false })
    expect(existsSync(file)).toBe(true)

    await a.call('libraryMove', [RULE, 'claude', false, ids(plan)])
    expect(a.added[1]).toMatchObject({ kind: 'disable', title: 'Store commits of Claude Code in the library', targets: [`library:${RULE}`] })
    expect(await a.run(a.added[1]!)).toMatchObject({ ok: true })
    expect(existsSync(file)).toBe(false)
    const stored = await a.call<RulesView>('rules', [null])
    expect(stored.ais.find((x) => x.ai === 'claude')!.files.find((x) => x.id === RULE)).toMatchObject({ state: 'library', movable: true, tokens: 0 })

    const back = (await a.call<ProfileChange>('libraryPreview', [RULE, 'claude', true]))!
    await a.call('libraryMove', [RULE, 'claude', true, ids(back)])
    expect(await a.run(a.added[2]!)).toMatchObject({ ok: true })
    expect(readFileSync(file, 'utf8')).toContain('imperative')
  })

  test('nothing to move: a file that always loads, and a rule that is not in the library', async () => {
    const a = agent()
    expect(await a.call('libraryPreview', [RULE, 'claude', true])).toBeNull()
    expect(await a.call('libraryPreview', ['claude:instructions:CLAUDE.md', 'claude', false])).toBeNull()
    expect(await a.call('libraryMove', [RULE, 'claude', true, { enable: [RULE], store: [] }])).toBeNull()
  })

  test('the team policy stops storing what it requires, before any job (core/team-policy.md R15)', async () => {
    const a = agent()
    put(join(a.home, '.specialist-agent', 'policy.json'), JSON.stringify({ version: 1, broken: true, required: 'x' }))
    const plan = (await a.call<ProfileChange>('libraryPreview', [RULE, 'claude', false]))!
    expect(plan.stops?.length).toBeGreaterThan(0)
    await expect(a.call('libraryMove', [RULE, 'claude', false, ids(plan)])).rejects.toMatchObject({ name: 'PolicyRefused' })
    expect(a.added).toEqual([])
  })
})

describe('overlap (R8)', () => {
  test('compares the global folder with the projects Claude Code knows, with ~ and no key, and writes nothing', async () => {
    const a = agent()
    put(join(a.home, '.claude', 'skills', 'notes', 'SKILL.md'), skill('notes', 'Keeps notes'))
    const second = join(a.home, 'work', 'site')
    put(join(second, '.claude', 'skills', 'notes', 'SKILL.md'), skill('notes', 'Keeps notes'))
    const json = join(a.home, '.claude.json')
    writeFileSync(json, JSON.stringify({ ...JSON.parse(readFileSync(json, 'utf8')), projects: { [second]: {} } }))
    const before = snapshot(a.root)
    const v = await a.call<OverlapView>('overlap', [], false)
    expect(v).toMatchObject({ projects: 1, overLimit: 0, invalidPolicies: [] })
    const g = v.ais.find((x) => x.ai === 'claude')!.groups.find((x) => x.names[0] === 'notes')!
    expect(g).toMatchObject({ type: 'copy', suggestion: 'use-global', places: [{ project: null }, { project: '~/work/site' }] })
    for (const p of g.places) expect(p.path).toMatch(/^~/)
    expect(snapshot(a.root)).toEqual(before)
  })
})
