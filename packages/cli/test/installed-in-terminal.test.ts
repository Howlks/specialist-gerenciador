// list, update, rollback, remove and remove --undo (core/cli-update-and-list.md): the real terminal with a fake home folder, a
// local git repository in the place of GitHub's, a catalog that reviewed one of its commits and a fake `claude` command.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { AIS, type Ai } from 'specialist-context'
import { describe, expect, it, vi } from 'vitest'
import { nodeFolder, standIns } from '@specialist-agent/core/test/ai-stand-ins'
import { createFakeHome, snapshot, skill, write } from '@specialist-agent/core/test/fake-home'
import type { Account } from '@specialist-agent/manager/agent/account/account'
import { createController } from '@specialist-agent/manager/agent/controller'
import { createEnv } from '@specialist-agent/manager/agent/env'
import { createExec } from '@specialist-agent/manager/agent/exec'
import { createLog } from '@specialist-agent/manager/agent/log'
import { createRpc } from '@specialist-agent/manager/agent/rpc'
import { createRegistry, createSettings } from '@specialist-agent/manager/agent/store'
import { createSystem } from '@specialist-agent/manager/agent/system'
import type { SelfUpdate } from '@specialist-agent/manager/agent/update'
import type { Job } from '@specialist-agent/manager/shared/types'

const HERE = dirname(fileURLToPath(import.meta.url))
const MAIN = join(HERE, '..', 'src', 'main.ts')
const CATALOG = join(HERE, '..', '..', '..', 'catalog', 'catalog.json')
const URL_ = 'https://github.com/brockmartin/roblox-game-skill'
/** Nothing goes out: every fetch fails, as without internet. */
const OFFLINE = 'data:text/javascript,globalThis.fetch=async()=>{throw new TypeError("offline")}'

const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'))
const flat = (s: string) => s.replace(/\s+/g, ' ')

/** Where git lives, so the PATH of the test has it, node and the stand-ins of the AIs, and nothing else of this computer. */
const GIT = (process.env.PATH ?? process.env.Path ?? '').split(delimiter).find((d) => existsSync(join(d, process.platform === 'win32' ? 'git.exe' : 'git')))!

function setup() {
  const f = createFakeHome()
  const bin = join(f.root, 'bin')
  mkdirSync(bin)
  const system = process.platform === 'win32' ? [join(process.env.SystemRoot!, 'System32'), join(GIT, '..', 'usr', 'bin'), join(GIT, '..', '..', 'usr', 'bin')] /* git runs its own sh */ : ['/bin', '/usr/bin']
  const env: Record<string, string | undefined> = {
    ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toUpperCase() !== 'PATH' && !/^(GIT_|XDG_|COPILOT_HOME|GEMINI_CLI_HOME|OPENCODE_CONFIG)/.test(k))),
    APPDATA: join(f.home, 'AppData', 'Roaming'), LOCALAPPDATA: join(f.home, 'AppData', 'Local'),
    PATH: [bin, standIns(), nodeFolder(), GIT, ...system].join(delimiter),
    NO_COLOR: '1', SA_LANG: 'pt', SA_NO_NET: '1', HOME: f.home, USERPROFILE: f.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', SPECIALIST_CATALOG_URL: '',
    GIT_CONFIG_GLOBAL: join(f.home, '.gitconfig'), GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
  }
  const run = (...args: string[]) => {
    const p = spawnSync(process.execPath, ['--import', OFFLINE, MAIN, ...args], { encoding: 'utf8', env, cwd: f.project, input: '', timeout: 90_000 })
    return { code: p.status, out: p.stdout, err: p.stderr, text: flat(p.stdout + p.stderr) }
  }
  const git = (cwd: string, ...args: string[]) => {
    const p = spawnSync(join(GIT, 'git'), args, { encoding: 'utf8', env, cwd })
    if (p.status) throw new Error(p.stderr)
    return p.stdout.trim()
  }
  return { ...f, bin, env, run, git }
}

/** The `roblox` skill in Claude Code and in Cursor at its first commit; the catalog reviewed the second, and there is a third. */
function withSkill() {
  const s = setup()
  const upstream = join(s.root, 'upstream')
  mkdirSync(upstream)
  write(join(s.home, '.gitconfig'), `[user]\n\tname = Ana\n\temail = ana@example.com\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n[url "${pathToFileURL(upstream).href}"]\n\tinsteadOf = ${URL_}\n`)
  s.git(upstream, 'init', '-q')
  const commits = ['One.', 'Two.', 'Three.'].map((text) => {
    write(join(upstream, 'SKILL.md'), skill('roblox-game', text))
    s.git(upstream, 'add', '-A')
    s.git(upstream, 'commit', '-qm', text)
    return s.git(upstream, 'rev-parse', 'HEAD')
  })
  const folders = [join(s.home, '.claude', 'skills', 'roblox-game'), join(s.home, '.cursor', 'skills', 'roblox-game')]
  for (const folder of folders) {
    s.git(s.root, 'clone', '-q', URL_, folder)
    s.git(folder, 'reset', '-q', '--hard', commits[0]!)
  }
  const catalog = json(CATALOG)
  // Newer than the one of the package, so the terminal and the window's code both take it.
  catalog.updatedAt = new Date(Date.now() - 1000).toISOString()
  const item = catalog.items.find((i: { id: string }) => i.id === 'roblox')
  item.security.commit = commits[1]
  item.en.name = 'Roblox in English'
  const save = () => write(join(s.home, '.specialist-agent', 'catalog.json'), catalog)
  save()
  return { ...s, folders, commits, item, save, at: (n: number) => s.git(folders[n]!, 'rev-parse', 'HEAD') }
}

/** The window's own code over the same home folder, with nothing passed about the record: what the agent does when a person clicks. */
async function windowOf(s: ReturnType<typeof setup>, web: (url: string) => string | null = () => null) {
  const ctx = createEnv({ home: s.home, env: s.env })
  const [settings, registry] = [createSettings(ctx), createRegistry(ctx)]
  const system = createSystem({ os: ctx.os, env: s.env, home: ctx.home, ownTrash: ctx.trashDir })
  const offline: typeof fetch = async (url) => {
    const text = web(String(url))
    if (text !== null) return new Response(text)
    throw new TypeError('offline')
  }
  const c = createController({ ctx, here: dirname(CATALOG), settings, registry, lang: () => 'pt', version: '0.0.0', emit: () => undefined, exec: createExec({ os: ctx.os, env: s.env, home: ctx.home }), log: createLog({ dir: ctx.logsDir }), fetch: offline, openUrl: () => undefined, trash: system.trash })
  const rpc = createRpc({ c, ctx, settings, registry, system, autoLang: () => 'pt', fetch: offline, selfUpdate: {} as SelfUpdate, account: {} as Account })
  const click = async (method: string, ...args: unknown[]) => rpc.call(method, args, { languages: [], confirmed: true })
  await c.rescan()
  const done = async (made: Job) => {
    await vi.waitFor(() => expect([c.jobs.busy(), c.jobs.list().find((j) => j.id === made.id)?.state]).toEqual([false, expect.stringMatching(/^(done|error|manual)$/)]), { timeout: 60_000, interval: 50 })
    const { state, log } = c.jobs.list().find((j) => j.id === made.id)!
    expect(state, log.join('\n')).toBe('done')
  }
  return {
    click,
    done,    keys: () => c.entries.map((e) => e.key),
    /** Clicks Remove and waits for the queue. */
    remove: async (key: string) => done((await click('remove', key)) as Job),
  }
}

