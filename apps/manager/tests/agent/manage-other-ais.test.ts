// Managing the AIs other than Claude Code from the window (manage-cursor-and-codex.md): off and on through the library,
// remove with a copy, install into the AI picked in the plan. The calls and the job steps are the real ones, over a fake
// home; no command runs, and the real ~/.cursor, ~/.codex, ~/.claude and ~/.specialist-agent are never touched.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { indexCatalog, loadCatalog } from '../../src/agent/catalog'
import { createClaude } from '../../src/agent/claude'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import type { RunStep } from '../../src/agent/jobs'
import { createOps } from '../../src/agent/ops'
import { aiController } from '../../src/agent/other-ais'
import { createRpc, planFingerprint } from '../../src/agent/rpc'
import { createScanner } from '../../src/agent/scanner'
import type { Entry, Plan } from '../../src/shared/types'
import { AIS, AI_NAME, TABLE_AIS, type TableAi } from 'specialist-context'
import { tempFolder } from '../temp-folder'

/** Where each of the other five keeps skills and connectors on Linux (core/controller-adapters.md R11). */
const TABLE: Record<TableAi, { skills: string; file: string; key: string[] }> = {
  antigravity: { skills: '.gemini/config/skills', file: '.gemini/config/mcp_config.json', key: ['mcpServers'] },
  vscode: { skills: '.copilot/skills', file: '.copilot/mcp-config.json', key: ['mcpServers'] },
  'gemini-cli': { skills: '.gemini/skills', file: '.gemini/settings.json', key: ['mcpServers'] },
  windsurf: { skills: '.config/devin/skills', file: '.config/devin/mcp_config.json', key: ['mcpServers'] },
  opencode: { skills: '.config/opencode/skills', file: '.config/opencode/opencode.json', key: ['mcp'] },
}

const noExec: ExecLike = {
  has: () => false,
  which: () => null,
  tool: async () => ({ code: null, out: '', err: '', missing: true }),
  shell: async () => ({ code: 0, out: '', err: '' }),
  killAll() {},
}

function write(file: string, text: string | object) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof text === 'string' ? text : JSON.stringify(text, null, 2))
}

interface Queued {
  kind: string
  title: string
  targets: string[]
  steps: RunStep[]
  meta: Record<string, unknown>
}

