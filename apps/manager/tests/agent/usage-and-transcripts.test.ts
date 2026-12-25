// Usage in the agent: the usage rule per thing (a single one), the reading of the transcripts and the index.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createClaude } from '../../src/agent/claude'
import { createController } from '../../src/agent/controller'
import { createEnv } from '../../src/agent/env'
import { createRpc } from '../../src/agent/rpc'
import { createRegistry, createSettings } from '../../src/agent/store'
import * as usage from '../../src/agent/usage'
import { idleEntries, usageOf } from '../../src/interface/src/state/derived'
import type { Entry, UsageTotals } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

const ent = (over: Partial<Entry>): Entry => ({
  key: 'k',
  source: 'skill',
  id: 'x',
  name: 'x',
  itemId: null,
  kind: 'skill',
  enabled: true,
  can: { toggle: true, update: false, remove: true, open: true },
  ...over,
})

const totals = (count: Record<string, number>, last: Record<string, string> = {}): UsageTotals => ({
  days: 30,
  from: '2026-11-01',
  count,
  last: { ...Object.fromEntries(Object.keys(count).map((k) => [k, '2026-11-20'])), ...last },
  perDay: {},
  updatedAt: null,
  files: 1,
})

/** Agent in a fake home, with the usage thread replaced by `body`. Each started thread leaves a mark that `startCount` counts. */
function agentWithUsage(body: string) {
  const home = tempFolder('sa-uso-')
  const here = tempFolder('sa-uso-threads-')
  const starts = join(here, 'inicios.txt')
  writeFileSync(starts, '')
  const head = `import { parentPort, workerData } from 'node:worker_threads'\nimport { appendFileSync } from 'node:fs'\nappendFileSync(${JSON.stringify(starts)}, 'x')\nconst post = (m) => parentPort.postMessage(m)\n`
  writeFileSync(join(here, 'usage-worker.mjs'), head + body)
  writeFileSync(join(here, 'hw-worker.mjs'), head + 'post(null)')
  const ctx = createEnv({ home, os: 'linux', env: {} })
  const settings = createSettings(ctx)
  const c = createController({
    ctx,
    here,
    settings,
    registry: createRegistry(ctx),
    lang: () => 'pt',
    version: '0.0.0',
    emit: () => undefined,
    fetch: async () => {
      throw new Error('sem rede')
    },
    openUrl: () => undefined,
    trash: async () => false,
  })
  const rpc = createRpc({ c, ctx, settings, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
  const windowCall = (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<unknown>
  return { c, windowCall, startCount: () => readFileSync(starts, 'utf8').length }
}

describe('reading usage in the agent', () => {
  test('requests during a read wait for the same thread; after it, "Ler de novo" reads again', async () => {
    const { c, windowCall, startCount } = agentWithUsage("setTimeout(() => post({ type: 'done', totals: { 30: { files: 1 } } }), 300)")
    const start = c.refreshUsage()
    const click = windowCall('usage', true)
    const other = c.refreshUsage()
    const [a, b, d] = await Promise.all([start, click, other])
    expect(startCount()).toBe(1)
    expect(b).toBe(a)
    expect(d).toBe(a)
    await windowCall('usage', true)
    expect(startCount()).toBe(2)
  })
})

const DAY = 864e5
const line = (skill: string, when: number) =>
  JSON.stringify({ type: 'assistant', timestamp: new Date(when).toISOString(), message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill } }] } }) + '\n'

/** Projects folder and index in a fake home. */
function usageHistory() {
  const root = tempFolder('sa-uso-hist-')
  const ctx = { projectsDir: join(root, 'projects'), usageFile: join(root, 'usage.json') }
  const dir = join(ctx.projectsDir, '-proj')
  mkdirSync(dir, { recursive: true })
  return { ctx, dir }
}

