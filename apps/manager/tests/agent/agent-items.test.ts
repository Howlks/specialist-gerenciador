// Agent items in the manager (docs/specs/core/agents-in-catalog.md R2, R4, R5): the scanner's entry and the job steps, in a fake home.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { indexCatalog, normalizeCatalog } from '@specialist-agent/core/catalog'
import { createClaude } from '../../src/agent/claude'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import type { RunStep } from '../../src/agent/jobs'
import { createOps } from '../../src/agent/ops'
import { aiController } from '../../src/agent/other-ais'
import { createScanner } from '../../src/agent/scanner'
import type { Catalog } from '../../src/shared/catalog'
import type { Entry } from '../../src/shared/types'
import { idleEligible, sourceLine, usageOf, weighsOnContext } from '../../src/interface/src/state/derived'
import { tempFolder } from '../temp-folder'

vi.mock('specialist-context', async (original) => (await import('@specialist-agent/core/test/only-judged')).onlyJudged(original))

const home = tempFolder('sa-agent-items-')

const exec: ExecLike = {
  has: () => false,
  which: () => null,
  tool: async () => ({ code: null, out: '', err: '', missing: true }),
  shell: async () => ({ code: 0, out: '', err: '' }),
  killAll() {},
}
const file = 'eng/reviewer.md'
const cat = normalizeCatalog({
  version: 1, starThreshold: 500, categories: { code: 'Código' }, kinds: { agent: 'Agente' }, environments: { ccpc: { name: 'PC', short: 'PC' } }, prerequisites: {},
  items: [{ id: 'crew', name: 'Crew', repo: 'owner/crew', kind: 'agent', env: ['ccpc'], cats: ['code'], gh: { stars: 1000 }, i: { t: 'agentfile', url: 'https://github.com/owner/crew', dir: 'crew', agents: [{ file, name: 'Reviewer' }] } }],
  packs: [],
} as never) as unknown as Catalog

const log: string[] = []
async function run(steps: RunStep[]) {
  for (const s of steps.filter((x) => x.k === 'fn')) {
    const r = await s.run!((t) => void log.push(t), {} as never)
    if (!r?.ok) return false
  }
  return true
}

test('an agent item installs, turns off and on, and leaves with its agents', async () => {
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const ops = createOps({ ctx, claude: {} as never, exec, registry: { get: () => ({ version: 1, items: {} }), unmark() {} }, trash: async (p) => (rmSync(p, { recursive: true, force: true }), '/trash/x') })
  const { scan } = createScanner(ctx, { claude: createClaude(ctx, exec), exec })
  const entry = async () => (await scan(cat, { items: {} } as never)).entries.find((e) => e.itemId === 'crew')
  const src = join(ctx.base, 'crew', ...file.split('/'))
  mkdirSync(join(src, '..'), { recursive: true })
  writeFileSync(src, '---\nname: Reviewer\n---\nBody\n')
  const on = join(home, '.claude', 'agents', 'reviewer.md')

  const plan = ops.installPlan(['crew'], cat, indexCatalog(cat), { lang: 'en', pc: null })
  expect(plan.steps.some((s) => s.label?.includes('Reviewer (every tool, the terminal included)'))).toBe(true)
  expect((await entry())!.can.toggle).toBe(false)
  expect(await run(plan.steps)).toBe(true)
  expect(existsSync(on)).toBe(true)

  let e = (await entry())!
  expect([e.kind, e.enabled, e.can.toggle, e.can.remove]).toEqual(['agent', true, true, true])
  expect(await run(ops.toggleSteps(e, false, { lang: 'pt' }))).toBe(true)
  e = (await entry())!
  expect([existsSync(on), e.enabled]).toEqual([false, false])

  writeFileSync(src, '---\nname: Reviewer\ntools: Bash\n---\nBody\n')
  expect(await run(ops.updateSteps(e, cat.items[0], { lang: 'pt', pc: null }))).toBe(false)
  expect(log.splice(0)).toEqual([expect.stringMatching(/^! O agente Reviewer mudou o que pede/)])
  expect(await run(ops.updateSteps(e, cat.items[0], { lang: 'en', pc: null }))).toBe(false)
  expect(log.splice(0)).toEqual([expect.stringMatching(/^! The agent Reviewer changed what it asks for/)])

  expect(await run(ops.toggleSteps(e, true, { lang: 'pt' }))).toBe(true)
  expect(existsSync(on)).toBe(true)
  expect(await run(ops.removeSteps((await entry())!, { lang: 'pt' }))).toBe(true)
  expect([existsSync(on), existsSync(join(ctx.base, 'crew'))]).toEqual([false, false])
  expect(await entry()).toBeUndefined()
})

