// Install plan in the agent: the core's warnings and the program updates.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { indexCatalog } from '@specialist-agent/core/catalog'
import { checkoutSteps } from '@specialist-agent/core/pinning'
import { buildPlan, hasTorch } from '@specialist-agent/core/plan'
import type { Step } from '@specialist-agent/core/types'
import { loadCatalog } from '../../src/agent/catalog'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import { createJobs } from '../../src/agent/jobs'
import { createOps, toJobStep } from '../../src/agent/ops'
import { planFingerprint } from '../../src/agent/rpc'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry, PC } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const tmp = () => tempFolder('sa-plano-')
const ctxFor = (home: string) => createEnv({ home, os: 'linux', env: {} })
const { cat } = loadCatalog(ctxFor(tmp()))

const noExec: ExecLike = {
  has: () => false,
  which: () => null,
  tool: async () => ({ code: null, out: '', err: '', missing: true }),
  shell: async () => ({ code: 0, out: '', err: '' }),
  killAll() {},
}

const nvidia = { os: 'linux', name: 'PC', source: 'teste', brand: 'nvidia', vram: 12, ram: 32 } as unknown as PC

function opsFor() {
  const ctx = ctxFor(tmp())
  return { ctx, ops: createOps({ ctx, claude: {} as never, exec: noExec, trash: async () => '/trash/x', registry: { get: () => ({ version: 1, items: {} }), unmark() {} } }) }
}

test('updating a program with {TORCH} uses the wheel of the PC\'s GPU, like the folder one', () => {
  const { ops } = opsFor()
  const base = cat.items[0]!
  const m = { ...base, id: 'prog-torch', os: { win: true, mac: true, linux: true }, i: { t: 'repo', url: 'https://github.com/x/y', dir: 'y', all: ['uv pip install torch --torch-backend={TORCH}'] } } as CatalogItem
  const e = { key: 'program:prog-torch', source: 'program', id: 'prog-torch', name: 'Prog', itemId: 'prog-torch' } as Entry
  const cmds = (pc: PC | null) => ops.updateSteps(e, m, { lang: 'pt', pc }).map((s) => s.cmd || '').join('\n')
  expect(cmds(nvidia)).toContain('--torch-backend=cuda')
  expect(cmds(null)).toContain('--torch-backend=cpu')
})

test('updating a pip folder runs the same command as installing it, with the Windows quotes (R6)', () => {
  const ctx = createEnv({ home: tmp(), os: 'win', env: {} })
  const ops = createOps({ ctx, claude: {} as never, exec: noExec, trash: async () => '/trash/x', registry: { get: () => ({ version: 1, items: {} }), unmark() {} } })
  const base = cat.items[0]!
  const m = { ...base, id: 'voz', os: { win: true, mac: true, linux: true }, i: { t: 'pip', dir: 'voz', pkgs: "'a>=1' b" } } as CatalogItem
  const e = { key: 'folder:voz', source: 'folder', id: 'voz', name: 'Voz', itemId: 'voz', path: join(ctx.base, 'voz') } as Entry
  const update = ops.updateSteps(e, m, { lang: 'pt', pc: null }).find((s) => s.k === 'shell')!
  const install = buildPlan(['voz'], { ...cat, items: [m] }, indexCatalog({ ...cat, items: [m] }), { os: 'win', base: ctx.base, home: ctx.home, pc: null })
  const installCmd = install.items[0]!.steps.find((s) => s.type === 'shell')!
  expect(update.cmd).toBe('uv pip install --upgrade --torch-backend=auto "a>=1" b')
  expect(installCmd.type === 'shell' && installCmd.cmd).toBe('uv pip install --torch-backend=auto "a>=1" b')
})