describe('usage index', () => {
  test('a deleted transcript stays in the index while it has days of usage; without days, it leaves and stops counting as a file', () => {
    const { ctx, dir } = usageHistory()
    const now = Date.now()
    writeFileSync(join(dir, 'a.jsonl'), line('a', now - DAY))
    writeFileSync(join(dir, 'b.jsonl'), line('b', now - DAY))
    writeFileSync(join(dir, 'c.jsonl'), line('c', now - 410 * DAY))
    const u = usage.createUsage(ctx)
    u.refresh({ now: now })
    expect(u.totals(30, now).files).toBe(3)
    // Claude Code deletes old histories: b's usage still counts, and c (with no day inside the index) leaves.
    rmSync(join(dir, 'b.jsonl'))
    rmSync(join(dir, 'c.jsonl'))
    u.refresh({ now: now })
    let t = u.totals(30, now)
    expect(t.files).toBe(2)
    expect(t.count['skill:b']).toBe(1)
    // b's days passed the index limit: b leaves.
    const after = now + 500 * DAY
    u.refresh({ now: after })
    expect(u.totals(30, after).files).toBe(1)
    // Everything deleted: the index stays empty and the screen shows "sem histórico".
    rmSync(join(dir, 'a.jsonl'))
    u.refresh({ now: after })
    t = usage.createUsage(ctx).totals(30, after)
    expect(t.files).toBe(0)
    expect(t.last).toEqual({})
  })

  test('the uses by project folder, with the last part of the real path when the history has it (system-tips.md R10)', () => {
    const { ctx, dir } = usageHistory()
    const other = join(ctx.projectsDir, '-home-ana-shop')
    mkdirSync(join(other, 'sub'), { recursive: true })
    const now = Date.now()
    const call = (skill: string, at: number, cwd?: string) => JSON.stringify({ type: 'assistant', timestamp: new Date(at).toISOString(), ...(cwd ? { cwd } : {}), message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill } }] } }) + '\n'
    writeFileSync(join(dir, 'a.jsonl'), call('a', now - DAY) + call('old', now - 60 * DAY))
    writeFileSync(join(other, 'b.jsonl'), call('a', now - DAY, '/home/ana/shop'))
    writeFileSync(join(other, 'sub', 'c.jsonl'), call('a', now - DAY, '/home/ana/shop'))
    const u = usage.createUsage(ctx)
    u.refresh({ now })
    expect(u.totals(30, now)).toMatchObject({ folders: 2, perFolder: { 'skill:a': { '-proj': 1, '-home-ana-shop': 2 } }, folderNames: { '-home-ana-shop': 'shop' } })
    expect(u.totals(30, now).perFolder).not.toHaveProperty('skill:old')
    expect(u.totals(90, now).perFolder).toHaveProperty('skill:old')
  })

  test('an index of another format starts empty: a transcript that still exists is read again from the start, a deleted one is not counted (R5)', () => {
    const { ctx, dir } = usageHistory()
    const now = Date.now()
    const day = usage.dayOf(now - DAY)!
    const call = JSON.stringify({ type: 'assistant', timestamp: new Date(now - DAY).toISOString(), message: { content: [{ type: 'tool_use', name: 'mcp__plugin_a_b_srv__buscar', input: {} }] } }) + '\n'
    const kept = join(dir, 'kept.jsonl')
    writeFileSync(kept, call + call)
    const gone = join(dir, 'gone.jsonl')
    // An older version's index (Portuguese `versao`), with the calls already read to the end.
    const old = { versao: 2, files: { [kept]: { offset: Buffer.byteLength(call + call), days: { [day]: { 'plugin:a': 2 } } }, [gone]: { offset: 10, days: { [day]: { 'plugin:a': 1, 'mcp:plugin_x': 1, 'skill:s': 3 } } } } }
    writeFileSync(ctx.usageFile, JSON.stringify(old))
    const u = usage.createUsage(ctx)
    u.refresh({ now })
    const t = u.totals(30, now)
    expect(t.count).toEqual({ 'plugin:a_b_srv': 2 })
    expect(t.files).toBe(1)
    expect(JSON.parse(readFileSync(ctx.usageFile, 'utf8'))).toMatchObject({ version: 2 })
    expect(JSON.parse(readFileSync(ctx.usageFile, 'utf8')).versao).toBeUndefined()
    // Read once: the next refresh does not count the calls again.
    usage.createUsage(ctx).refresh({ now })
    expect(usage.createUsage(ctx).totals(30, now).count).toEqual({ 'plugin:a_b_srv': 2 })
  })
})