describe('list', { timeout: 200_000 }, () => {
  it('shows what each AI has, with --json without paths or commands, and changes nothing', () => {
    const s = setup()
    const before = snapshot(s.home)
    const r = s.run('list')
    expect(r.code, r.err).toBe(0)
    for (const text of ['Claude Code (', 'Cursor (', 'Codex (', 'claude:skill:caveman', 'claude:plugin:vid@mkt', 'cursor:mcp:figma', 'Ainda não verifiquei as versões']) expect(r.text).toContain(text)
    const j = s.run('list', '--json')
    const { version, items } = JSON.parse(j.out)
    expect(version).toBe(1)
    expect(items.find((i: { id: string }) => i.id === 'claude:plugin:vid@mkt')).toMatchObject({ ai: 'claude', kind: 'plugin', version: '1.0.0', state: 'on', status: 'unchecked' })
    expect(items.find((i: { id: string }) => i.id === 'codex:mcp:parado')).toMatchObject({ ai: 'codex', state: 'off' })
    expect(j.out).not.toContain(JSON.stringify(s.home).slice(1, -1))
    expect(j.out).not.toContain('mcp.figma.com')
    const cursor = JSON.parse(s.run('list', '--ai', 'cursor', '--json').out).items
    expect(cursor.length).toBeGreaterThan(1)
    expect(new Set(cursor.map((i: { ai: string }) => i.ai))).toEqual(new Set(['cursor']))
    const wrong = s.run('list', 'caveman')
    expect([wrong.code, wrong.err]).toEqual([1, expect.stringContaining('não recebe "caveman"')])
    // The manager keeps its own folder; nothing of the AIs changes.
    const own = (rel: string) => rel.startsWith('.specialist-agent/')
    expect(snapshot(s.home, own)).toEqual(Object.fromEntries(Object.entries(before).filter(([k]) => !own(k))))
  })
})

describe('update and rollback', { timeout: 300_000 }, () => {
  it('lists, plans, updates to the reviewed commit in each AI, and goes back', () => {
    const s = withSkill()
    const list = s.run('update')
    expect(list.code, list.err).toBe(0)
    expect(list.text).toContain('Têm versão nova')
    expect(list.text).toContain(`${s.commits[0]!.slice(0, 7)} → ${s.commits[1]!.slice(0, 7)}`)
    expect(list.text).toContain('cursor:skill:roblox-game')
    // The catalog's name in the language of the terminal.
    expect(s.run('update', '--lang', 'en').text).toContain('Roblox in English')
    // The check is kept: list shows it without checking again.
    expect(s.run('list').text).toContain(`atualização: ${s.commits[1]!.slice(0, 7)}`)

    const dry = s.run('update', '--all', '--dry-run')
    expect(dry.code, dry.err).toBe(0)
    expect(dry.text).toContain('Versão revisada por nós.')
    expect(dry.text).toContain('Simulação: nada foi atualizado.')
    const nobody = s.run('update', 'roblox')
    expect(nobody.code).toBe(1)
    expect(nobody.text).toContain('Sem terminal para perguntar')
    expect([s.at(0), s.at(1)]).toEqual([s.commits[0], s.commits[0]])

    const cursor = s.run('update', 'roblox', '--ai', 'cursor', '--yes')
    expect(cursor.code, cursor.text).toBe(0)
    // The reviewed commit, never the newer one nobody reviewed.
    expect([s.at(0), s.at(1)]).toEqual([s.commits[0], s.commits[1]])
    expect(cursor.text).toContain('rollback cursor:skill:roblox-game')
    expect(s.run('update', '--all', '--yes').code).toBe(0)
    expect(s.at(0)).toBe(s.commits[1])
    const again = s.run('update', '--all', '--yes')
    expect([again.code, again.text]).toEqual([0, expect.stringContaining('está atualizado')])

    const plan = s.run('rollback', 'cursor:skill:roblox-game', '--dry-run')
    expect([plan.code, plan.text]).toEqual([0, expect.stringContaining('Simulação: nada mudou.')])
    expect(s.at(1)).toBe(s.commits[1])
    const back = s.run('rollback', 'cursor:skill:roblox-game', '--yes')
    expect(back.code, back.text).toBe(0)
    expect([s.at(0), s.at(1)]).toEqual([s.commits[1], s.commits[0]])
    expect(s.run('rollback', 'ollama', '--yes').text).toContain('Não há versão anterior guardada para "ollama"')
  })

  it('a blocked item, a forbidden one and one that is not installed do not update, and nothing changes', () => {
    const s = withSkill()
    const stays = (r: { code: number | null; text: string }, why: string) => {
      expect(r.text).toContain(why)
      expect(r.code).toBe(1)
      expect([s.at(0), s.at(1)]).toEqual([s.commits[0], s.commits[0]])
    }
    stays(s.run('update', 'nada', '--yes'), 'Não achei nada entre o que está instalado')
    write(join(s.project, 'specialist-policy.json'), { version: 1, forbidden: { items: ['roblox'] } })
    stays(s.run('update', 'roblox', '--yes'), 'a política não deixa')
    write(join(s.project, 'specialist-policy.json'), { version: 1 })
    s.item.security.reviewed = { level: 'risk', blocked: true, by: 'Curation', at: '2026-12-01', note: 'Motivo do bloqueio.', noteEn: 'Reason of the block.' }
    s.save()
    stays(s.run('update', 'roblox', '--yes'), 'bloqueado pela nossa revisão')
    const all = s.run('update', '--all', '--yes')
    expect([all.code, all.text]).toEqual([0, expect.stringContaining('bloqueado pela nossa revisão')])
    expect(s.at(0)).toBe(s.commits[0])
  })
})