test('a connector that is already in Claude Code stays as it is, instead of a command that fails', async () => {
  const { ctx, ops } = opsFor()
  const index = indexCatalog(cat)
  const steps = () => ops.installPlan(['playwright-mcp'], cat, index, { lang: 'en', pc: null }).steps.filter((s) => s.itemId === 'playwright-mcp' && s.k !== 'header')
  expect(steps()).toMatchObject([{ k: 'shell', cmd: expect.stringMatching(/^claude mcp add /) }])
  mkdirSync(join(ctx.home, '.claude'), { recursive: true })
  writeFileSync(join(ctx.home, '.claude.json'), JSON.stringify({ mcpServers: { playwright: { command: 'npx', args: ['mine'] } } }))
  const [step, ...more] = steps()
  expect(more).toEqual([])
  expect(step).toMatchObject({ k: 'fn', label: 'playwright already exists in Claude Code: left as it is.' })
  const log: string[] = []
  expect(await step!.run!((l) => void log.push(l), {} as never)).toEqual({ ok: true })
  expect(log).toEqual(['playwright already exists in Claude Code: left as it is.'])
})

test('the plan delivered to the window carries the core warnings, with the ids of each', () => {
  const { ctx, ops } = opsFor()
  const index = indexCatalog(cat)
  const m = cat.items.find((x) => x.os.linux && hasTorch(x))!
  const p = ops.installPlan([m.id], cat, index, { lang: 'en', pc: nvidia })
  const core = buildPlan([m.id], cat, index, { os: ctx.os, base: ctx.base, home: ctx.home, pc: nvidia })
  expect(p.warnings).toEqual(core.notices.map((n) => ({ k: n.k, ids: n.items.map((x) => x.m.id) })))
  expect(p.warnings.find((w) => w.k === 'torch')?.ids).toContain(m.id)
})

test('the fingerprint of a real plan is the same on every build, and changes when what runs changes (install-plan R20)', async () => {
  const { ops } = opsFor()
  const index = indexCatalog(cat)
  const m = cat.items.find((x) => x.os.linux && hasTorch(x))!
  const fingerprint = (pc: PC | null) => planFingerprint(ops.installPlan([m.id], cat, index, { lang: 'pt', pc }))
  expect(await fingerprint(nvidia)).toBe(await fingerprint(nvidia))
  // Another GPU turns {TORCH} into another wheel: another command, another plan.
  expect(await fingerprint(null)).not.toBe(await fingerprint(nvidia))
})
test('in the queue, a folder that already exists is only reused if it is a clone of the same address', async () => {
  const URL = 'https://github.com/dono/projeto'
  const calls: string[] = []
  const exec: ExecLike = { ...noExec, tool: async (file) => (calls.push(file), { code: 0, out: '', err: '' }) }
  const jobs = createJobs({ exec })
  const run = async (dir: string) => {
    const j = jobs.add({ kind: 'install', title: 't', targets: ['a'], steps: [{ k: 'header', itemId: 'a', label: 'A' }, { k: 'exec', file: 'git', args: ['clone', URL, dir], unlessExists: dir, cloneOf: URL }] })
    for (let n = 0; n < 100 && ['queued', 'running'].includes(jobs.list().find((x) => x.id === j.id)!.state); n++) await new Promise((r) => setTimeout(r, 10))
    return jobs.list().find((x) => x.id === j.id)!
  }
  const other = join(tmp(), 'projeto')
  mkdirSync(other)
  writeFileSync(join(other, 'meu.txt'), 'da pessoa')
  const failed = await run(other)
  expect(failed.state).toBe('error')
  expect(failed.log.join('\n')).toContain('não é um clone de ' + URL)
  expect(readFileSync(join(other, 'meu.txt'), 'utf8')).toBe('da pessoa')
  const same = join(tmp(), 'projeto')
  mkdirSync(join(same, '.git'), { recursive: true })
  writeFileSync(join(same, '.git', 'config'), `[remote "origin"]\n\turl = git@github.com:dono/projeto.git\n`)
  const used = await run(same)
  expect(used.state).toBe('done')
  expect(used.steps.at(-1)!.state).toBe('skipped')
  expect(calls).toEqual([])
})

