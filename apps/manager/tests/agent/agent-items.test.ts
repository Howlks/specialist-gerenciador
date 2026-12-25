// Agent items in the manager (docs/specs/core/agents-in-catalog.md R2, R4, R5): the scanner's entry and the job steps, in a fake home.
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { indexCatalog, normalizeCatalog } from '@specialist-agent/core/catalog'
import { createClaude } from '../../src/agent/claude'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import type { RunStep } from '../../src/agent/jobs'
import { createOps } from '../../src/agent/ops'
import { createScanner } from '../../src/agent/scanner'
import type { Catalog } from '../../src/shared/catalog'
import { tempFolder } from '../temp-folder'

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
  const ops = createOps({ ctx, claude: {} as never, exec, registry: { unmark() {} }, trash: async (p) => (rmSync(p, { recursive: true, force: true }), true) })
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