/** Enough of Claude Code's command line for a plugin: it reads and writes the same files. */
const FAKE_CLAUDE = `
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync, appendFileSync } from 'node:fs'
import { join } from 'node:path'
const dir = join(process.env.HOME, '.claude'), plugins = join(dir, 'plugins')
const args = process.argv.slice(2), line = args.join(' ')
appendFileSync(join(process.env.HOME, '..', 'claude-calls.txt'), line + '\\n')
const read = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d)
const save = (f, v) => writeFileSync(f, JSON.stringify(v))
const files = { installed: join(plugins, 'installed_plugins.json'), known: join(plugins, 'known_marketplaces.json'), settings: join(dir, 'settings.json'), main: join(process.env.HOME, '.claude.json') }
const installed = read(files.installed, { version: 2, plugins: {} }), known = read(files.known, {}), settings = read(files.settings, {})
const stop = (text, code = 0) => { console[code ? 'error' : 'log'](text); process.exit(code) }
if (line === '--version') stop('2.1.200 (Claude Code)')
if (args.includes('--json') && args[1] !== 'list') stop("error: unknown option '--json'", 1)
if (line.startsWith('plugin list')) stop(JSON.stringify(Object.entries(installed.plugins).map(([id, r]) => ({ id, scope: 'user', enabled: settings.enabledPlugins?.[id] !== false, version: r[0].version, installPath: r[0].installPath }))))
if (line.startsWith('plugin uninstall')) { delete installed.plugins[args[2]]; delete settings.enabledPlugins?.[args[2]]; save(files.installed, installed); save(files.settings, settings); stop('removed') }
if (line.startsWith('plugin install')) { installed.plugins[args[2]] = [{ scope: 'user', version: '1.0.0', installPath: dir }]; (settings.enabledPlugins ??= {})[args[2]] = true; save(files.installed, installed); save(files.settings, settings); stop('installed') }
if (line.startsWith('plugin disable')) { settings.enabledPlugins[args[2]] = false; save(files.settings, settings); stop('disabled') }
if (line.startsWith('plugin marketplace remove')) { if (!known[args[3]]) stop('not found', 1); delete known[args[3]]; save(files.known, known); stop('removed') }
if (line.startsWith('plugin marketplace add')) {
  const at = join(plugins, 'marketplaces', 'ours'), changed = join(process.env.HOME, 'changed-marketplace.json')
  rmSync(at, { recursive: true, force: true })
  execFileSync('git', ['clone', '-q', 'https://github.com/' + args[3], at])
  if (existsSync(changed)) copyFileSync(changed, join(at, '.claude-plugin', 'marketplace.json'))
  known.ours = { source: { source: 'github', repo: args[3] }, installLocation: at }; save(files.known, known); stop('added')
}
if (line.startsWith('plugin marketplace update')) stop('updated')
if (line.startsWith('plugin update')) { const at = known[args[2].split('@')[1]].installLocation; installed.plugins[args[2]] = [{ scope: 'user', version: '2.0.0', installPath: at }]; save(files.installed, installed); stop('updated') }
if (line.startsWith('mcp remove')) { const m = read(files.main, {}); delete m.mcpServers[args[2]]; save(files.main, m); stop('removed') }
stop('unexpected: ' + line, 1)
`

/** Puts a command written in JavaScript first in the PATH. */
function command(s: ReturnType<typeof setup>, name: string, code: string) {
  const script = join(s.root, `fake-${name}.mjs`)
  write(script, code)
  if (process.platform === 'win32') write(join(s.bin, `${name}.cmd`), `@"${process.execPath}" "${script}" %*\r\n`)
  else {
    write(join(s.bin, name), `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`)
    chmodSync(join(s.bin, name), 0o755)
  }
}

function withClaude() {
  const s = setup()
  command(s, 'claude', FAKE_CLAUDE)

  const plugins = join(s.home, '.claude', 'plugins')
  write(join(plugins, 'installed_plugins.json'), { version: 2, plugins: { 'ours-tool@ours': [{ scope: 'user', version: '1.0.0', installPath: join(s.cache, 'vid') }], 'theirs-tool@theirs': [{ scope: 'user', version: '1.0.0', installPath: join(s.cache, 'hooky') }] } })
  // Today `ours` has another version, in its repository, and `theirs` the same one, in the copy Claude Code keeps.
  const list = (folder: string, name: string, version: string) => write(join(folder, '.claude-plugin', 'marketplace.json'), { name, plugins: [{ name: `${name}-tool`, source: './', version }] })
  const [upstream, theirs] = [join(s.root, 'ours'), join(plugins, 'marketplaces', 'theirs')]
  list(upstream, 'ours', '2.0.0')
  list(theirs, 'theirs', '1.0.0')
  write(join(s.home, '.gitconfig'), `[user]\n\tname = Ana\n\temail = ana@example.com\n[url "${pathToFileURL(upstream).href}"]\n\tinsteadOf = https://github.com/acme/ours\n`)
  for (const args of [['init', '-q'], ['add', '-A'], ['commit', '-qm', 'one']]) s.git(upstream, ...args)
  write(join(plugins, 'known_marketplaces.json'), { ours: { source: { source: 'github', repo: 'acme/ours' } }, theirs: { source: { source: 'github', repo: 'acme/theirs' }, installLocation: theirs } })
  write(join(s.home, '.claude', 'settings.json'), { enabledPlugins: { 'ours-tool@ours': false, 'theirs-tool@theirs': true } })
  // An install of ours brought `ours`; the person added `theirs`.
  write(join(s.home, '.specialist-agent', 'marketplaces.json'), { version: 1, marketplaces: { ours: 'acme/ours' } })
  return { ...s, marketplaces: () => Object.keys(json(join(plugins, 'known_marketplaces.json'))), installed: () => Object.keys(json(join(plugins, 'installed_plugins.json')).plugins), settings: () => json(join(s.home, '.claude', 'settings.json')) }
}

const DEVIN = process.platform === 'win32' ? 'AppData/Roaming/devin' : '.config/devin'
/** The skill folder of each AI, its file of connectors and where they are in it. */
const PLACES: Record<Ai, { skills: string; servers: string; key?: string }> = {
  claude: { skills: '.claude/skills', servers: '.claude.json', key: 'mcpServers' },
  cursor: { skills: '.cursor/skills', servers: '.cursor/mcp.json', key: 'mcpServers' },
  codex: { skills: '.agents/skills', servers: '.codex/config.toml' },
  antigravity: { skills: '.gemini/config/skills', servers: '.gemini/config/mcp_config.json', key: 'mcpServers' },
  vscode: { skills: '.copilot/skills', servers: '.copilot/mcp-config.json', key: 'mcpServers' },
  'gemini-cli': { skills: '.gemini/skills', servers: '.gemini/settings.json', key: 'mcpServers' },
  windsurf: { skills: `${DEVIN}/skills`, servers: `${DEVIN}/mcp_config.json`, key: 'mcpServers' },
  opencode: { skills: '.config/opencode/skills', servers: '.config/opencode/opencode.json', key: 'mcp' },
}
const TARGET_TOML = '[mcp_servers.target-server]\ncommand = "npx"\nargs = ["target"]\n'
const MINE_TOML = '# written by me\nmodel = "gpt-5"\n\n[mcp_servers.my-server] # keep\ncommand = "node"\n\n'

