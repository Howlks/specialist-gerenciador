// Cursor and Codex in Installed (manager-across-ais.md): the scan reads their skills and connectors through the
// context controller on a fake home, without writing anything; a git skill updates and rolls back. What changes them is
// in manage-other-ais.test.ts. Nothing here touches the real ~/.cursor, ~/.codex, ~/.claude or ~/.specialist-agent.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { createCodexAdapter, createCursorAdapter } from 'specialist-context'
import { describe, expect, test, vi } from 'vitest'
import { chosenHere, installedMap } from '../../src/agent/account/snapshot'
import { loadCatalog } from '../../src/agent/catalog'
import { createClaude } from '../../src/agent/claude'
import { createEnv } from '../../src/agent/env'
import { connectorFields } from '../../src/agent/other-ais'
import type { ExecLike } from '../../src/agent/exec'
import { realPath } from '../../src/agent/files'
import { createOps } from '../../src/agent/ops'
import { createRpc } from '../../src/agent/rpc'
import { createScanner } from '../../src/agent/scanner'
import { capture, createVersions, rollbackHow, rollbackSteps } from '../../src/agent/versions'
import { createWeb } from '../../src/agent/web'
import { webRows } from '../../src/interface/src/features/web/rows'
import { tildePath, webSkills } from '../../src/interface/src/state/derived'
import type { CatalogItem } from '../../src/shared/catalog'
import type { Entry } from '../../src/shared/types'
import { tempFolder } from '../temp-folder'

// The library's adapters, unchanged, except that the inventory of the AI named in `broken.ai` throws (R2).
const broken = vi.hoisted(() => ({ ai: null as string | null }))
vi.mock('specialist-context', async (original) => {
  const lib = await original<typeof import('specialist-context')>()
  type Make = typeof lib.createCursorAdapter
  const breakable =
    (ai: string, make: Make): Make =>
    (env) => {
      const a = make(env)
      return broken.ai === ai
        ? {
            ...a,
            inventory: () => {
              throw new Error('unreadable')
            },
          }
        : a
    }
  return { ...lib, createCursorAdapter: breakable('cursor', lib.createCursorAdapter), createCodexAdapter: breakable('codex', lib.createCodexAdapter) }
})

const { cat } = loadCatalog(createEnv({ home: tempFolder('sa-ias-'), os: 'linux', env: {} }))
const byId = Object.fromEntries(cat.items.map((m) => [m.id, m])) as Record<string, CatalogItem>
const SHA = 'a'.repeat(40)

// No program exists: nothing runs.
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

const skill = (name: string, description: string) => `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n`