test('in the queue, the steps to the analyzed commit only run right after a fresh clone (core/install-plan.md R26)', async () => {
  const URL = 'https://github.com/dono/projeto'
  const COMMIT = 'b5b01ac4f889a1d2c3e4f5a6b7c8d9e0f1a2b3c4'
  const calls: string[] = []
  const exec: ExecLike = { ...noExec, tool: async (file, args) => (calls.push([file, ...(args ?? [])].join(' ')), { code: 0, out: '', err: '' }) }
  const jobs = createJobs({ exec })
  const run = async (dir: string) => {
    calls.length = 0
    const clone: Step = { type: 'exec', file: 'git', args: ['clone', URL, dir], unlessExists: dir, cloneOf: URL }
    const steps = [clone, ...checkoutSteps(dir, COMMIT, { afterClone: true })].map((s) => toJobStep(s))
    const j = jobs.add({ kind: 'install', title: 't', targets: [dir], steps: [{ k: 'header', itemId: 'a', label: 'A' }, ...steps] })
    for (let n = 0; n < 100 && ['queued', 'running'].includes(jobs.list().find((x) => x.id === j.id)!.state); n++) await new Promise((r) => setTimeout(r, 10))
    return jobs.list().find((x) => x.id === j.id)!
  }
  const fresh = await run(join(tmp(), 'novo'))
  expect(fresh.state).toBe('done')
  expect(calls.map((c) => c.split(' ').slice(0, 2).join(' '))).toEqual(['git clone', 'git fetch', 'git checkout'])
  expect(calls[2]).toBe(`git checkout --detach ${COMMIT}`)
  const same = join(tmp(), 'projeto')
  mkdirSync(join(same, '.git'), { recursive: true })
  writeFileSync(join(same, '.git', 'config'), `[remote "origin"]\n\turl = ${URL}\n`)
  const kept = await run(same)
  expect(kept.state).toBe('done')
  expect(kept.steps.slice(1).map((s) => s.state)).toEqual(['skipped', 'skipped', 'skipped'])
  expect(calls).toEqual([])
})

test('in the queue, a fetch of the analyzed commit that fails removes the fresh clone, and the next install clones again (job-queue R8)', async () => {
  const URL = 'https://github.com/dono/projeto'
  const COMMIT = 'b5b01ac4f889a1d2c3e4f5a6b7c8d9e0f1a2b3c4'
  const calls: string[] = []
  let fetchOk = false
  const exec: ExecLike = {
    ...noExec,
    tool: async (file, args = []) => {
      calls.push([file, ...args].join(' '))
      // The fake clone creates the folder, like git does.
      if (args[0] === 'clone') mkdirSync(join(args.at(-1)!, '.git'), { recursive: true })
      return { code: args[0] === 'fetch' && !fetchOk ? 128 : 0, out: '', err: '' }
    },
  }
  const jobs = createJobs({ exec })
  const dir = join(tmp(), 'projeto')
  const run = async () => {
    calls.length = 0
    const clone: Step = { type: 'exec', file: 'git', args: ['clone', URL, dir], unlessExists: dir, cloneOf: URL }
    const steps = [clone, ...checkoutSteps(dir, COMMIT, { afterClone: true })].map((s) => toJobStep(s))
    const j = jobs.add({ kind: 'install', title: 't', targets: [dir], steps: [{ k: 'header', itemId: 'a', label: 'A' }, ...steps] })
    for (let n = 0; n < 100 && ['queued', 'running'].includes(jobs.list().find((x) => x.id === j.id)!.state); n++) await new Promise((r) => setTimeout(r, 10))
    return jobs.list().find((x) => x.id === j.id)!
  }
  const failed = await run()
  expect(failed.state).toBe('error')
  expect(failed.steps.slice(1).map((s) => s.state)).toEqual(['ok', 'error', 'skipped'])
  expect(existsSync(dir)).toBe(false)
  expect(failed.log.join('\n')).toContain('não chegou ao commit analisado')
  fetchOk = true
  const retry = await run()
  expect(retry.state).toBe('done')
  expect(calls.map((c) => c.split(' ').slice(0, 2).join(' '))).toEqual(['git clone', 'git fetch', 'git checkout'])
})