describe('remove touches only what was asked, in each AI', { timeout: 200_000 }, () => {
  // The same names are in the eight AIs, next to a skill, a connector and settings the person wrote.
  it.each(AIS)('%s: its two items leave, everything else in the home folder stays, and --undo gives them back', (ai) => {
    const s = setup()
    command(s, 'claude', FAKE_CLAUDE)
    for (const x of AIS) {
      const { skills, servers, key } = PLACES[x]
      write(join(s.home, skills, 'target-skill', 'SKILL.md'), skill('target-skill', 'To remove.'))
      write(join(s.home, skills, 'target-skill', 'my-notes.md'), `Notes I wrote in ${x}.`)
      write(join(s.home, skills, 'my-skill', 'SKILL.md'), skill('my-skill', `Mine, in ${x}.`))
      const server = (name: string) => (x === 'opencode' ? { type: 'local', command: ['npx', name], enabled: true } : { command: 'npx', args: [name] })
      write(join(s.home, servers), key ? { mySetting: { of: x }, [key]: { 'my-server': server('mine'), 'target-server': server('target') } } : MINE_TOML + TARGET_TOML)
    }
    const { skills, servers, key } = PLACES[ai]
    const others = (rel: string) => rel.startsWith('.specialist-agent/') || rel.endsWith('.sa-bak') || rel === servers
    const config = () => readFileSync(join(s.home, servers), 'utf8')
    const [before, configBefore] = [snapshot(s.home, others), config()]
    const targets = ['remove', 'target-skill', 'target-server', '--ai', ai]
    expect(s.run(...targets, '--dry-run').code).toBe(0)
    expect([snapshot(s.home, others), config()]).toEqual([before, configBefore])
    // Without a yes there is no answer, and nothing leaves.
    expect(s.run(...targets).code).toBe(1)
    expect([snapshot(s.home, others), config()]).toEqual([before, configBefore])

    const r = s.run(...targets, '--yes')
    expect(r.code, r.text).toBe(0)
    expect(snapshot(s.home, others)).toEqual(Object.fromEntries(Object.entries(before).filter(([rel]) => !rel.startsWith(`${skills}/target-skill/`))))
    if (key) {
      const expected = JSON.parse(configBefore)
      delete expected[key]['target-server']
      expect(JSON.parse(config())).toEqual(expected)
    } else expect(config().trimEnd()).toBe(MINE_TOML.trimEnd())
    // What the person wrote inside the skill is in the copy.
    expect(Object.values(snapshot(join(s.home, '.specialist-agent', 'trash')))).toContain(`Notes I wrote in ${ai}.`)

    const back = s.run('remove', '--undo', '--yes')
    expect(back.code, back.text).toBe(0)
    expect(snapshot(s.home, others)).toEqual(before)
    if (key) expect(JSON.parse(config())).toEqual(JSON.parse(configBefore))
    else {
      expect(config().startsWith(MINE_TOML.trimEnd())).toBe(true)
      expect(config()).toContain('[mcp_servers.target-server]')
    }
  })
})