/** The agent's calls over a fake home with Claude Code and, unless left out, Cursor and Codex. */
async function agent({ cursor = true, codex = true, others = [] }: { cursor?: boolean; codex?: boolean; others?: readonly TableAi[] } = {}) {
  const home = tempFolder('sa-manage-')
  const skill = (name: string) => `---\nname: ${name}\ndescription: What ${name} does.\n---\n\n# ${name}\n`
  write(join(home, '.claude', 'skills', 'mine', 'SKILL.md'), skill('mine'))
  if (cursor) {
    write(join(home, '.cursor', 'skills', 'cursor-web', 'SKILL.md'), skill('cursor-web'))
    write(join(home, '.cursor', 'mcp.json'), { mcpServers: { playwright: { command: 'npx', args: ['@playwright/mcp@latest'], env: { TOKEN: 'kept' } }, other: { url: 'https://mcp.example.com/mcp' } } })
  }
  if (codex) {
    write(join(home, '.codex', 'config.toml'), '# my settings\nmodel = "gpt-5"\n\n[mcp_servers.blender]\ncommand = "uvx"\nargs = ["blender-mcp"]\n')
    write(join(home, '.agents', 'skills', 'shared-data', 'SKILL.md'), skill('shared-data'))
  }
  const ctx = createEnv({ home, os: 'linux', env: {} })
  for (const ai of others) {
    write(join(home, TABLE[ai].file), '{}\n')
    write(join(home, TABLE[ai].skills, `${ai}-own`, 'SKILL.md'), skill(`${ai}-own`))
    aiController(ctx).register(ai, 'playwright', { command: 'npx', args: ['@playwright/mcp@latest'], env: { TOKEN: 'kept' } })
  }
  const { cat } = loadCatalog(ctx)
  const index = indexCatalog(cat)
  const scanner = createScanner(ctx, { claude: createClaude(ctx, noExec), exec: noExec })
  let entries: Entry[] = []
  const rescan = async () => void (entries = (await scanner.scan(cat)).entries)
  await rescan()
  const queue: Queued[] = []
  const trashed: string[] = []
  const unmarked: unknown[] = []
  const requests: unknown[][] = []
  const ops = createOps({ ctx, claude: {} as never, exec: noExec, trash: async (p) => (trashed.push(p), '/trash/x'), registry: { get: () => ({ version: 1, items: {} }), unmark: (id: unknown) => void unmarked.push(id) } as never })
  const c = {
    index, installedIndex: index,
    catalog: cat,
    hw: null,
    ops,
    entryByKey: (k: string) => entries.find((e) => e.key === k) || null,
    jobs: { add: (j: Queued) => (queue.push(j), { id: String(queue.length), ...j }) },
    handleRequest: (...r: unknown[]) => (requests.push(r), true),
    pendingRequest: null,
    pushState: () => undefined,
  }
  const rpc = createRpc({ c, ctx, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
  const call = (method: string, args: unknown[], confirmed = true) => rpc.call(method, args, { languages: [], confirmed }) as Promise<unknown>
  /** Runs the `fn` steps of the last job, like the queue; says whether they all ended well and what they logged. */
  async function run(job = queue.at(-1)!) {
    const log: string[] = []
    let ok = true
    for (const s of job.steps) if (s.k === 'fn') ok = !!(await s.run!((x: string) => void log.push(x), {} as never, undefined as never, undefined as never))?.ok && ok
    await rescan()
    return { ok, log: log.join('\n') }
  }
  return { home, call, run, rescan, queue, trashed, unmarked, requests, ctx, entry: (k: string) => entries.find((e) => e.key === k), text: (...p: string[]) => readFileSync(join(home, ...p), 'utf8') }
}

describe('Claude Code items a profile stashed (scan-installed.md R18)', () => {
  test('they stay in the list, turned off, and turning one on puts it back where it was', async () => {
    const a = await agent()
    write(join(a.home, '.claude.json'), { mcpServers: { weather: { type: 'stdio', command: 'npx', args: ['weather-mcp'], env: { TOKEN: 'kept' } } } })
    const before = [a.text('.claude', 'skills', 'mine', 'SKILL.md'), a.text('.claude.json')]
    aiController(a.ctx).store(['claude:skill:mine', 'claude:mcp:weather'], { ai: 'claude', noRouter: true })
    expect(existsSync(join(a.home, '.claude', 'skills', 'mine'))).toBe(false)
    await a.rescan()
    expect(a.entry('skill:mine')).toMatchObject({ ai: 'claude', source: 'skill', id: 'mine', enabled: false, stored: true, can: { toggle: true, remove: false, open: false } })
    expect(a.entry('mcp:weather')).toMatchObject({ ai: 'claude', source: 'mcp', enabled: false, stored: true, can: { toggle: true, remove: false } })
    expect(JSON.stringify(a.entry('mcp:weather'))).not.toContain('kept')
    for (const key of ['skill:mine', 'mcp:weather']) {
      await a.call('toggle', [key, true])
      expect((await a.run()).ok, key).toBe(true)
      expect(a.entry(key), key).toMatchObject({ enabled: true, can: { toggle: true, remove: true } })
      expect(a.entry(key)!.stored, key).toBeUndefined()
    }
    expect(a.text('.claude', 'skills', 'mine', 'SKILL.md')).toBe(before[0])
    expect(JSON.parse(a.text('.claude.json'))).toEqual(JSON.parse(before[1]!))
  })

  test('one put there again by hand counts once, as the enabled one', async () => {
    const a = await agent()
    const text = a.text('.claude', 'skills', 'mine', 'SKILL.md')
    aiController(a.ctx).store(['claude:skill:mine'], { ai: 'claude', noRouter: true })
    write(join(a.home, '.claude', 'skills', 'mine', 'SKILL.md'), text)
    await a.rescan()
    expect(a.entry('skill:mine')).toMatchObject({ enabled: true })
    expect(a.entry('skill:mine')!.stored).toBeUndefined()
  })
})

describe('off and on in another AI (R1 to R5)', () => {
  test('a skill goes to the library, stays in the list to turn on, and comes back to its folder', async () => {
    const a = await agent()
    await a.call('toggle', ['cursor:skill:cursor-web', false])
    expect(a.queue.at(-1)).toMatchObject({ kind: 'disable', targets: ['cursor:skill:cursor-web'] })
    expect((await a.run()).ok).toBe(true)
    expect(existsSync(join(a.home, '.cursor', 'skills', 'cursor-web'))).toBe(false)
    expect(a.entry('cursor:skill:cursor-web')).toMatchObject({ enabled: false, stored: true, can: { toggle: true, remove: false, open: false } })
    // The router skill and the manager's connector are the user's choice (the terminal), never a side effect of one switch.
    expect(readdirSync(join(a.home, '.cursor', 'skills'))).toEqual([])
    expect(Object.keys(JSON.parse(a.text('.cursor', 'mcp.json')).mcpServers)).toEqual(['playwright', 'other'])
    await a.call('toggle', ['cursor:skill:cursor-web', true])
    expect((await a.run()).ok).toBe(true)
    expect(a.text('.cursor', 'skills', 'cursor-web', 'SKILL.md')).toContain('name: cursor-web')
    expect(a.entry('cursor:skill:cursor-web')).toMatchObject({ enabled: true, can: { toggle: true, remove: true } })
  })

  test('a connector leaves the file with its settings kept, in Cursor and in Codex', async () => {
    const a = await agent()
    await a.call('toggle', ['cursor:mcp:playwright', false])
    expect((await a.run()).ok).toBe(true)
    expect(Object.keys(JSON.parse(a.text('.cursor', 'mcp.json')).mcpServers)).toEqual(['other'])
    expect(a.entry('cursor:mcp:playwright')).toMatchObject({ enabled: false, stored: true })
    await a.call('toggle', ['cursor:mcp:playwright', true])
    expect((await a.run()).ok).toBe(true)
    expect(JSON.parse(a.text('.cursor', 'mcp.json')).mcpServers.playwright).toEqual({ command: 'npx', args: ['@playwright/mcp@latest'], env: { TOKEN: 'kept' } })
    await a.call('toggle', ['codex:mcp:blender', false])
    expect((await a.run()).ok).toBe(true)
    expect(a.entry('codex:mcp:blender')).toMatchObject({ enabled: false })
    expect(a.text('.codex', 'config.toml')).toContain('# my settings\nmodel = "gpt-5"')
  })

  test('an item that changed since the list was read fails and says so', async () => {
    const a = await agent()
    await a.call('toggle', ['cursor:mcp:playwright', false])
    write(join(a.home, '.cursor', 'mcp.json'), { mcpServers: {} })
    const r = await a.run()
    expect(r.ok).toBe(false)
    expect(r.log).toMatch(/^! .*Cursor/)
  })

  test('without the window key: 403, and no pending request, which would name the Claude Code item', async () => {
    const a = await agent()
    await expect(a.call('toggle', ['cursor:mcp:playwright', false], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    await expect(a.call('remove', ['cursor:mcp:playwright'], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    expect(a.requests).toEqual([])
    expect(a.queue).toEqual([])
  })
})

describe('remove (R7, R8)', () => {
  test('a connector leaves the file with a copy first; a skill goes to the trash; "já tenho" stays', async () => {
    const a = await agent()
    await a.call('remove', ['cursor:mcp:playwright'])
    const r = await a.run()
    expect(r.ok).toBe(true)
    expect(Object.keys(JSON.parse(a.text('.cursor', 'mcp.json')).mcpServers)).toEqual(['other'])
    // The log names the copy, and no value of the connector's environment.
    expect(r.log).toContain('.specialist-agent')
    expect(r.log).not.toContain('kept')
    await a.call('remove', ['codex:skill:shared-data'])
    await a.run()
    expect(a.trashed).toEqual([join(a.home, '.agents', 'skills', 'shared-data')])
    expect(a.unmarked).toEqual([])
  })
})

describe('install into the AI picked in the plan (R13, R15)', () => {
  const plan = (a: Awaited<ReturnType<typeof agent>>, ids: string[], ai?: string) => a.call('plan', [ids, ai]) as Promise<Plan>

  test('the plan offers the AIs of this computer and says where each item goes', async () => {
    const a = await agent({ codex: false })
    const p = await plan(a, ['playwright-mcp'])
    expect(p).toMatchObject({ ai: 'claude', destinations: ['claude', 'cursor'], items: [{ id: 'playwright-mcp', ai: 'claude' }] })
    const there = await plan(a, ['playwright-mcp'], 'cursor')
    expect(there).toMatchObject({ ai: 'cursor', items: [{ id: 'playwright-mcp', ai: 'cursor', status: 'install' }] })
    // The whole launch line is in the step, and another AI is another fingerprint.
    expect(there.steps.some((s) => s.k === 'fn' && /@playwright\/mcp/.test(s.label || ''))).toBe(true)
    expect(there.fingerprint).not.toBe(p.fingerprint)
    expect(await planFingerprint({ steps: [], items: [], ai: 'cursor' })).not.toBe(await planFingerprint({ steps: [], items: [] }))
  })

  test('an AI outside the vocabulary, or not on this computer, is a 400', async () => {
    const a = await agent({ codex: false })
    for (const ai of ['codex', 'nope', 7, '__proto__']) {
      await expect(a.call('plan', [['playwright-mcp'], ai])).rejects.toThrow()
      await expect(a.call('install', [['playwright-mcp'], false, undefined, undefined, ai])).rejects.toThrow()
    }
    expect(a.queue).toEqual([])
  })

  test('the connector goes into the file of the AI, and the job says which item went elsewhere', async () => {
    const a = await agent()
    const p = await plan(a, ['task-master'], 'cursor')
    await a.call('install', [['task-master'], false, p.fingerprint, undefined, 'cursor'])
    const job = a.queue.at(-1)!
    expect(job.title).toMatch(/Cursor$/)
    expect(job.meta).toMatchObject({ ai: 'cursor', elsewhere: ['task-master'] })
    expect((await a.run()).ok).toBe(true)
    const servers = JSON.parse(a.text('.cursor', 'mcp.json')).mcpServers
    expect(Object.keys(servers)).toHaveLength(3)
    // What was there stays the same.
    expect(servers.playwright.env).toEqual({ TOKEN: 'kept' })
  })

  test('without the window key, an install for another AI is refused and stores no request', async () => {
    const a = await agent()
    await expect(a.call('install', [['task-master'], false, undefined, undefined, 'cursor'], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    expect(a.requests).toEqual([])
    await expect(a.call('install', [['task-master']], false)).rejects.toMatchObject({ name: 'NeedsConfirmation' })
    expect(a.requests).toHaveLength(1)
  })
})

describe.each(TABLE_AIS)('%s from the window', (ai) => {
  const servers = (a: Awaited<ReturnType<typeof agent>>): Record<string, unknown> => TABLE[ai].key.reduce((at, k) => (at as Record<string, never>)?.[k] ?? {}, JSON.parse(a.text(TABLE[ai].file)))

  test('its skill and its connector turn off, back on as they were, and are removed (R1 to R5, R7, R8)', async () => {
    const a = await agent({ cursor: false, codex: false, others: [ai] })
    const before = JSON.stringify(servers(a))
    const skillFile = join(TABLE[ai].skills, `${ai}-own`, 'SKILL.md')
    const text = a.text(skillFile)
    for (const key of [`${ai}:skill:${ai}-own`, `${ai}:mcp:playwright`]) {
      expect(a.entry(key), key).toMatchObject({ ai, enabled: true, can: { toggle: true, remove: true } })
      await a.call('toggle', [key, false])
      const off = await a.run()
      expect(off.ok, key).toBe(true)
      expect(off.log).not.toContain('kept')
      expect(a.entry(key), key).toMatchObject({ enabled: false, stored: true, can: { toggle: true, remove: false } })
    }
    expect(existsSync(join(a.home, skillFile))).toBe(false)
    expect(servers(a)).toEqual({})
    for (const key of [`${ai}:skill:${ai}-own`, `${ai}:mcp:playwright`]) {
      await a.call('toggle', [key, true])
      expect((await a.run()).ok, key).toBe(true)
    }
    expect(a.text(skillFile)).toBe(text)
    expect(JSON.stringify(servers(a))).toBe(before)
    await a.call('remove', [`${ai}:mcp:playwright`])
    const r = await a.run()
    expect(r.ok).toBe(true)
    expect(r.log).toContain(AI_NAME[ai])
    expect(r.log).not.toContain('kept')
    expect(servers(a)).toEqual({})
    await a.call('remove', [`${ai}:skill:${ai}-own`])
    await a.run()
    expect(a.trashed).toEqual([join(a.home, TABLE[ai].skills, `${ai}-own`)])
    // Claude Code's own skill never moved.
    expect(existsSync(join(a.home, '.claude', 'skills', 'mine', 'SKILL.md'))).toBe(true)
  })

  test('the plan installs a connector in its file, and leaves plugins and agents out with the reason (R10, R13, R15)', async () => {
    const a = await agent({ cursor: false, codex: false, others: [ai] })
    const p = (await a.call('plan', [['task-master', 'superpowers'], ai])) as Plan
    expect(p.destinations).toEqual(['claude', ai])
    expect(p.items).toMatchObject([{ ai, status: 'install' }, { ai, status: 'skip', reason: `Sem receita para o ${AI_NAME[ai]}: só no Claude Code` }])
    await a.call('install', [['task-master'], false, ((await a.call('plan', [['task-master'], ai])) as Plan).fingerprint, undefined, ai])
    expect(a.queue.at(-1)!.title.endsWith(AI_NAME[ai])).toBe(true)
    expect((await a.run()).ok).toBe(true)
    expect(Object.keys(servers(a))).toEqual(['playwright', 'task-master-ai'])
    expect(a.entry(`${ai}:mcp:task-master-ai`)).toMatchObject({ itemId: 'task-master', enabled: true })
  })
})

test('the eight AIs on one computer: every one is a destination, and a shared skill is one entry that names the others (R2, R15)', async () => {
  const a = await agent({ others: TABLE_AIS })
  const p = (await a.call('plan', [['task-master'], 'opencode'])) as Plan
  expect(p.destinations).toHaveLength(AIS.length)
  expect(new Set(p.destinations)).toEqual(new Set(AIS))
  const shared = a.entry('codex:skill:shared-data')!
  expect(new Set(shared.alsoIn)).toEqual(new Set(AIS.filter((x) => x !== 'claude' && x !== 'codex')))
  for (const ai of TABLE_AIS) expect(a.entry(`${ai}:mcp:playwright`), ai).toBeTruthy()
  // Off in one place, off in each AI that reads the folder.
  await a.call('toggle', ['codex:skill:shared-data', false])
  expect((await a.run()).ok).toBe(true)
  expect(existsSync(join(a.home, '.agents', 'skills', 'shared-data'))).toBe(false)
  expect(a.entry('codex:skill:shared-data')).toMatchObject({ enabled: false, stored: true })
})
