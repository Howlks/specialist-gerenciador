// The Installed scan over the specialist-context library: on a fake home, the manager reads Claude Code, links to the
// catalog and counts tokens like the context controller (`specialist-agent context`). Nothing here touches the real
// ~/.claude or ~/.specialist-agent.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { MEASUREMENTS_FILE, claudePaths, createCatalogLinker, createClaudeAdapter, fullMcpCost, listingCost, measurementKey, readMeasurements } from 'specialist-context'
import { expect, test } from 'vitest'
import { buildMatchIndex, one } from '@specialist-agent/core/catalog-links'
import { loadCatalog } from '../../src/agent/catalog'
import { createClaude } from '../../src/agent/claude'
import { createEnv } from '../../src/agent/env'
import type { ExecLike } from '../../src/agent/exec'
import { createScanner } from '../../src/agent/scanner'
import { idleEntries } from '../../src/interface/src/state/derived'
import { tempFolder } from '../temp-folder'

const { cat } = loadCatalog(createEnv({ home: tempFolder('sa-lib-'), os: 'linux', env: {} }))
/** The same catalog under the library's (looser) type: the library reads its `items` and `packs` as they are. */
const libraryCatalog = cat as unknown as Parameters<typeof createCatalogLinker>[0]

// No program exists: the plugins come from the files.
const noExec: ExecLike = {
  has: () => false,
  which: () => null,
  tool: async () => ({ code: null, out: '', err: '', missing: true }),
  shell: async () => ({ code: 0, out: '', err: '' }),
  killAll() {},
}

function write(file: string, text: string | object) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, typeof text === 'string' ? text : JSON.stringify(text))
}

function files(root: string): Record<string, string> {
  const out: Record<string, string> = {}
  const walk = (dir: string) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, d.name)
      if (d.isDirectory()) walk(p)
      else out[relative(root, p).replace(/\\/g, '/')] = readFileSync(p, 'utf8')
    }
  }
  walk(root)
  return out
}

const long = 'Design engineering taste for interfaces. '.repeat(60)

/**
 * A fake home with plugins (one record without installPath, one of a project), skills (enabled, disabled, name-only,
 * off, manual only, a disabled manual one, a plugin folder) and connectors.
 */
function fakeHome(env: Record<string, string> = {}) {
  const home = tempFolder('sa-lib-')
  const ctx = createEnv({ home, os: 'linux', env })
  write(join(ctx.pluginsDir, 'installed_plugins.json'), {
    version: 2,
    plugins: {
      'superpowers@claude-plugins-official': [{ scope: 'user', installPath: join(home, 'p1'), version: '6.3.1', installedAt: '2026-10-01T00:00:00Z', gitCommitSha: 'abc' }],
      'savvy-progress@claude-kit': [{ scope: 'user', installPath: join(home, 'p2'), version: '1.0.0' }],
      'team-tool@claude-kit': [{ scope: 'project', projectPath: join(home, 'proj'), installPath: join(home, 'p3'), version: '2.0.0' }],
      'lost@claude-kit': [{ scope: 'user', version: '0.1.0' }],
    },
  })
  write(join(home, 'p1', 'skills', 'brainstorming', 'SKILL.md'), '---\nname: brainstorming\ndescription: Ideas.\n---\n')
  write(join(home, 'p2', '.claude-plugin', 'plugin.json'), { name: 'savvy-progress' })
  write(ctx.settingsJson, { enabledPlugins: { 'savvy-progress@claude-kit': false }, skillOverrides: { 'only-name': 'name-only', hidden: 'off' } })
  write(join(ctx.skillsDir, 'emil-design-eng', 'SKILL.md'), `---\nname: emil-design-eng\ndescription: ${long}\nwhen_to_use: When polishing a UI.\n---\nBody.`)
  write(join(ctx.skillsDir, 'no-description', 'SKILL.md'), '---\nname: Nice Title\n---\nFirst line of the body.\n')
  write(join(ctx.skillsDir, 'only-name', 'SKILL.md'), '---\nname: only-name\ndescription: Shows only its name in the list.\n---\n')
  write(join(ctx.skillsDir, 'manual', 'SKILL.md'), '---\nname: manual\ndescription: Runs only when called.\ndisable-model-invocation: true\n---\n')
  write(join(ctx.skillsDir, 'hidden', 'SKILL.md'), '---\nname: hidden\ndescription: Turned off in skillOverrides.\n---\n')
  write(join(ctx.skillsDir, 'packed', 'SKILL.md'), '---\nname: packed\ndescription: A plugin folder.\n---\n')
  write(join(ctx.skillsDir, 'packed', '.claude-plugin', 'plugin.json'), { name: 'packed' })
  write(join(ctx.disabledSkills, 'minha', 'SKILL.md'), '---\nname: minha\ndescription: Kept aside by the manager.\n---\n')
  write(join(ctx.disabledSkills, 'parada', 'SKILL.md'), '---\nname: parada\ndescription: Kept aside, runs only when called.\ndisable-model-invocation: true\n---\n')
  write(ctx.claudeJson, { mcpServers: { playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] }, remote: { type: 'http', url: 'https://example.com/mcp' } } })
  write(ctx.disabledMcp, { supabase: { type: 'http', url: 'https://mcp.supabase.com/mcp' } })
  return { home, ctx }
}