describe('reading in 4 MB blocks (R2)', () => {
  const BLOCK = 4 * 1024 * 1024
  /** Filler lines with `bytes` bytes in total, the last one ending in "\n". */
  const padding = (bytes: number) => {
    const one = '{"type":"x","p":"' + 'a'.repeat(1000) + '"}\n'
    const n = Math.floor(bytes / one.length) - 1
    const rest = bytes - n * one.length
    return one.repeat(n) + '{"type":"x","p":"' + 'a'.repeat(rest - 20) + '"}\n'
  }

  test('a multi-byte character cut at the block boundary does not become a replacement character', () => {
    const { ctx, dir } = usageHistory()
    const now = Date.now()
    const target = line('açaí', now - DAY)
    // The "ç" (2 bytes) gets one byte in each block.
    const before = Buffer.byteLength(target.slice(0, target.indexOf('ç')))
    const pad = padding(BLOCK - 1 - before)
    expect(Buffer.byteLength(pad) + before).toBe(BLOCK - 1)
    writeFileSync(join(dir, 's.jsonl'), pad + target)
    const u = usage.createUsage(ctx)
    u.refresh({ now: now })
    expect(Object.keys(u.totals(30, now).count)).toEqual(['skill:açaí'])
  })

  test('a line with no end cut at the boundary: the stored offset is its start, and the line counts once when it ends', () => {
    const { ctx, dir } = usageHistory()
    const now = Date.now()
    const target = line('açaí', now - DAY)
    const cutoff = target.indexOf('í') + 1
    const before = Buffer.byteLength(target.slice(0, target.indexOf('ç')))
    const pad = padding(BLOCK - 1 - before)
    const file = join(dir, 's.jsonl')
    writeFileSync(file, pad + target.slice(0, cutoff))
    const u = usage.createUsage(ctx)
    u.refresh({ now: now })
    const index = JSON.parse(readFileSync(ctx.usageFile, 'utf8'))
    expect(index.files[file].offset).toBe(Buffer.byteLength(pad))
    writeFileSync(file, pad + target)
    u.refresh({ now: now })
    expect(u.totals(30, now).count).toEqual({ 'skill:açaí': 1 })
  })
})