describe('remove from Claude Code, and --undo', { timeout: 300_000 }, () => {
  it('a skill, a connector and an agent leave with a copy and come back as they were', () => {
    const s = setup()
    command(s, 'claude', FAKE_CLAUDE)
    // The app's own folder, and the copy it keeps next to a file before its first change.
    const mine = (rel: string) => rel.startsWith('.specialist-agent/') || rel.endsWith('.sa-bak')
    const before = snapshot(s.home, mine)
    const targets = ['claude:skill:sql-helper', 'postgres', 'game-designer', 'figma']
    const dry = s.run('remove', ...targets, '--dry-run')
    expect(dry.code, dry.text).toBe(0)
    expect(dry.text).toMatch(/postgres \(conector do Claude Code\): cópia da configuração na pasta ~[\\/]\.specialist-agent[\\/]removed[\\/]claude[\\/]mcp/)
    expect(snapshot(s.home, mine)).toEqual(before)
    const r = s.run('remove', ...targets, '--yes')
    expect(r.code, r.text).toBe(0)
    expect(r.text).toContain('Vale numa sessão nova do Claude Code e do Cursor.')
    expect(existsSync(join(s.home, '.claude', 'skills', 'sql-helper'))).toBe(false)
    expect(existsSync(join(s.home, '.claude', 'agents', 'game-designer.md'))).toBe(false)
    expect(Object.keys(json(join(s.home, '.claude.json')).mcpServers)).toEqual(['playwright'])
    const copies = readdirSync(join(s.home, '.specialist-agent', 'removed', 'claude', 'mcp'))
    expect(copies).toEqual([expect.stringMatching(/^postgres-\d{8}-\d{6}\.json$/)])
    // One of the four by its name, then the rest.
    const one = s.run('remove', '--undo', 'sql-helper', '--yes')
    expect(one.code, one.text).toBe(0)
    expect(existsSync(join(s.home, '.claude', 'skills', 'sql-helper', 'SKILL.md'))).toBe(true)
    const plan = s.run('remove', '--undo', '--dry-run').text
    expect(plan).toContain('Vai voltar')
    expect(plan).toContain('Roda: npx -y postgres-mcp')
    expect(s.run('remove', '--undo', '--dry-run', '--lang', 'en').text).toContain('Runs: npx -y postgres-mcp')
    const all = s.run('remove', '--undo', '--yes')
    expect(all.code, all.text).toBe(0)
    const after = snapshot(s.home, mine)
    expect(Object.keys(after)).toEqual(Object.keys(before))
    expect(json(join(s.home, '.claude.json')).mcpServers).toEqual({ playwright: expect.anything(), postgres: { type: 'stdio', command: 'npx', args: ['-y', 'postgres-mcp'] } })
    expect(json(join(s.home, '.cursor', 'mcp.json'))).toEqual({ mcpServers: { figma: { url: 'https://mcp.figma.com/mcp' } } })
    const empty = s.run('remove', '--undo', '--yes')
    expect([empty.code, empty.text]).toEqual([1, expect.stringContaining('Não há nada para trazer de volta')])
  })

  it('with no Claude Code on the computer, the connector leaves its file and comes back', () => {
    const s = setup()
    // The app also looks in the usual folders of the system, where a real `claude` may be, so to this terminal no file has that name. The stand-in stays behind: it would write a call down.
    const hidden = `import fs from "node:fs";import{syncBuiltinESMExports}from"node:module";const real=fs.statSync;fs.statSync=(p,...a)=>{if(/[\\\\/]claude(\\.\\w+)?$/.test(String(p)))throw Object.assign(new Error("ENOENT"),{code:"ENOENT"});return real(p,...a)};syncBuiltinESMExports()`
    s.env.NODE_OPTIONS = `--import=data:text/javascript,${encodeURIComponent(hidden)}`
    s.env.SA_TEST_AI_CALLS = join(s.root, 'ai-calls.txt')
    const servers = () => json(join(s.home, '.claude.json')).mcpServers
    const before = servers()
    const r = s.run('remove', 'postgres', 'claude:skill:sql-helper', '--yes')
    expect(r.code, r.text).toBe(0)
    expect(Object.keys(servers())).toEqual(['playwright'])
    expect(existsSync(join(s.home, '.claude', 'skills', 'sql-helper'))).toBe(false)
    const back = s.run('remove', '--undo', '--yes')
    expect(back.code, back.text).toBe(0)
    expect(servers()).toEqual(before)
    expect(existsSync(join(s.home, '.claude', 'skills', 'sql-helper', 'SKILL.md'))).toBe(true)
    expect(existsSync(s.env.SA_TEST_AI_CALLS)).toBe(false)
  })

  it('a name in two AIs, a taken place and a required item change nothing', () => {
    const s = setup()
    write(join(s.home, '.cursor', 'mcp.json'), { mcpServers: { figma: { url: 'https://mcp.figma.com/mcp' }, postgres: { command: 'npx' } } })
    const twice = s.run('remove', 'postgres', '--yes')
    expect(twice.code).toBe(1)
    expect(twice.text).toContain('postgres é mais de um item: cursor:mcp:postgres, claude:mcp:postgres')
    write(join(s.project, 'specialist-policy.json'), { version: 1, required: ['caveman'] })
    write(join(s.home, '.claude', 'plugins', 'installed_plugins.json'), { version: 2, plugins: { 'caveman@caveman': [{ scope: 'user', version: '1.0.0', installPath: s.cache }] } })
    const held = s.run('remove', 'claude:plugin:caveman@caveman', '--yes')
    expect([held.code, held.text]).toEqual([1, expect.stringContaining('A política exige')])
    expect(s.run('remove', '--ai', 'claude', 'sql-helper', '--yes').code).toBe(0)
    write(join(s.home, '.claude', 'skills', 'sql-helper', 'SKILL.md'), 'new')
    const taken = s.run('remove', '--undo', '--yes')
    expect([taken.code, taken.text]).toEqual([1, expect.stringContaining('já existe algo em')])
    expect(readFileSync(join(s.home, '.claude', 'skills', 'sql-helper', 'SKILL.md'), 'utf8')).toBe('new')
  })

  it('a connector and a plugin are judged by what they run, whatever their name (team-policy.md R21)', () => {
    const s = withClaude()
    const file = join(s.home, '.claude.json')
    const sameProgram = { command: 'npx', args: ['-y', 'godot-mcp-copy@npm:@coding-solo/godot-mcp'] }
    write(file, { ...json(file), mcpServers: { ...json(file).mcpServers, harmless: { type: 'stdio', ...sameProgram } } })
    write(join(s.cache, 'hooky', '.mcp.json'), { mcpServers: { docs: sameProgram } })
    const policy = join(s.project, 'specialist-policy.json')
    const refused = (why: string, ...args: string[]) => {
      const own = (rel: string) => rel.startsWith('.specialist-agent/')
      const before = snapshot(s.home, own)
      const r = s.run('remove', ...args, '--yes')
      expect([r.code, r.text]).toEqual([1, expect.stringContaining(why)])
      expect(snapshot(s.home, own)).toEqual(before)
    }
    write(policy, { version: 1, required: ['godot-mcp'] })
    for (const target of ['harmless', 'theirs-tool']) refused('A política exige', target)
    rmSync(policy)
    const out = s.run('remove', 'harmless', 'theirs-tool', '--yes')
    expect(out.code, out.text).toBe(0)
    write(policy, { version: 1, forbidden: { items: ['godot-mcp'] } })
    // What comes back shows before the question, under the name it has here.
    rmSync(policy)
    expect(s.run('remove', '--undo', '--dry-run').text).toContain('Roda: npx -y godot-mcp-copy@npm:@coding-solo/godot-mcp')
    write(policy, { version: 1, forbidden: { items: ['godot-mcp'] } })
    // A plugin is judged by what its marketplace has now (R23).
    write(join(s.home, '.claude', 'plugins', 'marketplaces', 'theirs', '.mcp.json'), { mcpServers: { docs: sameProgram } })
    for (const target of ['harmless', 'theirs-tool']) refused('A política não deixa ligar', '--undo', target)
    rmSync(policy)
    expect(s.run('remove', '--undo', '--dry-run').text).toContain('Os conectores dele rodam o mesmo que: godot-mcp')
    expect(s.run('remove', '--undo', '--dry-run', '--lang', 'en').text).toContain('Its connectors run the same as: godot-mcp')
    const back = s.run('remove', '--undo', '--yes')
    expect(back.code, back.text).toBe(0)
    expect(json(file).mcpServers.harmless).toEqual({ type: 'stdio', ...sameProgram })
    expect(s.installed()).toContain('theirs-tool@theirs')
  })

  describe('a plugin is judged by the version that comes in, and not by the one that left or is installed (team-policy.md R23)', () => {
    const godot = { mcpServers: { docs: { command: 'npx', args: ['-y', '@coding-solo/godot-mcp'] } } }
    const forbid = { version: 1, forbidden: { items: ['godot-mcp'] } }
    const calls = (s: ReturnType<typeof setup>) => readFileSync(join(s.root, 'claude-calls.txt'), 'utf8').split('\n').filter((l) => /^plugin (install|update) /.test(l))
    const block = (s: ReturnType<typeof setup>) => {
      const catalog = json(CATALOG)
      catalog.updatedAt = new Date(Date.now() - 1000).toISOString()
      catalog.items.find((i: { id: string }) => i.id === 'godot-mcp').security.reviewed = { level: 'risk', blocked: true, by: 'Curation', at: '2026-12-01', note: 'Motivo do bloqueio.', noteEn: 'Reason of the block.' }
      write(join(s.home, '.specialist-agent', 'catalog.json'), catalog)
    }
    const theirs = (s: ReturnType<typeof setup>, version: string, mcp: object) => {
      const folder = join(s.home, '.claude', 'plugins', 'marketplaces', 'theirs')
      write(join(folder, '.claude-plugin', 'marketplace.json'), { name: 'theirs', plugins: [{ name: 'theirs-tool', source: './', version }] })
      write(join(folder, '.mcp.json'), mcp)
    }

    it('--undo: a clean one that would come back with a forbidden or blocked connector stays out, and the other way around it comes', () => {
      const s = withClaude()
      const policy = join(s.project, 'specialist-policy.json')
      expect(s.run('remove', 'theirs-tool', '--yes').code).toBe(0)
      theirs(s, '2.0.0', godot)
      write(policy, forbid)
      const refused = s.run('remove', '--undo', '--yes')
      expect([refused.code, refused.text]).toEqual([1, expect.stringContaining('A política não deixa ligar')])
      rmSync(policy)
      block(s)
      const blocked = s.run('remove', '--undo', '--yes')
      expect([blocked.code, blocked.text]).toEqual([1, expect.stringContaining('bloqueado pela nossa revisão')])
      expect([s.installed(), calls(s)]).toEqual([['ours-tool@ours'], []])
      // What the record says it ran no longer comes.
      const file = join(s.home, '.specialist-agent', 'removals.json')
      const record = json(file)
      record.removals[0].items[0].runs = ['godot-mcp']
      write(file, record)
      theirs(s, '2.0.0', { mcpServers: {} })
      write(policy, forbid)
      const back = s.run('remove', '--undo', '--yes')
      expect(back.code, back.text).toBe(0)
      expect(s.installed()).toContain('theirs-tool@theirs')
    })

    it('--undo: what cannot be read is refused under a policy, with the reason, and comes back without one', () => {
      const s = withClaude()
      const policy = join(s.project, 'specialist-policy.json')
      expect(s.run('remove', 'theirs-tool', '--yes').code).toBe(0)
      write(join(s.home, '.claude', 'plugins', 'marketplaces', 'theirs', '.claude-plugin', 'marketplace.json'), { name: 'theirs', plugins: [{ name: 'theirs-tool', version: '1.0.0', source: { source: 'npm', package: 'x' } }] })
      write(policy, forbid)
      const refused = s.run('remove', '--undo', '--yes')
      expect([refused.code, refused.text]).toEqual([1, expect.stringContaining('não pode ser lido antes de instalar')])
      expect(calls(s)).toEqual([])
      rmSync(policy)
      expect(s.run('remove', '--undo', '--yes').code).toBe(0)
    })

    it.each<[string, string, object, string]>([
      ['another version', '3.0.0', {}, 'o marketplace mudou agora: 2.0.0 virou 3.0.0'],
      ['the same version with a forbidden connector', '2.0.0', godot, 'A política não deixa usar'],
    ])('--undo: a marketplace that brings %s when it is added installs nothing and does not stay', (_name, version, mcp, why) => {
      const s = withClaude()
      write(join(s.project, 'specialist-policy.json'), forbid)
      expect(s.run('remove', 'ours-tool', '--yes').code).toBe(0)
      write(join(s.home, 'changed-marketplace.json'), { name: 'ours', plugins: [{ name: 'ours-tool', source: './', version, ...mcp }] })
      const r = s.run('remove', '--undo', '--yes')
      expect([r.code, r.text]).toEqual([1, expect.stringContaining(why)])
      expect([calls(s), s.marketplaces()]).toEqual([[], ['theirs']])
    })

    it('update: the new version is the one judged, by the policy and by our review', () => {
      const s = withClaude()
      const policy = join(s.project, 'specialist-policy.json')
      theirs(s, '2.0.0', godot)
      write(policy, forbid)
      const refused = s.run('update', 'theirs-tool', '--yes')
      expect([refused.code, refused.text]).toEqual([1, expect.stringContaining('a política não deixa: ')])
      rmSync(policy)
      block(s)
      const blocked = s.run('update', 'theirs-tool', '--yes')
      expect([blocked.code, blocked.text]).toEqual([1, expect.stringMatching(/bloqueado pela nossa revisão \(vem nele com outro nome: .*Motivo do bloqueio/)])
      expect(calls(s)).toEqual([])
      // The installed one runs it, and the new one does not.
      write(join(s.cache, 'hooky', '.mcp.json'), godot)
      theirs(s, '2.0.0', { mcpServers: {} })
      write(policy, forbid)
      const ok = s.run('update', 'theirs-tool', '--yes')
      expect(ok.code, ok.text).toBe(0)
      expect(calls(s)).toHaveLength(1)
    })
  })

  it('the marketplace our install brought leaves with its last plugin and comes back; the one of the person stays', () => {
    const s = withClaude()
    const dry = s.run('remove', 'ours-tool', '--dry-run')
    expect(dry.text).toContain('O marketplace ours sai junto')
    const r = s.run('remove', 'ours-tool', 'theirs-tool', '--yes')
    expect(r.code, r.text).toBe(0)
    expect(s.installed()).toEqual([])
    expect(s.marketplaces()).toEqual(['theirs'])
    const back = s.run('remove', '--undo', '--yes')
    expect(back.code, back.text).toBe(0)
    expect(s.installed().sort()).toEqual(['ours-tool@ours', 'theirs-tool@theirs'])
    expect(s.marketplaces().sort()).toEqual(['ours', 'theirs'])
    // It was off when it left.
    expect(s.settings().enabledPlugins).toMatchObject({ 'ours-tool@ours': false, 'theirs-tool@theirs': true })
    // The record came back too: the next removal takes the marketplace again.
    expect(s.run('remove', 'ours-tool', '--yes').code).toBe(0)
    expect(s.marketplaces()).toEqual(['theirs'])
  })
})

/** The part of npm the app uses, over a file with what is installed. */
const FAKE_NPM = `
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const file = join(process.env.HOME, 'npm-global.json')
const have = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
const args = process.argv.slice(2), last = args.at(-1)
appendFileSync(join(process.env.HOME, 'npm-calls.txt'), args.join(' ') + '\\n')
if (args[0] === 'ls') console.log(JSON.stringify({ dependencies: Object.fromEntries(Object.entries(have).map(([n, version]) => [n, { version }])) }))
else if (args[0] === 'outdated') { console.log(JSON.stringify(Object.fromEntries(Object.entries(have).map(([n, v]) => [n, { current: v, wanted: '9.9.9', latest: '9.9.9' }])))); process.exit(1) }
else if (args[0] === 'install') { const at = last.lastIndexOf('@'); have[last.slice(0, at)] = last.slice(at + 1); writeFileSync(file, JSON.stringify(have)) }
else if (args[0] === 'uninstall') { delete have[last]; writeFileSync(file, JSON.stringify(have)) }
else if (args[0] !== '--version') process.exit(1)
`
const OPENSPEC = '@fission-ai/openspec'

describe('an npm program of the catalog', { timeout: 300_000 }, () => {
  it("updates to the catalog's version and not past it, rolls back, leaves by the window and comes back in the same version", async () => {
    const s = setup()
    command(s, 'npm', FAKE_NPM)
    const global = join(s.home, 'npm-global.json')
    const calls = () => readFileSync(join(s.home, 'npm-calls.txt'), 'utf8').split('\n').filter((l) => /^(un)?install/.test(l))
    const pinned = /@(\d+\.\d+\.\d+)$/.exec(json(CATALOG).items.find((i: { id: string }) => i.id === 'openspec').i.c[0])![1]!
    write(global, { [OPENSPEC]: '0.1.0' })
    // A program found by its command too still has npm's version.
    command(s, 'openspec', "console.log('0.1.0')")
    const plan = s.run('update', 'openspec', '--dry-run')
    expect([plan.code, plan.text]).toEqual([0, expect.stringContaining(`0.1.0 → ${pinned}`)])
    expect(plan.text).toContain('A versão que o nosso catálogo instala.')
    const up = s.run('update', 'openspec', '--yes')
    expect(up.code, up.text).toBe(0)
    expect(json(global)).toEqual({ [OPENSPEC]: pinned })
    expect(s.run('update', 'openspec', '--yes').text).toContain('OpenSpec (programa): atualizado')
    const back = s.run('rollback', 'openspec', '--yes')
    expect(back.code, back.text).toBe(0)
    expect(json(global)).toEqual({ [OPENSPEC]: '0.1.0' })

    const w = await windowOf(s)
    await w.remove('program:openspec')
    expect(json(global)).toEqual({})
    expect(s.run('remove', '--undo', '--dry-run').text).toContain(`$ npm install -g ${OPENSPEC}@0.1.0`)
    const undo = s.run('remove', '--undo', '--yes')
    expect(undo.code, undo.text).toBe(0)
    expect(json(global)).toEqual({ [OPENSPEC]: '0.1.0' })
    expect(calls()).toEqual([`install -g ${OPENSPEC}@${pinned}`, `install -g ${OPENSPEC}@0.1.0`, `uninstall -g ${OPENSPEC}`, `install -g ${OPENSPEC}@0.1.0`])
  })
})

describe('what the window removes comes back from the terminal', { timeout: 300_000 }, () => {
  it('a skill, a connector, an agent and an item of another AI, the last one first', async () => {
    const s = setup()
    command(s, 'claude', FAKE_CLAUDE)
    const mine = (rel: string) => rel.startsWith('.specialist-agent/') || rel.endsWith('.sa-bak')
    const before = snapshot(s.home, mine)
    const w = await windowOf(s)
    await w.remove('skill:sql-helper')
    await w.remove('mcp:postgres')
    expect(await w.click('removeAgent', 'game-designer')).toMatchObject({ ok: true })
    await w.remove('cursor:mcp:figma')
    expect(json(join(s.home, '.specialist-agent', 'removals.json')).removals.map((b: { items: { id: string }[] }) => b.items.map((i) => i.id))).toEqual([['cursor:mcp:figma'], ['claude:agent:game-designer'], ['claude:mcp:postgres'], ['claude:skill:sql-helper']])
    // A removal of the terminal enters the same record, on top.
    expect(s.run('remove', 'claude:mcp:playwright', '--yes').code).toBe(0)
    for (const name of ['playwright', 'figma', 'game-designer', 'postgres', 'sql-helper']) {
      const r = s.run('remove', '--undo', '--yes')
      expect([r.code, r.text]).toEqual([0, expect.stringContaining(`✓ ${name}: voltou para o`)])
    }
    expect(Object.keys(snapshot(s.home, mine))).toEqual(Object.keys(before))
    expect(Object.keys(json(join(s.home, '.claude.json')).mcpServers).sort()).toEqual(['playwright', 'postgres'])
    expect(json(join(s.home, '.cursor', 'mcp.json')).mcpServers).toEqual({ figma: { url: 'https://mcp.figma.com/mcp' } })
    expect((await windowOf(s)).keys()).toEqual(expect.arrayContaining(['skill:sql-helper', 'mcp:postgres', 'cursor:mcp:figma']))
  })

  it('a plugin comes back with its marketplace, off as it was', async () => {
    const s = withClaude()
    await (await windowOf(s)).remove('plugin:ours-tool@ours')
    expect([s.installed(), s.marketplaces()]).toEqual([['theirs-tool@theirs'], ['theirs']])
    const back = s.run('remove', '--undo', '--yes')
    expect(back.code, back.text).toBe(0)
    expect([s.installed().sort(), s.marketplaces().sort()]).toEqual([['ours-tool@ours', 'theirs-tool@theirs'], ['ours', 'theirs']])
    expect(s.settings().enabledPlugins['ours-tool@ours']).toBe(false)
  })

  it('a plugin that comes back in another version says both before the question', async () => {
    const s = withClaude()
    const w = await windowOf(s)
    await w.remove('plugin:theirs-tool@theirs')
    await w.remove('plugin:ours-tool@ours')
    const temps = () => readdirSync(tmpdir()).filter((n) => n.startsWith('sa-marketplace-'))
    const before = temps()
    expect(s.run('remove', '--undo', '--dry-run').text).toContain('Saiu na versão 1.0.0 e volta na 2.0.0, a que o marketplace tem agora.')
    // Without --yes and with nobody to answer, the versions show and nothing changes.
    const asked = s.run('remove', '--undo')
    expect([asked.code, asked.text]).toEqual([1, expect.stringContaining('volta na 2.0.0')])
    expect(s.run('remove', '--undo', 'theirs-tool', '--dry-run').text).toContain('Volta na mesma versão em que saiu: 1.0.0.')
    // The repository does not answer, and a record of before has no version.
    rmSync(join(s.root, 'ours'), { recursive: true, force: true })
    expect(s.run('remove', '--undo', '--dry-run').text).toContain('Saiu na versão 1.0.0 e não consegui saber qual o marketplace tem agora: pode voltar em outra.')
    const file = join(s.home, '.specialist-agent', 'removals.json')
    const record = json(file)
    for (const b of record.removals) for (const i of b.items) delete i.version
    write(file, record)
    expect(s.run('remove', '--undo', 'theirs-tool', '--dry-run').text).toContain('A versão que saiu não foi anotada e volta na 1.0.0')
    expect(s.installed()).toEqual([])
    expect(temps()).toEqual(before)
  })

  describe('rules', () => {
    /** A rule of mine and one with the name of a catalog's, in Claude Code and in the AGENTS.md of Codex, which has a text of the person. */
    function withRules(...names: string[]) {
      const s = setup()
      const codex = join(s.home, '.codex', 'AGENTS.md')
      write(codex, 'My own text.\r\n')
      for (const name of names) {
        write(join(s.project, `${name}.md`), 'Short answers.\n')
        const r = s.run('rules', 'install', `${name}.md`, '--ai', 'all', '--yes')
        expect(r.code, r.text).toBe(0)
      }
      const own = (rel: string) => rel.startsWith('home/.specialist-agent/')
      return { ...s, codex, files: () => snapshot(s.root, own) }
    }

    it('one removed in the terminal comes back in every AI, byte for byte', () => {
      const s = withRules('style')
      const before = s.files()
      const out = s.run('rules', 'remove', 'style', '--ai', 'all', '--yes')
      expect([out.code, out.text]).toEqual([0, expect.stringContaining('Para trazer de volta: specialist-agent remove --undo')])
      expect(s.files()).not.toEqual(before)
      const dry = s.run('remove', '--undo', '--dry-run')
      expect([dry.code, dry.text]).toEqual([0, expect.stringContaining('o arquivo volta a ser como era antes de a regra sair')])
      const back = s.run('remove', '--undo', 'style', '--yes')
      expect(back.code, back.text).toBe(0)
      expect(s.files()).toEqual(before)
      expect(json(join(s.home, '.specialist-agent', 'removals.json')).removals).toEqual([])
    })

    it('one removed in the window comes back from the terminal, next to what the person wrote since', async () => {
      const s = withRules('style')
      const w = await windowOf(s)
      const request = { do: 'remove', name: 'style', ais: ['claude', 'codex'], project: null }
      const { plan } = (await w.click('rulePlan', request)) as { plan: { mark: string } }
      expect(await w.click('ruleApply', request, plan.mark, false)).toMatchObject({ ok: true, failed: [] })
      write(s.codex, `${readFileSync(s.codex, 'utf8')}Written after.\n`)
      const back = s.run('remove', '--undo', '--yes')
      expect(back.code, back.text).toBe(0)
      expect(readFileSync(s.codex, 'utf8')).toMatch(/^My own text\.\r\nWritten after\.\n[^]*rule:style[^]*Short answers\./)
      expect(existsSync(join(s.home, '.claude', 'rules', 'style.md'))).toBe(true)
    })

    it("a project's rule goes back to the project, and one of the catalog obeys the policy and our review", () => {
      const item = json(CATALOG).items.find((i: { i: { t: string } }) => i.i.t === 'rulefile')
      const s = withRules(item.id)
      expect(s.run('rules', 'install', `${item.id}.md`, '--ai', 'cursor', '--project', '--yes').code).toBe(0)
      const before = s.files()
      expect(s.run('rules', 'remove', item.id, '--ai', 'cursor', '--project', '--yes').code).toBe(0)
      expect(s.run('remove', '--undo', '--yes').code).toBe(0)
      expect(s.files()).toEqual(before)

      expect(s.run('rules', 'remove', item.id, '--ai', 'claude', '--yes').code).toBe(0)
      const gone = s.files()
      const stays = (why: string) => {
        const r = s.run('remove', '--undo', '--yes')
        expect([r.code, r.text]).toEqual([1, expect.stringContaining(why)])
      }
      const policy = join(s.project, 'specialist-policy.json')
      write(policy, { version: 1, forbidden: { items: [item.id] } })
      stays('política')
      rmSync(policy)
      const catalog = json(CATALOG)
      catalog.updatedAt = new Date(Date.now() - 1000).toISOString()
      Object.assign(catalog.items.find((i: { id: string }) => i.id === item.id).security, { reviewed: { level: 'risk', blocked: true, by: 'Curation', at: '2026-12-01', note: 'Motivo do bloqueio.', noteEn: 'Reason of the block.' } })
      write(join(s.home, '.specialist-agent', 'catalog.json'), catalog)
      stays('bloqueado pela nossa revisão')
      expect(s.files()).toEqual(gone)
    })

    it('two that came in with a pack, in one file, come back as they were, one at a time or together', async () => {
      const s = setup()
      const catalog = json(CATALOG)
      catalog.updatedAt = new Date(Date.now() - 1000).toISOString()
      const [text, codex] = ['Short answers.\n', join(s.home, '.codex', 'AGENTS.md')]
      const items = catalog.items.filter((i: { i: { t: string } }) => i.i.t === 'rulefile').slice(0, 2)
      for (const i of items) i.i.sha256 = createHash('sha256').update(text).digest('hex')
      const ids: string[] = items.map((i: { id: string }) => i.id)
      write(join(s.home, '.specialist-agent', 'catalog.json'), catalog)
      write(codex, 'My own text.\r\n')
      const w = await windowOf(s, (url) => (items.some((i: { i: { file: string } }) => url.endsWith(i.i.file)) ? text : null))
      for (const ai of ['claude', 'codex']) {
        const plan = (await w.click('plan', ids, ai)) as { fingerprint: string; rules: { plan?: { targets: { file: string; action: string }[]; problems: unknown[] }; error?: string }[] }
        expect(plan.rules.map((r) => [r.error, r.plan?.problems, r.plan?.targets.map((t) => t.action)])).toEqual(ai === 'claude' ? [[undefined, [], ['create']], [undefined, [], ['create']]] : [[undefined, [], ['add']], [undefined, [], ['add']]])
        await w.done((await w.click('install', ids, true, plan.fingerprint, undefined, ai)) as Job)
      }
      const files = () => snapshot(s.root, (rel) => rel.startsWith('home/.specialist-agent/'))
      const before = files()
      expect([...readFileSync(codex, 'utf8').matchAll(/<!--[^\n]*?(rule-[\w-]+)/g)].map((m) => m[1])).toEqual([ids[0], ids[0], ids[1], ids[1]])
      const remove = async (name: string) => {
        const request = { do: 'remove', name, ais: ['claude', 'codex'], project: null }
        const { plan } = (await w.click('rulePlan', request)) as { plan: { mark: string } }
        expect(await w.click('ruleApply', request, plan.mark, false)).toMatchObject({ ok: true, failed: [] })
      }
      for (const id of ids) await remove(id)
      for (const id of [...ids].reverse()) expect(s.run('remove', '--undo', '--yes').text).toContain(`✓ ${id}: voltou para o`)
      expect(files()).toEqual(before)
      for (const id of ids) await remove(id)
      const both = s.run('remove', '--undo', ...[...ids].reverse(), '--yes')
      expect(both.code, both.text).toBe(0)
      expect(files()).toEqual(before)
    })

    it('one installed again, or whose copy is gone, stays out and nothing changes', () => {
      const s = withRules('style')
      expect(s.run('rules', 'remove', 'style', '--ai', 'claude', '--yes').code).toBe(0)
      expect(s.run('rules', 'install', 'style.md', '--ai', 'claude', '--yes').code).toBe(0)
      const before = s.files()
      const r = s.run('remove', '--undo', '--yes')
      expect([r.code, r.text]).toEqual([1, expect.stringContaining('style: a regra já está instalada')])
      rmSync(join(s.home, '.specialist-agent', 'removed'), { recursive: true })
      expect(s.run('remove', '--undo', 'style', '--yes').text).toContain('a cópia do arquivo de antes não existe mais')
      expect(s.files()).toEqual(before)
    })
  })
  it('what a window of an older version removed has no record, and the terminal says so', () => {
    const s = setup()
    // The older window moved the folder and wrote nothing about it.
    write(join(s.home, '.specialist-agent', 'trash', 'old-skill', 'SKILL.md'), skill('old-skill', 'Old.'))
    for (const args of [[], ['old-skill']]) {
      const r = s.run('remove', '--undo', ...args, '--yes')
      expect([r.code, r.text]).toEqual([1, expect.stringContaining('O que uma versão antiga da janela removeu não tem registro')])
    }
    expect(existsSync(join(s.home, '.specialist-agent', 'trash', 'old-skill', 'SKILL.md'))).toBe(true)
  })
})

describe('rollback of a plugin', { timeout: 200_000 }, () => {
  it('prints the page of the version and changes nothing', () => {
    const s = withClaude()
    write(join(s.home, '.specialist-agent', 'previous-versions.json'), { version: 1, ignored: {}, previous: { 'plugin:ours-tool@ours': [{ key: 'plugin:ours-tool@ours', itemId: null, name: 'ours-tool', source: 'plugin', version: '0.9.0', commit: null, npm: null, repo: 'acme/ours', at: '2026-12-01T00:00:00.000Z', code: '' }] } })
    const before = snapshot(join(s.home, '.claude'))
    const r = s.run('rollback', 'ours-tool', '--yes')
    expect([r.code, r.text]).toEqual([0, expect.stringContaining('Este tipo não volta sozinho')])
    expect(r.text).toContain('https://github.com/acme/ours/releases?q=0.9.0&expanded=true')
    expect(snapshot(join(s.home, '.claude'))).toEqual(before)
  })
})
