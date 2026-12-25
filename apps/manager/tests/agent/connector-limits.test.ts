// The limits of a connector in the install plan (manager/install-plan-and-advanced-use.md R24, core/sandboxed-connector.md):
// the calls are the real ones over a fake home; no command runs, and the trial of the computer is a fake answer.
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { readMcpAdd } from '@specialist-agent/core/ai-recipe'
import { indexCatalog, loadCatalog } from '../../src/agent/catalog'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import type { RunStep } from '../../src/agent/jobs'
import { createOps } from '../../src/agent/ops'
import { createRpc } from '../../src/agent/rpc'
import type { OS, Plan } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const noExec: ExecLike = { has: () => false, which: () => null, tool: async () => ({ code: null, out: '', err: '', missing: true }), shell: async () => ({ code: 0, out: '', err: '' }), killAll() {} }
const NONE = { network: [], folders: [], env: [] }

function agent({ os = 'linux', ready = true }: { os?: OS; ready?: boolean | null } = {}) {
  const home = tempFolder('sa-limits-')
  mkdirSync(join(home, 'work'))
  mkdirSync(join(home, '.claude'))
  const ctx = createEnv({ home, os, env: {} })
  const { cat } = loadCatalog(ctx)
  const index = indexCatalog(cat)
  const jobs: { steps: RunStep[] }[] = []
  const requests: unknown[][] = []
  let trials = 0
  const ops = createOps({ ctx, claude: {} as never, exec: noExec, trash: async () => '/trash/x', registry: { get: () => ({ version: 1, items: {} }), unmark() {} } })
  const c = { index, catalog: cat, hw: null, ops, version: () => '4.0.0', entryByKey: () => null, jobs: { add: (j: { steps: RunStep[] }) => (jobs.push(j), { id: String(jobs.length), ...j }) }, handleRequest: (...r: unknown[]) => (requests.push(r), true), pendingRequest: null, pushState: () => undefined }
  // `ready: null`: the real check, which answers with no trial outside Linux.
  const sandbox = ready === null ? undefined : async () => (trials++, ready ? { ok: true as const, bwrap: '/usr/bin/bwrap' } : { ok: false as const, why: { pt: 'falta o bubblewrap.', en: 'bubblewrap is missing.' } })
  const rpc = createRpc({ c, ctx, settings: { get: () => ({ lang: 'en' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'en', sandbox } as never)
  const call = <T>(method: string, args: unknown[] = [], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<T>
  const npx = cat.items.find((m) => m.id === 'comfyui-mcp')!
  const remote = cat.items.find((m) => m.kind === 'mcp' && m.os.linux && (m.i.c ?? []).some((x) => x.includes('--transport')))!
  return { home, call, jobs, requests, npx, remote, trials: () => trials, plain: cat.items.find((m) => m.kind === 'skill' && m.os.linux)! }
}
const commands = (p: { steps: { k: string; file?: string; args?: string[] }[] }) => p.steps.filter((s) => s.k === 'exec').map((s) => [s.file, ...(s.args ?? [])].join(' '))

describe('the plan with a connector (R24)', () => {
  test('offers the limits only for a connector, and only asks the computer when one can have them', async () => {
    const a = agent()
    expect((await a.call<Plan>('plan', [[a.plain.id]])).sandbox).toBeUndefined()
    expect((await a.call<Plan>('plan', [[a.remote.id]])).sandbox).toMatchObject({ ids: [], why: { en: expect.stringContaining('remote') } })
    expect(a.trials()).toBe(0)
    const p = await a.call<Plan>('plan', [[a.npx.id]], false)
    expect(p.sandbox).toEqual({ ids: [a.npx.id] })
    expect(commands(p).join()).not.toContain('sandbox')
  })

  test('the lists reach the command, the fingerprint changes with them, and the job runs that plan', async () => {
    const a = agent()
    const lists = { network: ['API.github.com'], folders: ['~/work'], env: ['TOKEN'] }
    const open = await a.call<Plan>('plan', [[a.npx.id]])
    const p = await a.call<Plan>('plan', [[a.npx.id], 'claude', lists])
    expect(p.sandbox).toMatchObject({ limits: { network: ['api.github.com'], folders: [realpathSync(join(a.home, 'work'))], env: ['TOKEN'] } })
    expect(p.fingerprint).not.toBe(open.fingerprint)
    const [download, add] = commands(p)
    expect(download).toMatch(/^npm install .*--ignore-scripts/)
    expect(add).toContain('-- npx -y specialist-agent@4.0.0 sandbox --network api.github.com --folder ')
    // The names of the variables the line itself sets go in too: without them the sandbox would drop them.
    expect(add).toContain('--env TOKEN,COMFYUI_MCP_PANEL_AUTOINSTALL,COMFYUI_MCP_AUTOUPDATE -- npx')
    // The plan shown was another one: with the limits left out, nothing enters the queue.
    await expect(a.call('install', [[a.npx.id], false, p.fingerprint, null, 'claude'])).rejects.toThrow('plan-changed')
    expect(a.jobs).toEqual([])
    await a.call('install', [[a.npx.id], false, p.fingerprint, null, 'claude', lists])
    expect(commands(a.jobs[0]!)).toEqual(commands(p))
  })

  test('empty lists are the most closed; a bad entry comes back by name and does not install', async () => {
    const a = agent()
    expect(commands(await a.call<Plan>('plan', [[a.npx.id], 'claude', NONE]))[1]).toContain('sandbox --env COMFYUI_MCP_PANEL_AUTOINSTALL,COMFYUI_MCP_AUTOUPDATE -- npx')
    const lists = { network: ['https://x.com'], folders: ['~', '~/.claude', '~/none'], env: ['PATH'] }
    const p = await a.call<Plan>('plan', [[a.npx.id], 'claude', lists])
    expect(p.sandbox!.problems!.map((x) => x.code)).toEqual(['network', 'home', 'protected', 'missing', 'reserved'])
    await expect(a.call('install', [[a.npx.id], false, p.fingerprint, null, 'claude', lists])).rejects.toThrow('limits')
    for (const bad of [{}, 'x', { ...NONE, network: 'x' }, { ...NONE, env: [1] }]) await expect(a.call('plan', [[a.npx.id], 'claude', bad])).rejects.toThrow('limits')
    expect(a.jobs).toEqual([])
  })

  test('a connector that Claude Code already has is not said to be limited: it says how to give it limits', async () => {
    const a = agent()
    const name = readMcpAdd(a.npx.i.c![0]!)!.name
    writeFileSync(join(a.home, '.claude.json'), JSON.stringify({ mcpServers: { [name]: { command: 'npx', args: ['x'] } } }))
    const p = await a.call<Plan>('plan', [[a.npx.id], 'claude', NONE])
    expect(p.items.find((i) => i.id === a.npx.id)).toMatchObject({ status: 'skip', reason: 'already in Claude Code: to give it limits, remove it and install it again' })
    expect(commands(p)).toEqual([])
  })

  test('a computer that cannot limit says why, and asking for limits never installs the connector open', async () => {
    const a = agent({ ready: false })
    expect((await a.call<Plan>('plan', [[a.npx.id]])).sandbox).toMatchObject({ why: { en: 'bubblewrap is missing.' } })
    const p = await a.call<Plan>('plan', [[a.npx.id], 'claude', NONE])
    expect(p.items.find((i) => i.id === a.npx.id)).toMatchObject({ status: 'skip', reason: 'this system has no sandbox' })
    expect(commands(p)).toEqual([])
    for (const [os, word] of [['win', 'Windows'], ['mac', 'Mac']] as const) {
      const b = agent({ os, ready: null })
      expect((await b.call<Plan>('plan', [[b.npx.id]])).sandbox!.why!.en).toContain(word)
    }
  })

  test('with limits, a connector that cannot have them stays out and the rest goes in; without the key only the ids are stored (R17)', async () => {
    const a = agent()
    const p = await a.call<Plan>('plan', [[a.npx.id, a.remote.id, a.plain.id], 'claude', NONE])
    expect(Object.fromEntries(p.items.map((i) => [i.id, i.status]))).toMatchObject({ [a.npx.id]: 'install', [a.remote.id]: 'skip', [a.plain.id]: 'install' })
    await expect(a.call('install', [[a.npx.id], false, p.fingerprint, null, 'claude', { ...NONE, folders: ['~/work'] }], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    expect(JSON.stringify(a.requests)).not.toContain('work')
    expect(a.jobs).toEqual([])
  })
})