describe('usage per installed thing (R9, R10)', () => {
  test('the rule exists only once: the agent has no other copy', () => {
    expect(Object.keys(usage)).not.toContain('usageForEntry')
  })

  test('folder, program and marked items have no usage; a standalone skill adds skill and command; a connector by name', () => {
    const t = totals({ 'skill:minha': 2, 'cmd:minha': 1, 'mcp:play': 3 })
    for (const source of ['folder', 'program', 'manual'] as const) expect(usageOf(ent({ source, id: 'minha' }), t), source).toBeNull()
    expect(usageOf(ent({ source: 'skill', id: 'minha' }), t)).toEqual({ uses: 3, last: '2026-11-20' })
    expect(usageOf(ent({ source: 'mcp', id: 'play', kind: 'mcp' }), t)).toEqual({ uses: 3, last: '2026-11-20' })
  })

  test('a plugin connector with "_" in the plugin name counts for it, and not for the plugin with the start of the name', () => {
    const at = '2026-11-20T15:00:00.000Z'
    const ev = usage.eventsFromLine(JSON.stringify({ type: 'assistant', timestamp: at, message: { content: [{ type: 'tool_use', name: 'mcp__plugin_meu_plugin_srv__buscar', input: {} }] } }))!
    expect(ev.keys).toEqual(['plugin:meu_plugin_srv'])
    const t = totals({ [ev.keys[0]!]: 2, 'plugin:meu': 1 })
    const plugin = (id: string, mcp: string[]) => ent({ source: 'plugin', kind: 'plugin', id: id + '@mk', inventory: { skills: [], commands: [], agents: [], mcp } })
    expect(usageOf(plugin('meu_plugin', ['srv']), t)?.uses).toBe(2)
    // The bare `plugin:<nome>` key of the old index no longer counts for anyone: the index is read again (R5).
    expect(usageOf(plugin('meu', ['srv']), t)?.uses).toBe(0)
  })

  test('a plugin connector declared without the mcpServers key, by path or in the marketplace goes into the inventory and counts usage', () => {
    const home = tempFolder('sa-uso-plug-')
    const ctx = createEnv({ home, os: 'linux', env: {} })
    const claude = createClaude(ctx, {} as never)
    const write = (file: string, v: unknown) => {
      mkdirSync(join(file, '..'), { recursive: true })
      writeFileSync(file, JSON.stringify(v))
    }
    const freshHome = (name: string) => {
      const root = join(home, 'cache', name)
      write(join(root, 'skills', 's', 'SKILL.md'), '')
      return root
    }
    // .mcp.json without the mcpServers key (the official marketplace format).
    const github = freshHome('github')
    write(join(github, '.mcp.json'), { github: { type: 'http', url: 'https://api.example/mcp' } })
    expect(claude.inventory(github).mcp).toEqual(['github'])
    // plugin.json with mcpServers as a path (text and list); a path outside the plugin folder is not read.
    const byPath = freshHome('porcaminho')
    write(join(byPath, '.claude-plugin', 'plugin.json'), { name: 'porcaminho', mcpServers: ['./conf/a.json', { b: { command: 'b' } }, '../fora.json'] })
    write(join(byPath, 'conf', 'a.json'), { mcpServers: { a: { command: 'a' } } })
    write(join(home, 'cache', 'fora.json'), { fora: { command: 'x' } })
    expect(claude.inventory(byPath).mcp.sort()).toEqual(['a', 'b'])
    const text = freshHome('texto')
    write(join(text, '.claude-plugin', 'plugin.json'), { mcpServers: './m.json' })
    write(join(text, 'm.json'), { t: { command: 't' } })
    expect(claude.inventory(text).mcp).toEqual(['t'])
    // Plugin with strict: false: the connectors are in the marketplace entry.
    const mkt = join(home, 'mkt')
    write(join(ctx.pluginsDir, 'known_marketplaces.json'), { loja: { installLocation: mkt } })
    write(join(mkt, '.claude-plugin', 'marketplace.json'), { plugins: [{ name: 'solto', strict: false, mcpServers: { srv: { command: 's' } } }] })
    expect(claude.inventory(freshHome('solto'), 'solto@loja').mcp).toEqual(['srv'])

    const ev = usage.eventsFromLine(JSON.stringify({ type: 'assistant', timestamp: '2026-11-20T15:00:00.000Z', message: { content: [{ type: 'tool_use', name: 'mcp__plugin_github_github__search', input: {} }] } }))!
    const t = totals({ [ev.keys[0]!]: 5 })
    const entry = ent({ source: 'plugin', kind: 'plugin', id: 'github@loja', inventory: { ...claude.inventory(github), skills: ['s'] } })
    expect(usageOf(entry, t)?.uses).toBe(5)
    expect(idleEntries([entry], t)).toEqual([])
  })

  test('a plugin with no connector read in the inventory: the connector key with its name counts as a fallback', () => {
    const t = totals({ 'plugin:gh_x_srv': 4 })
    const plugin = (id: string, mcp: string[]) => ent({ source: 'plugin', kind: 'plugin', id: id + '@mk', inventory: { skills: ['s'], commands: [], agents: [], mcp } })
    expect(usageOf(plugin('gh_x', []), t)?.uses).toBe(4)
    // With a connector in the inventory, only its key counts.
    expect(usageOf(plugin('gh_x', ['outro']), t)?.uses).toBe(0)
  })

  test('the fallback leaves out the keys of another installed plugin whose name starts with this one and "_" (R9)', () => {
    const plugin = (id: string, mcp: string[]) => ent({ key: id, source: 'plugin', kind: 'plugin', id: id + '@mk', inventory: { skills: ['s'], commands: [], agents: [], mcp } })
    const mine = plugin('meu', [])
    const mineX = plugin('meu_x', ['srv'])
    const installed = [mine, mineX]
    const t = totals({ 'plugin:meu_x_srv': 4 })
    expect(usageOf(mineX, t, installed)?.uses).toBe(4)
    expect(usageOf(mine, t, installed)?.uses).toBe(0)
    // The same with meu_x's connector not read: the longer name still owns its keys.
    expect(usageOf(mine, t, [mine, plugin('meu_x', [])])?.uses).toBe(0)
    expect(usageOf(plugin('meu_x', []), t, [mine, plugin('meu_x', [])])?.uses).toBe(4)
    // A key that no other installed plugin claims still counts for meu, so it does not become "sem uso".
    const t2 = totals({ 'plugin:meu_x_srv': 4, 'plugin:meu_outro': 1 })
    expect(usageOf(mine, t2, installed)?.uses).toBe(1)
    expect(idleEntries(installed, t2)).toEqual([])
    expect(idleEntries(installed, t).map((e) => e.key)).toEqual(['meu'])
  })

  test('plugin: keys with the name prefix count, and the last use looks at the whole index, not only the window', () => {
    const plugin = ent({ source: 'plugin', kind: 'plugin', id: 'sp@mk', inventory: { skills: ['tdd'], commands: [], agents: [], mcp: [] } })
    const t = totals({ 'skill:tdd': 1, 'cmd:sp:plan': 2 }, { 'agent:sp:rev': '2026-11-25' })
    expect(usageOf(plugin, t)).toEqual({ uses: 3, last: '2026-11-25' })
  })
})