/** A home of its own, with the item's clone, its agents installed and an agent file of the user. `moved` sets CLAUDE_CONFIG_DIR. */
async function setup(moved = false) {
  const h = tempFolder('sa-agent-items-')
  const claudeDir = join(h, moved ? 'claude-config' : '.claude')
  const ctx = createEnv({ home: h, os: 'linux', env: moved ? { CLAUDE_CONFIG_DIR: claudeDir } : {} })
  const trashed: string[] = []
  const ops = createOps({ ctx, claude: {} as never, exec, registry: { get: () => ({ version: 1, items: {} }), unmark() {} }, trash: async (p) => (trashed.push(p), rmSync(p, { recursive: true, force: true }), '/trash/x') })
  const { scan } = createScanner(ctx, { claude: createClaude(ctx, exec), exec })
  const entries = async () => (await scan(cat, { items: { crew: { at: '2026-12-01T00:00:00.000Z' } } } as never)).entries
  const entry = async (key: string) => (await entries()).find((e) => e.key === key) as Entry
  const src = join(ctx.base, 'crew', ...file.split('/'))
  mkdirSync(join(src, '..'), { recursive: true })
  writeFileSync(src, '---\nname: Reviewer\ndescription: Reviews the code of a change.\n---\nBody\n')
  const at = (name: string) => join(claudeDir, 'agents', name)
  expect(await run(ops.installPlan(['crew'], cat, indexCatalog(cat), { lang: 'en', pc: null }).steps)).toBe(true)
  writeFileSync(at('mine.md'), '---\nname: my-helper\ndescription: Helps me with releases.\n---\nMy text\n')
  return { h, claudeDir, ctx, ops, entries, entry, src, at, trashed }
}
const total = (count: Record<string, number>) => ({ days: 30, from: '2026-11-25', count, last: {}, perDay: {}, updatedAt: null, files: 1 }) as never

test('agents weigh and are counted: the item as one entry, the user\'s own file as another (R5, R12, R13)', async () => {
  const t = await setup()
  const list = (await t.entries()).filter((e) => e.kind === 'agent')
  expect(list.map((e) => e.key).sort()).toEqual(['agent:mine', 'folder:crew'])
  const items = aiController(t.ctx).items('claude')
  const cost = (name: string) => items.find((i) => i.name === name)!.tokens
  const crew = await t.entry('folder:crew')
  const mine = await t.entry('agent:mine')
  expect(crew).toMatchObject({ ai: 'claude', enabled: true, tokens: cost('Reviewer'), installedAt: '2026-12-01T00:00:00.000Z', inventory: { agents: ['Reviewer'] } })
  expect(mine).toMatchObject({ ai: 'claude', source: 'agent', name: 'my-helper', itemId: null, enabled: true, tokens: cost('my-helper'), can: { toggle: true, update: false, remove: true } })
  for (const e of [crew, mine]) expect([weighsOnContext(e), idleEligible(e)]).toEqual([true, true])
  expect(usageOf(crew, total({ 'agent:Reviewer': 3, 'agent:my-helper': 5 }))!.uses).toBe(3)
  expect(usageOf(mine, total({ 'agent:Reviewer': 3, 'agent:my-helper': 5 }))!.uses).toBe(5)
})

test('an agent of the user goes to the library and back, and removing sends only its file to the trash (R12)', async () => {
  const t = await setup()
  const text = readFileSync(t.at('mine.md'), 'utf8')
  expect(await run(t.ops.toggleSteps(await t.entry('agent:mine'), false, { lang: 'pt' }))).toBe(true)
  expect(existsSync(t.at('mine.md'))).toBe(false)
  const off = await t.entry('agent:mine')
  expect(off).toMatchObject({ enabled: false, stored: true, can: { toggle: true, remove: false } })
  expect(await run(t.ops.toggleSteps(off, true, { lang: 'pt' }))).toBe(true)
  expect(readFileSync(t.at('mine.md'), 'utf8')).toBe(text)
  expect(await run(t.ops.removeSteps(await t.entry('agent:mine'), { lang: 'pt' }))).toBe(true)
  expect([t.trashed, existsSync(t.at('reviewer.md'))]).toEqual([[t.at('mine.md')], true])
  expect(await t.entry('agent:mine')).toBeUndefined()
})