const scanOf = async (ctx: ReturnType<typeof createEnv>) => {
  const { scan } = createScanner(ctx, { claude: createClaude(ctx, noExec), exec: noExec })
  const r = await scan(cat)
  return Object.fromEntries(r.entries.map((e) => [e.key, e]))
}

test('Claude Code folders are the library\'s, with and without CLAUDE_CONFIG_DIR (scan-installed R1)', () => {
  for (const env of [{}, { CLAUDE_CONFIG_DIR: join(tempFolder('sa-lib-'), 'cfg') }]) {
    const home = tempFolder('sa-lib-')
    const ctx = createEnv({ home, os: 'linux', env })
    const p = claudePaths({ home, project: null, env, os: 'linux' })
    expect([ctx.claudeDir, ctx.claudeJson, ctx.settingsJson, ctx.skillsDir, join(ctx.pluginsDir, 'installed_plugins.json')]).toEqual([p.dir, p.json, p.settings, p.skills, p.plugins])
  }
})

test('scan parity: skills, plugins and connectors are the adapter\'s items, and the scan writes nothing (R2, R3, R4, R12)', async () => {
  const { home, ctx } = fakeHome()
  const before = files(home)
  const by = await scanOf(ctx)
  expect(files(home)).toEqual(before)

  const items = createClaudeAdapter({ home, project: null, env: {}, os: 'linux' }).inventory({})
  const skills = items.filter((i) => i.kind === 'skill' && i.scope === 'user' && !i.path.endsWith('packed'))
  expect(skills.length).toBe(5)
  for (const i of skills) {
    const folder = i.path.split(/[\\/]/).pop()!
    const e = by['skill:' + folder]!
    expect(e.enabled).toBe(true)
    expect(e.path).toBe(i.path)
    expect(e.description).toBe(i.description)
    // One count: the scan's tokens are the library's, the number `specialist-agent context` shows.
    expect(e.tokens).toBe(i.tokens)
  }
  expect(by['skill:packed']).toBeUndefined()
  // The description and the cost follow the library: when_to_use joins the description, the list cuts it at 1,536.
  expect(by['skill:emil-design-eng']!.description).toContain('When polishing a UI.')
  expect(by['skill:emil-design-eng']!.tokens).toBe(listingCost('emil-design-eng', by['skill:emil-design-eng']!.description!))
  expect(by['skill:no-description']!.name).toBe('Nice Title')
  expect(by['skill:no-description']!.description).toBe('First line of the body.')
  expect(by['skill:only-name']!.tokens).toBe(Math.ceil('- only-name'.length / 4))
  expect(by['skill:manual']!.tokens).toBe(0)
  // Off in skillOverrides: still in ~/.claude/skills (enabled for the manager), but out of Claude Code's listing.
  expect(by['skill:hidden']).toMatchObject({ enabled: true, tokens: 0 })
  expect(by['skill:minha']!.enabled).toBe(false)
  expect(by['skill:minha']!.tokens).toBe(listingCost('minha', 'Kept aside by the manager.'))
  expect(by['skill:parada']).toMatchObject({ enabled: false, tokens: 0 })

  // Plugins without the claude command: the library's plugin items, version and dates from the same record.
  const plugins = items.filter((i) => i.kind === 'plugin')
  expect(Object.keys(by).filter((k) => k.startsWith('plugin:')).sort()).toEqual(plugins.map((p) => 'plugin:' + p.name).sort())
  for (const p of plugins) {
    expect(by['plugin:' + p.name]!.enabled).toBe(p.enabled)
    expect(by['plugin:' + p.name]!.path).toBe(p.path)
  }
  expect(by['plugin:team-tool@claude-kit']).toBeUndefined()
  // A record without installPath: Claude Code has no folder to load, the adapter leaves it out, and so does the scan.
  expect(by['plugin:lost@claude-kit']).toBeUndefined()
  expect(by['plugin:superpowers@claude-plugins-official']).toMatchObject({ version: '6.3.1', installedAt: '2026-10-01T00:00:00Z', commit: 'abc', scope: 'user', enabled: true })
  expect(by['plugin:savvy-progress@claude-kit']).toMatchObject({ version: '1.0.0', enabled: false })

  // Connectors: the enabled ones are the adapter's servers(), the disabled ones the manager's store.
  const servers = createClaudeAdapter({ home, project: null, env: {}, os: 'linux' }).servers()
  expect(servers.map((s) => s.name)).toEqual(['playwright', 'remote'])
  for (const s of servers) expect(by['mcp:' + s.name]!.enabled).toBe(true)
  expect(by['mcp:playwright']).toMatchObject({ alwaysLatest: true, version: 'latest', transport: 'stdio' })
  expect(by['mcp:remote']).toMatchObject({ alwaysLatest: true, transport: 'http', description: 'https://example.com/mcp' })
  expect(Object.values(by).find((e) => e.id === 'supabase')!.enabled).toBe(false)
})