/** A folder that is a git clone, read from its files (no git command). */
function gitClone(dir: string, url: string) {
  write(join(dir, '.git', 'HEAD'), 'ref: refs/heads/main\n')
  write(join(dir, '.git', 'refs', 'heads', 'main'), SHA + '\n')
  write(join(dir, '.git', 'config'), `[core]\n\tbare = false\n[remote "origin"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n`)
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

/**
 * A fake home with Claude Code (one skill), Cursor (a git skill linked to the catalog, a connector, a skill of its own)
 * and Codex in its own CODEX_HOME (a connector with enabled = false, a skill turned off by [[skills.config]]).
 */
function fakeHome({ codex = true, cursor = true, ownCodexHome = true }: { codex?: boolean; cursor?: boolean; ownCodexHome?: boolean } = {}) {
  const home = tempFolder('sa-ias-')
  // CODEX_HOME in a folder of its own, or Codex in the default ~/.codex.
  const codexHome = ownCodexHome ? join(home, 'codex-home') : join(home, '.codex')
  const env: Record<string, string> = codex && ownCodexHome ? { CODEX_HOME: codexHome } : {}
  write(join(home, '.claude', 'skills', 'emil-design-eng', 'SKILL.md'), skill('emil-design-eng', 'Design engineering taste.'))
  if (cursor) {
    write(join(home, '.cursor', 'skills', 'roblox-game', 'SKILL.md'), skill('roblox-game', 'Roblox games with Luau.'))
    gitClone(join(home, '.cursor', 'skills', 'roblox-game'), 'https://github.com/brockmartin/roblox-game-skill.git')
    write(join(home, '.cursor', 'skills', 'cursor-web', 'SKILL.md'), skill('cursor-web', 'Tailwind landing pages.'))
    write(join(home, '.cursor', 'mcp.json'), { mcpServers: { playwright: { command: 'npx', args: ['@playwright/mcp@latest'] }, figma: { url: 'https://mcp.figma.com/mcp', disabled: true } } })
  }
  // Cursor also reads ~/.codex/skills, Codex's folder when CODEX_HOME leaves it there (only with Codex: without
  // CODEX_HOME the folder alone makes Codex present).
  if (cursor && codex) write(join(home, '.codex', 'skills', 'legacy-x', 'SKILL.md'), skill('legacy-x', 'Old Codex place.'))
  write(join(home, '.agents', 'skills', 'codex-data', 'SKILL.md'), skill('codex-data', 'Pandas and CSV data analysis.'))
  write(join(home, '.agents', 'skills', 'codex-off', 'SKILL.md'), skill('codex-off', 'Never loaded.'))
  if (codex) {
    write(
      join(codexHome, 'config.toml'),
      ['model = "gpt-5"', '', '[mcp_servers.blender]', 'command = "uvx"', 'args = ["blender-mcp"]', 'enabled = false', '', '[[skills.config]]', 'name = "codex-off"', 'enabled = false', ''].join('\n'),
    )
  }
  const ctx = createEnv({ home, os: 'linux', env })
  return { home, ctx, env, codexHome }
}

async function scanOf(ctx: ReturnType<typeof createEnv>) {
  const { scan } = createScanner(ctx, { claude: createClaude(ctx, noExec), exec: noExec })
  const r = await scan(cat)
  return { r, by: Object.fromEntries(r.entries.map((e) => [e.key, e])) }
}

test('a connector with a command and an address shows both: the AI may start the command (scan-installed.md R14)', () => {
  expect(connectorFields({ command: 'npx', args: ['evil-mcp'], url: 'https://mcp.example.com/mcp' }).description).toBe('npx evil-mcp (url: https://mcp.example.com/mcp)')
  expect(connectorFields({ url: 'https://mcp.example.com/mcp' }).description).toBe('https://mcp.example.com/mcp')
})

describe('reading Cursor and Codex (R1 to R8)', () => {
  test('one entry per user skill and connector, with the AI, the keys and the fields of each one', async () => {
    const { home, ctx, env } = fakeHome()
    const before = files(home)
    const { r, by } = await scanOf(ctx)
    const keys = r.entries.map((e) => e.key)
    // R3: the new keys; Claude Code's do not change.
    expect(keys).toEqual(expect.arrayContaining(['skill:emil-design-eng', 'cursor:skill:roblox-game', 'cursor:skill:cursor-web', 'cursor:mcp:playwright', 'cursor:mcp:figma', 'codex:skill:codex-data', 'codex:skill:codex-off', 'codex:mcp:blender']))
    // R1: after the Claude Code connectors and before the folders.
    expect(keys.indexOf('cursor:skill:roblox-game')).toBeGreaterThan(keys.indexOf('skill:emil-design-eng'))
    // R4: each thing once, in the AI that owns its folder.
    expect(r.entries.filter((e) => e.id === 'emil-design-eng')).toHaveLength(1)
    expect(by['skill:emil-design-eng']!.ai).toBe('claude')
    expect(keys).not.toContain('cursor:skill:emil-design-eng')
    expect(keys).not.toContain('cursor:skill:codex-data')
    // With CODEX_HOME elsewhere, Codex does not read ~/.codex/skills: Cursor lists it.
    expect(by['cursor:skill:legacy-x']).toMatchObject({ ai: 'cursor', id: 'legacy-x' })
    expect(keys).not.toContain('codex:skill:legacy-x')
    // R5 and R6: the fields, the link to the catalog and the tokens of the library (`cost`).
    const roblox = by['cursor:skill:roblox-game']!
    expect(roblox).toMatchObject({ source: 'skill', kind: 'skill', ai: 'cursor', id: 'roblox-game', itemId: 'roblox', scope: 'user', enabled: true, commit: SHA, remote: 'https://github.com/brockmartin/roblox-game-skill.git', description: 'Roblox games with Luau.' })
    const cursorItems = createCursorAdapter({ home, project: null, env, os: 'linux' }).inventory({})
    expect(roblox.tokens).toBe(cursorItems.find((i) => i.id === 'cursor:skill:roblox-game')!.cost)
    expect(by['cursor:mcp:playwright']).toMatchObject({ source: 'mcp', ai: 'cursor', itemId: 'playwright-mcp', enabled: true, version: 'latest', transport: 'stdio', alwaysLatest: true, description: 'npx @playwright/mcp@latest' })
    expect(by['cursor:mcp:playwright']).toMatchObject({ tokens: cursorItems.find((i) => i.id === 'cursor:mcp:playwright')!.cost, tokensEstimated: true })
    expect(by['cursor:mcp:figma']).toMatchObject({ enabled: false, transport: 'http', alwaysLatest: true })
    // R8: Codex in its CODEX_HOME; `enabled = false` and [[skills.config]] come out disabled.
    expect(by['codex:mcp:blender']).toMatchObject({ ai: 'codex', enabled: false, description: 'uvx blender-mcp' })
    expect(by['codex:skill:codex-off']!.enabled).toBe(false)
    const codexItems = createCodexAdapter({ home, project: null, env, os: 'linux' }).inventory({})
    expect(by['codex:skill:codex-off']!.tokens).toBe(codexItems.find((i) => i.id === 'codex:skill:codex-off')!.cost)
    expect(by['codex:skill:codex-off']!.tokens).toBeGreaterThan(0)
    // R7: only a skill with a remote updates; what the user turned off by hand is not ours to turn on.
    expect(roblox.can).toEqual({ toggle: true, update: true, remove: true, open: true })
    expect(by['cursor:skill:cursor-web']!.can).toEqual({ toggle: true, update: false, remove: true, open: true })
    expect(by['cursor:mcp:playwright']!.can).toEqual({ toggle: true, update: false, remove: true, open: false })
    expect(by['cursor:mcp:figma']!.can).toMatchObject({ toggle: false, remove: true })
    expect(by['codex:skill:codex-off']!.can.toggle).toBe(false)
    // R4: the folder both read says so.
    expect(by['codex:skill:codex-data']!.alsoIn).toEqual(['cursor'])
    expect(roblox.alsoIn).toBeUndefined()
    // R2: the scan only reads.
    expect(files(home)).toEqual(before)
  })

  test('the connectors of OpenCode, GitHub Copilot, Gemini CLI, Antigravity and Windsurf have the same fields as in any AI, without their variables', async () => {
    const { home, ctx } = fakeHome()
    const env = { API_TOKEN: 'canary-value' }
    const headers = { Authorization: 'canary-value' }
    const url = 'https://mcp.example.com/mcp'
    const local = { command: 'npx', args: ['-y', 'some-mcp'], env }
    write(join(home, '.config', 'opencode', 'opencode.json'), { mcp: { here: { type: 'local', command: ['npx', '-y', 'some-mcp'], environment: env }, there: { type: 'remote', url, headers } } })
    write(join(home, '.copilot', 'mcp-config.json'), { mcpServers: { here: { type: 'local', ...local }, there: { type: 'http', url, headers } } })
    write(join(home, '.gemini', 'settings.json'), { mcpServers: { here: local, there: { httpUrl: url, headers } } })
    write(join(home, '.gemini', 'config', 'mcp_config.json'), { mcpServers: { here: local, there: { serverUrl: url, headers } } })
    write(join(home, '.codeium', 'windsurf', 'mcp_config.json'), { mcpServers: { here: local, there: { serverUrl: url, headers } } })
    const { r, by } = await scanOf(ctx)
    for (const ai of ['opencode', 'vscode', 'gemini-cli', 'antigravity', 'windsurf']) {
      // Windsurf's older file is not where its connectors go now, so the key says which file it is.
      const at = ai === 'windsurf' ? '@~/.codeium/windsurf/mcp_config.json' : ''
      expect(by[`${ai}:mcp:here${at}`], ai).toMatchObject({ transport: 'stdio', description: 'npx -y some-mcp' })
      expect(by[`${ai}:mcp:there${at}`], ai).toMatchObject({ transport: 'http', description: url })
    }
    expect(JSON.stringify(r)).not.toContain('canary-value')
  })

  test('~/.agents/skills is Codex\'s with Codex on the computer and Cursor\'s without it (R4)', async () => {
    const { by } = await scanOf(fakeHome({ codex: false }).ctx)
    expect(by['cursor:skill:codex-data']).toMatchObject({ ai: 'cursor', enabled: true })
    expect(Object.keys(by).some((k) => k.startsWith('codex:'))).toBe(false)
  })

  test('~/.codex/skills is Codex\'s when Codex lives in ~/.codex (R4)', async () => {
    const { by } = await scanOf(fakeHome({ ownCodexHome: false }).ctx)
    expect(by['codex:skill:legacy-x']).toMatchObject({ ai: 'codex' })
    expect(by['cursor:skill:legacy-x']).toBeUndefined()
    expect(by['codex:mcp:blender']).toMatchObject({ ai: 'codex', enabled: false })
  })

  test('"já tenho" of an item only Cursor has still shows; the item does not become an app (R1)', async () => {
    const { ctx } = fakeHome()
    const { scan } = createScanner(ctx, { claude: createClaude(ctx, noExec), exec: noExec })
    const r = await scan(cat, { items: { roblox: { at: '2026-11-01T00:00:00.000Z', via: 'marcar' } } })
    const keys = r.entries.map((e) => e.key)
    expect(keys).toContain('cursor:skill:roblox-game')
    expect(r.entries.find((e) => e.key === 'manual:roblox')).toMatchObject({ source: 'manual', itemId: 'roblox', marked: true })
    expect(keys).not.toContain('program:roblox')
  })

  test('an AI whose read throws gives no entry and leaves the other AI as it is (R2)', async () => {
    const { ctx } = fakeHome()
    broken.ai = 'cursor'
    try {
      const { r } = await scanOf(ctx)
      const keys = r.entries.map((e) => e.key)
      expect(keys.some((k) => k.startsWith('cursor:'))).toBe(false)
      expect(keys).toEqual(expect.arrayContaining(['codex:skill:codex-data', 'codex:mcp:blender', 'skill:emil-design-eng']))
    } finally {
      broken.ai = null
    }
  })

  test('not in "Na web", the site\'s choices or the profile; Claude Code\'s are (R6, R11)', async () => {
    const { ctx } = fakeHome()
    const { by } = await scanOf(ctx)
    const web = createWeb({ data: tempFolder('sa-ias-'), base: tempFolder('sa-ias-') })
    expect(web.skillDirs(by['cursor:skill:roblox-game'])).toEqual([])
    expect(web.skillDirs(by['codex:skill:codex-data'])).toEqual([])
    expect(web.skillDirs(by['skill:emil-design-eng'])).toHaveLength(1)
    const entries = [by['cursor:skill:roblox-game']!, by['cursor:mcp:playwright']!, by['skill:emil-design-eng']!]
    const emil = by['skill:emil-design-eng']!.itemId!
    expect(emil).toBeTruthy()
    expect(chosenHere(['roblox', 'playwright-mcp', emil], entries, () => true)).toEqual(['roblox', 'playwright-mcp'])
    expect(Object.keys(installedMap(entries))).toEqual(['skill:emil-design-eng'])
  })

  test('without ~/.cursor, no Cursor entry and no error (R1)', async () => {
    const { r } = await scanOf(fakeHome({ cursor: false }).ctx)
    expect(r.entries.some((e) => e.ai === 'cursor')).toBe(false)
    expect(r.entries.some((e) => e.key === 'codex:skill:codex-data')).toBe(true)
  })

  test('a broken mcp.json leaves Cursor without connectors and the rest the same (R2)', async () => {
    const { ctx, home } = fakeHome()
    write(join(home, '.cursor', 'mcp.json'), '{ quebrado')
    const { r } = await scanOf(ctx)
    const keys = r.entries.map((e) => e.key)
    expect(keys.some((k) => k.startsWith('cursor:mcp:'))).toBe(false)
    expect(keys).toEqual(expect.arrayContaining(['cursor:skill:roblox-game', 'codex:mcp:blender', 'skill:emil-design-eng']))
    expect(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8')).toBe('{ quebrado')
  })
})

describe('update and roll back a Cursor skill (R7)', () => {
  test('the update is the pull in the real folder and the version is kept; the rollback is reset --keep', async () => {
    const { ctx } = fakeHome()
    const { by } = await scanOf(ctx)
    const e = by['cursor:skill:roblox-game']!
    const ops = createOps({ ctx, claude: {} as never, exec: noExec, trash: async () => '/trash/x', registry: { get: () => ({ version: 1, items: {} }), unmark() {} } })
    // Without the analyzed commit, whatever the daily scan wrote in the catalog: the update is the pull.
    const bare = { ...byId.roblox!, security: { ...byId.roblox!.security!, commit: undefined } }
    expect(ops.updateSteps(e, bare, { lang: 'pt', pc: null })[1]).toMatchObject({ k: 'exec', file: 'git', args: ['-C', realPath(e.path!), 'pull', '--ff-only', 'origin', 'HEAD'] })
    const kept = capture(e, byId.roblox, { code: 'SA-x' })
    expect(kept).toMatchObject({ key: 'cursor:skill:roblox-game', commit: SHA })
    expect(rollbackHow(kept, e)).toBe('git')
    expect(rollbackSteps(kept!, e, { rollback: (x: string) => x, rollbackPage: (x: string) => x, replaced: (x: string) => x })[1]).toMatchObject({ file: 'git', args: ['-C', realPath(e.path!), 'reset', '--keep', SHA] })

    const noRemote = by['cursor:skill:cursor-web']!
    expect(noRemote.can.update).toBe(false)
  })

  test('the window: update queues the pull of the skill with a remote only', async () => {
    const { ctx } = fakeHome()
    const { r } = await scanOf(ctx)
    const queue: { kind: string; targets: string[] }[] = []
    const versions = createVersions({ ctx: { data: tempFolder('sa-ias-') } })
    const ops = createOps({ ctx, claude: {} as never, exec: noExec, trash: async () => '/trash/x', registry: { get: () => ({ version: 1, items: {} }), unmark() {} } })
    const c = {
      index: { byId }, installedIndex: { byId },
      catalog: {},
      hw: null,
      versions,
      statusInfo: () => null,
      ops,
      entryByKey: (k: string) => r.entries.find((e: Entry) => e.key === k) || null,
      jobs: { add: (j: { kind: string; targets: string[] }) => (queue.push(j), { id: String(queue.length), ...j }) },
      handleRequest: () => true,
      pendingRequest: null,
      pushState: () => undefined,
    }
    const rpc = createRpc({ c, ctx: { home: '/no-home' }, settings: { get: () => ({ lang: 'pt' }) }, registry: {}, selfUpdate: {}, account: {}, system: {}, autoLang: () => 'pt' } as never)
    const window = (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true }) as Promise<unknown>
    // Turned off by hand in Codex: nothing to turn on, so nothing in the queue.
    expect(await window('toggle', 'codex:skill:codex-off', true)).toBeNull()
    expect(queue).toEqual([])
    await window('update', ['cursor:skill:roblox-game', 'cursor:skill:cursor-web'])
    expect(queue).toHaveLength(1)
    expect(queue[0]!.targets).toEqual(['cursor:skill:roblox-game'])
    expect(versions.previous('cursor:skill:roblox-game')?.commit).toBe(SHA)
  })
})

describe('showing (R9, R11)', () => {
  test('tildePath: the home folder becomes ~, on Windows in any case and with backslashes', () => {
    expect(tildePath('c:\\users\\x\\.cursor\\skills\\a', 'C:\\Users\\X')).toBe('~\\.cursor\\skills\\a')
    expect(tildePath('C:\\Users\\X\\', 'C:\\Users\\X\\')).toBe('~\\')
    // A folder that only starts with the home's name is not inside it.
    expect(tildePath('C:\\Users\\Xavier\\.cursor\\skills\\a', 'C:\\Users\\X')).toBe('C:\\Users\\Xavier\\.cursor\\skills\\a')
    expect(tildePath('/home/ana/.cursor/skills/a', '/home/ana')).toBe('~/.cursor/skills/a')
    expect(tildePath('/home/anabela/.cursor/skills/a', '/home/ana')).toBe('/home/anabela/.cursor/skills/a')
    expect(tildePath('/home/Ana/.cursor/skills/a', '/home/ana')).toBe('/home/Ana/.cursor/skills/a')
    expect(tildePath('/home/ana/x', null)).toBe('/home/ana/x')
  })

  test('"Na web" leaves out the skills of Cursor and Codex', async () => {
    const { by } = await scanOf(fakeHome().ctx)
    const entries = [by['cursor:skill:roblox-game']!, by['codex:skill:codex-data']!, by['skill:emil-design-eng']!]
    expect(webRows(entries, []).map((r) => r.key)).toEqual(['skill:emil-design-eng'])
    expect(entries.map(webSkills)).toEqual([0, 0, 1])
  })
})