test('the agents a profile stashed stay with their item: it shows off, turns on, updates in place and leaves whole (R14)', async () => {
  const t = await setup()
  const stash = () => aiController(t.ctx).store(['claude:agent:reviewer'], { ai: 'claude', noRouter: true })
  stash()
  let crew = await t.entry('folder:crew')
  expect(crew).toMatchObject({ enabled: false, can: { toggle: true, remove: true }, inventory: { agents: ['Reviewer'] } })
  expect(crew.tokens).toBeGreaterThan(0)
  expect((await t.entries()).some((e) => e.key === 'agent:reviewer')).toBe(false)

  // The update reaches the stashed copy, and it stays stashed.
  writeFileSync(t.src, '---\nname: Reviewer\ndescription: Reviews better.\n---\nNew body\n')
  const steps = t.ops.updateSteps(crew, cat.items[0], { lang: 'pt', pc: null })
  expect(await run(steps)).toBe(true)
  expect(existsSync(t.at('reviewer.md'))).toBe(false)

  expect(await run(t.ops.toggleSteps(await t.entry('folder:crew'), true, { lang: 'pt' }))).toBe(true)
  expect(readFileSync(t.at('reviewer.md'), 'utf8')).toContain('New body')
  expect((await t.entry('folder:crew')).enabled).toBe(true)

  stash()
  crew = await t.entry('folder:crew')
  expect(await run(t.ops.removeSteps(crew, { lang: 'pt' }))).toBe(true)
  expect((await t.entries()).filter((e) => e.source === 'folder' || e.source === 'agent').map((e) => e.key)).toEqual(['agent:mine'])
  expect(aiController(t.ctx).items('claude').filter((i) => i.name === 'Reviewer')).toEqual([])
})

test('with the clone deleted by hand, the agents that stayed show as files of their own (R12)', async () => {
  const t = await setup()
  rmSync(join(t.ctx.base, 'crew'), { recursive: true })
  expect((await t.entries()).filter((e) => e.source === 'agent').map((e) => e.key).sort()).toEqual(['agent:mine', 'agent:reviewer'])
})

test.each([false, true])('the item is copied to, listed in, turned off in and removed from the folder Claude Code reads (CLAUDE_CONFIG_DIR set: %s)', async (moved) => {
  const t = await setup(moved)
  const label = t.ops.installPlan(['crew'], cat, indexCatalog(cat), { lang: 'en', pc: null }).steps.find((s) => s.label?.includes('Reviewer ('))!.label
  expect(label).toContain(moved ? `Copy to ${join(t.claudeDir, 'agents')}: ` : 'Copy to ~/.claude/agents: ')
  expect(readFileSync(t.at('reviewer.md'), 'utf8')).toContain('Reviews the code')
  expect((await t.entries()).filter((e) => e.kind === 'agent').map((e) => e.key).sort()).toEqual(['agent:mine', 'folder:crew'])
  expect(sourceLine(await t.entry('agent:mine'), String as never, t.h).replaceAll('\\', '/')).toBe(moved ? '~/claude-config/agents/mine.md' : '~/.claude/agents/mine.md')

  expect(await run(t.ops.toggleSteps(await t.entry('folder:crew'), false, { lang: 'pt' }))).toBe(true)
  expect([existsSync(t.at('reviewer.md')), (await t.entry('folder:crew')).enabled]).toEqual([false, false])
  expect(await run(t.ops.toggleSteps(await t.entry('folder:crew'), true, { lang: 'pt' }))).toBe(true)
  expect([existsSync(t.at('reviewer.md')), (await t.entry('folder:crew')).enabled]).toEqual([true, true])

  // A profile's stash comes back to the same folder.
  aiController(t.ctx).store(['claude:agent:reviewer'], { ai: 'claude', noRouter: true })
  expect([existsSync(t.at('reviewer.md')), (await t.entry('folder:crew')).enabled]).toEqual([false, false])
  expect(await run(t.ops.toggleSteps(await t.entry('folder:crew'), true, { lang: 'pt' }))).toBe(true)
  expect(existsSync(t.at('reviewer.md'))).toBe(true)

  expect(await run(t.ops.removeSteps(await t.entry('folder:crew'), { lang: 'pt' }))).toBe(true)
  expect([existsSync(t.at('reviewer.md')), existsSync(t.at('mine.md'))]).toEqual([false, true])
  if (moved) expect(existsSync(join(t.h, '.claude', 'agents'))).toBe(false)
})