test('a measured connector carries what `context --measure` found, read only (connector-tools R7)', async () => {
  const { home, ctx } = fakeHome()
  const tools = [{ name: 'browser_click', description: 'Click an element', inputSchema: { type: 'object' } }]
  const key = measurementKey({ type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] })
  write(join(ctx.data, MEASUREMENTS_FILE), { [key]: { tools, at: '2026-12-03T10:00:00.000Z' } })
  const before = files(home)
  const by = await scanOf(ctx)
  expect(files(home)).toEqual(before)
  expect(by['mcp:playwright']!.measured).toEqual({ at: '2026-12-03T10:00:00.000Z', tokens: fullMcpCost(tools), tools: [{ name: 'browser_click', description: 'Click an element' }] })
  expect(by['mcp:remote']!.measured).toBeUndefined()
})

test('scan parity with CLAUDE_CONFIG_DIR: the scan reads the replaced folder, like the adapter', async () => {
  const cfg = join(tempFolder('sa-lib-'), 'cfg')
  const { home, ctx } = fakeHome({ CLAUDE_CONFIG_DIR: cfg })
  const by = await scanOf(ctx)
  const items = createClaudeAdapter({ home, project: null, env: { CLAUDE_CONFIG_DIR: cfg }, os: 'linux' }).inventory({})
  expect(by['skill:emil-design-eng']!.path).toBe(join(cfg, 'skills', 'emil-design-eng'))
  expect(by['skill:emil-design-eng']!.tokens).toBe(items.find((i) => i.name === 'emil-design-eng')!.cost)
  expect(by['mcp:playwright']!.enabled).toBe(true)
})