test('a blocked item gets no step and comes out skipped with the reason; the rest of the plan installs (security-phase-2 R13)', () => {
  const { ops } = opsFor()
  const [a, b] = cat.items.filter((m) => m.os.linux && m.i.t === 'cmd')
  const blocked = { ...a!, security: { ...(a!.security || { level: 'ok', checks: [], findings: [] }), reviewed: { blocked: true, note: 'motivo' } } } as CatalogItem
  const fake = { ...cat, items: cat.items.map((m) => (m.id === a!.id ? blocked : m)) }
  const index = indexCatalog(fake)
  for (const lang of ['pt', 'en'] as const) {
    const p = ops.installPlan([a!.id, b!.id], fake, index, { lang, pc: null })
    expect(p.items.find((i) => i.id === a!.id)).toMatchObject({ status: 'skip', reason: lang === 'pt' ? 'bloqueado pela curadoria' : 'blocked by curation' })
    expect(p.items.find((i) => i.id === b!.id)!.status).toBe('install')
    expect(p.steps.some((s) => s.itemId === a!.id)).toBe(false)
    expect(p.steps.some((s) => s.itemId === b!.id)).toBe(true)
  }
})

test('the agent refuses an install of only blocked items, even with the window key, and creates no job', async () => {
  const { createRpc, ArgumentError } = await import('../../src/agent/rpc')
  const blocked = { ...cat.items[0]!, security: { level: 'ok', checks: [], findings: [], reviewed: { blocked: true } } } as CatalogItem
  const added: unknown[] = []
  const c = { index: { byId: { [blocked.id]: blocked } }, installedIndex: { byId: { [blocked.id]: blocked } }, catalog: cat, hw: null, pendingRequest: null, jobs: { add: (j: unknown) => (added.push(j), 'job') }, ops: { installPlan: () => { throw new Error('no plan for a blocked item') } } }
  const rpc = createRpc({ c, ctx: { home: '/no-home' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
  const install = rpc.call('install', [[blocked.id], true], { languages: [], confirmed: true } as never)
  await expect(install).rejects.toBeInstanceOf(ArgumentError)
  await expect(install).rejects.toThrow('blocked')
  expect(added).toEqual([])
  // Without the window key either: the refusal comes first, so no install request is stored and no window opens.
  let stored = 0
  Object.assign(c, { handleRequest: () => (stored++, true) })
  await expect(rpc.call('install', [[blocked.id], true], { languages: [], confirmed: false } as never)).rejects.toThrow('blocked')
  expect(stored).toBe(0)
})

test('a blocked item gets no update step: curation often blocks a bad new release (security-phase-2 R13)', () => {
  const { ops } = opsFor()
  const base = cat.items[0]!
  const m = { ...base, id: 'prog-blocked', os: { win: true, mac: true, linux: true }, i: { t: 'repo', url: 'https://github.com/x/y', dir: 'y', all: ['uv pip install -r requirements.txt'] } } as CatalogItem
  const e = { key: 'program:prog-blocked', source: 'program', id: 'prog-blocked', name: 'Prog', itemId: 'prog-blocked' } as Entry
  expect(ops.updateSteps(e, m, { lang: 'pt', pc: null }).length).toBeGreaterThan(0)
  const blocked = { ...m, security: { level: 'ok', checks: [], findings: [], reviewed: { blocked: true } } } as CatalogItem
  expect(ops.updateSteps(e, blocked, { lang: 'pt', pc: null })).toEqual([])
})