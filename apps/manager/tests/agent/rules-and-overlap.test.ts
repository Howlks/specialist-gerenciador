// "Regras e sobreposição" in the agent (spec manager/rules-and-overlap.md): reading needs no key and writes nothing; the
// CLAUDE.md of a project and the library move only with the window key, never over a file. On a fake home: the real
// ~/.claude and ~/.specialist-agent are not touched.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createFakeHome, snapshot } from '../../../../packages/core/test/fake-home'
import type { ChangeIds, OverlapView, ProfileChange, RulesView, UnifyResult } from '../../src/shared/types'
import { createEnv } from '../../src/agent/env'
import type { RunStep } from '../../src/agent/jobs'
import { createRpc } from '../../src/agent/rpc'
import { runTool } from '../../src/agent/tools'

type Added = { kind: string; title: string; steps: RunStep[]; targets: string[] }

const put = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}
const skill = (name: string, about: string) => `---\nname: ${name}\ndescription: ${about}\n---\nDo it.\n`

function agent(lang: 'pt' | 'en' = 'en') {
  const f = createFakeHome()
  const project = join(f.root, 'shop')
  put(join(f.home, '.claude', 'CLAUDE.md'), 'Answer in short sentences.\n')
  put(join(f.home, '.claude', 'rules', 'commits.md'), 'Write the commit message in the imperative.\n')
  put(join(project, 'AGENTS.md'), 'Run the tests before a commit.\n')
  put(join(project, '.claude', 'rules', 'shop.md'), 'Prices have two decimals.\n')
  const ctx = createEnv({ home: f.home, os: process.platform === 'win32' ? 'win' : 'linux', env: {} })
  const added: Added[] = []
  const c = { catalog: null, entryByKey: () => null, index: { byId: {} }, jobs: { add: (j: Added) => (added.push(j), { id: String(added.length), ...j }) }, projectFolders: () => [project] }
  const rpc = createRpc({ c, ctx, settings: { get: () => ({ lang }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => lang, tool: async (task: Parameters<typeof runTool>[0]) => structuredClone(runTool(structuredClone(task))) } as never)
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