test('links parity: the manager index and the library linker agree on the fake home\'s plugin and connector (R9)', async () => {
  const { ctx } = fakeHome()
  const by = await scanOf(ctx)
  const link = createCatalogLinker(libraryCatalog)
  for (const [key, name] of [
    ['plugin:superpowers@claude-plugins-official', 'superpowers@claude-plugins-official'],
    ['mcp:playwright', 'playwright'],
  ] as const) {
    expect(by[key]!.itemId).toBeTruthy()
    expect(link(name)?.id).toBe(by[key]!.itemId)
  }
})

test('links: where the library linker differs, the manager keeps its index (Known failures of scan-installed)', async () => {
  const idx = buildMatchIndex(cat)
  const link = createCatalogLinker(libraryCatalog)
  // A skill installed by `skills add ... --skill <name>`: only the manager reads that name.
  const { ctx } = fakeHome()
  expect((await scanOf(ctx))['skill:emil-design-eng']!.itemId).toBe('emil')
  expect(link('emil-design-eng')).toBeNull()
  // The library has one name space: a skill folder named like a catalog id links to that item, whatever its kind.
  const program = cat.items.find((m) => m.i.t !== 'skilldir' && !idx.skill.get(m.id) && link(m.id)?.id === m.id)!
  expect(program).toBeTruthy()
  expect(one(idx.skill.get(program.id))).toBeNull()
})

test('a skill that costs 0 tokens weighs nothing, so it stays out of the unused list; one with a cost goes in (usage R11, R13)', async () => {
  const { ctx } = fakeHome()
  const entries = Object.values(await scanOf(ctx))
  const none = { days: 30, from: '2026-11-01', count: {}, last: {}, perDay: {}, updatedAt: null, files: 1 }
  const idle = idleEntries(entries, none).map((e) => e.key)
  expect(idle).toContain('skill:emil-design-eng')
  expect(idle).toContain('skill:only-name')
  expect(idle).not.toContain('skill:manual')
  expect(idle).not.toContain('skill:hidden')
})

test('the inventory is shared only inside one scan: a skill added afterwards shows on the next read', async () => {
  const { ctx } = fakeHome()
  const claude = createClaude(ctx, noExec)
  await createScanner(ctx, { claude, exec: noExec }).scan(cat)
  write(join(ctx.skillsDir, 'later', 'SKILL.md'), '---\nname: later\ndescription: Added after the scan.\n---\n')
  expect(claude.listSkills().map((s) => s.name)).toContain('later')
  expect(await claude.readOnce(async () => claude.listSkills().length)).toBe(claude.listSkills().length)
})

test('a plugin and a connector carry the library\'s cost; one not measured says it is an estimate (system-tips R9)', async () => {
  const { ctx } = fakeHome()
  const measured = { type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] }
  const tools = [{ name: 'browser_click', description: 'Click', tokens: 40 }]
  write(join(ctx.data, MEASUREMENTS_FILE), { [measurementKey(measured)]: { at: '2026-12-01T00:00:00Z', tokens: 40, tools } })
  const before = files(ctx.home)
  const by = await scanOf(ctx)
  const items = createClaudeAdapter({ home: ctx.home, project: null, env: ctx.env, os: ctx.os }).inventory(readMeasurements(join(ctx.data, MEASUREMENTS_FILE)))
  const cost = (kind: string, name: string) => items.find((i) => i.kind === kind && i.scope === 'user' && i.name === name)!.cost
  expect(by['plugin:superpowers@claude-plugins-official']!.tokens).toBe(cost('plugin', 'superpowers@claude-plugins-official'))
  expect(by['mcp:playwright']!.tokens).toBe(cost('mcp', 'playwright'))
  expect(by['mcp:playwright']!.tokensEstimated).toBeUndefined()
  expect(by['mcp:remote']).toMatchObject({ tokens: cost('mcp', 'remote'), tokensEstimated: true })
  // Kept aside by the manager: not in the library's read, so no number.
  expect(Object.values(by).find((e) => e.id === 'supabase')!.tokens).toBeUndefined()
  expect(files(ctx.home)).toEqual(before)
})
