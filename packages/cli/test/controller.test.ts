// The controller in the terminal (context, library, profile) and in the MCP connector (find_skills, load_skill,
// activate_profile, --compact), over the specialist-context library with the manager's router and connector. Everything in
// a fake home folder: the real ~/.claude, ~/.cursor and ~/.codex are not touched.
import { describe, expect, it, vi } from 'vitest'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MANAGER_SERVER_ARGS, createContextController, managerRouterRule, managerRouterSkill, useManagerLanguage } from '@specialist-agent/core/node/context-controller'
import { snapshot, createFakeHome, write } from '../../core/test/fake-home.ts'
import { checkFlags, parseArgs, UsageError, COMMANDS } from '../src/args.ts'
import { AIS, AI_NAME, type Ai } from 'specialist-context'
import { library, routerLine } from '../src/commands/library.ts'
import { profile } from '../src/commands/profile.ts'
import { CLIENT_SUBSTRINGS, MCP_CLIENTS, aiOfClient, readAi } from '../src/context-controller.ts'
import { loadCliCatalog } from '../src/context.ts'
import { printHelp } from '../src/help.ts'
import { tempFolder } from './temp-folder.ts'
import { handleMessage } from '../src/mcp/server.ts'
import { createTools, toolList, prune, TOOLS } from '../src/mcp/tools.ts'
import type { Catalog } from '@specialist-agent/core/types'
import { asShown } from '@specialist-agent/core/test/as-shown'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
const { catalog } = loadCliCatalog()

// The terminal sets it in run(); the tests that call the controller directly set it here.
useManagerLanguage()

// The language of the terminal follows the system (src/lang.ts): fixed here, so the tests read the same everywhere.
process.env.SA_LANG = 'pt'

/** Runs the real terminal with the fake folder as the home folder and the fake project as the current folder. */
function run(fakeHome: ReturnType<typeof createFakeHome>, ...args: string[]) {
  const env = { ...process.env, NO_COLOR: '1', HOME: fakeHome.home, USERPROFILE: fakeHome.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', ENABLE_TOOL_SEARCH: '', SPECIALIST_CATALOG_URL: '' }
  const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd: fakeHome.project, timeout: 60000 })
  return { code: p.status, out: p.stdout, err: p.stderr }
}

/** `profile` with a yes to its question, which the spawned terminal cannot answer. */
async function confirmed(fakeHome: ReturnType<typeof createFakeHome>, args: string[], flags: Record<string, string | true> = {}) {
  const ctl = createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, catalog })
  const lines: string[] = []
  const log = vi.spyOn(console, 'log').mockImplementation((s = '') => void lines.push(String(s)))
  try {
    const code = await profile(ctl, args, flags, { policy: () => ({ sources: [] }) as never, asking: { confirm: async () => true, inWindow: async () => false } })
    return { code, out: lines.join('\n') }
  } finally {
    log.mockRestore()
  }
}

const json = (file: string) => JSON.parse(readFileSync(file, 'utf8'))

describe('arguments', () => {
  it('context, library and profile, and their flags', () => {
    expect(COMMANDS.context).toBe('context')
    expect(COMMANDS.library).toBe('library')
    expect(COMMANDS.profile).toBe('profile')
    expect(parseArgs(['profile', 'video', '--ai', 'cursor', '--dry-run']).flags).toEqual({ ai: 'cursor', dryRun: true })
    expect(parseArgs(['mcp', '--compact']).flags).toEqual({ compact: true })
    expect(() => checkFlags('mcp', { compact: true })).not.toThrow()
    expect(() => checkFlags('context', { restore: true })).toThrow(UsageError)
    expect(() => parseArgs(['context', '--ai'])).toThrow(/Falta o valor/)
  })

  it('--ai and the MCP client name become the right AI', () => {
    expect(readAi(undefined)).toBeUndefined()
    expect(readAi('Claude-Code')).toBe('claude')
    expect(readAi('all')).toBe('all')
    expect(() => readAi('chatgpt')).toThrow(/IA desconhecida/)
    expect(aiOfClient('claude-code')).toBe('claude')
    expect(aiOfClient('cursor-vscode')).toBe('cursor')
    expect(aiOfClient('codex-mcp-client')).toBe('codex')
    // Without initialize, or with another name, the client is unknown: it never becomes Claude Code by default (R5).
    expect(aiOfClient(undefined)).toBeNull()
    expect(aiOfClient('xyz')).toBeNull()
    expect(aiOfClient('')).toBeNull()
  })
})

describe('the AIs come from AIS (more-ais-and-manifest.md R3, R16, R17, R20)', { timeout: 60000 }, () => {
  const printed = (fn: () => void) => {
    const lines: string[] = []
    const spy = vi.spyOn(console, 'log').mockImplementation((...a: unknown[]) => void lines.push(a.map(String).join(' ')))
    try {
      fn()
    } finally {
      spy.mockRestore()
    }
    return lines.join('\n')
  }

  it('a chat AI and an id without an adapter are unknown in --ai, and the error cites every AI of AIS', () => {
    for (const name of ['chatgpt', 'claude-web', 'copilot']) {
      expect(() => readAi(name)).toThrow(UsageError)
      expect(() => readAi(name)).toThrow(new RegExp(`IA desconhecida: ${name}\\.`))
    }
    let message = ''
    try {
      readAi('chatgpt')
    } catch (err) {
      message = (err as Error).message
    }
    for (const ai of AIS) expect(message).toContain(ai)
    expect(message).toContain('all')
  })

  it('aiOfClient keeps claude-code, cursor-vscode and codex-mcp-client, in the table order', () => {
    expect(new Set(CLIENT_SUBSTRINGS.map(([, ai]) => ai))).toEqual(new Set(AIS))
    // Cursor sends cursor-vscode: it is checked before VS Code.
    expect(aiOfClient('Visual Studio Code')).toBe('vscode')
    expect(aiOfClient('gemini-cli-mcp-client')).toBe('gemini-cli')
    expect(aiOfClient('opencode')).toBe('opencode')
    expect(aiOfClient('claude-code')).toBe('claude')
    expect(aiOfClient('cursor-vscode')).toBe('cursor')
    expect(aiOfClient('codex-mcp-client')).toBe('codex')
    expect(aiOfClient('chatgpt')).toBeNull()
    for (const ai of AIS) expect(MCP_CLIENTS).toContain(AI_NAME[ai])
  })

  it('the help of context and library cites every AI of AIS', () => {
    const context = printed(() => printHelp('context'))
    const library = printed(() => printHelp('library'))
    for (const ai of AIS) {
      expect(context).toContain(AI_NAME[ai])
      expect(context).toContain(ai)
      expect(library).toContain(ai)
    }
  })

  it('context --ai chatgpt exits with 1; in an empty home, context names every AI and its folder; the profile tip cites every AI', () => {
    const root = tempFolder('sa-ais-')
    const empty = { home: join(root, 'home'), project: join(root, 'projeto') }
    mkdirSync(empty.home, { recursive: true })
    mkdirSync(empty.project, { recursive: true })
    const chat = run(empty as ReturnType<typeof createFakeHome>, 'context', '--ai', 'chatgpt')
    expect(chat.code).toBe(1)
    expect(chat.out + chat.err).toContain('IA desconhecida: chatgpt')
    const none = run(empty as ReturnType<typeof createFakeHome>, 'context')
    expect(none.code).toBe(0)
    for (const ai of AIS) expect(none.out).toContain(AI_NAME[ai])
    for (const folder of ['.claude', '.cursor', '.codex', '.gemini', '.copilot', 'devin', 'opencode']) expect(none.out).toContain(folder)
    const tip = run(empty as ReturnType<typeof createFakeHome>, 'profile')
    expect(tip.out).toContain(`--ai ${[...AIS, 'all'].join('|')}`)
  })
})

describe('MCP connector: compact mode', { timeout: 30000 }, () => {
  it('short tools/list: small descriptions and none for the parameters', async () => {
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }) })
    const normal: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, tools, 'v1')
    const short: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, tools, 'v1', { compact: true })
    expect(short.result.tools.map((t: any) => t.name)).toEqual(TOOLS.map((t) => t.name))
    for (const n of ['find_skills', 'load_skill', 'activate_profile']) expect(short.result.tools.map((t: any) => t.name)).toContain(n)
    const size = (x: unknown) => JSON.stringify(x).length
    expect(size(short.result.tools)).toBeLessThan(size(normal.result.tools) * 0.6)
    expect(JSON.stringify(short.result.tools)).not.toContain('"description":"Words to search')
    // The short field is ours only: it does not go to the client.
    expect(normal.result.tools.every((t: any) => Object.keys(t).sort().join() === 'description,inputSchema,name')).toBe(true)
    expect(toolList(true).find((t) => t.name === 'install_plan')!.description).toMatch(/advancedUse/)
  })

  it('tools/list keeps its ceiling, each tool once, with the rule that comes before a change (mcp-connector R23)', () => {
    const tokens = (compact: boolean) => Math.ceil(JSON.stringify(toolList(compact)).length / 4)
    expect(tokens(false)).toBeLessThanOrEqual(1375)
    expect(tokens(true)).toBeLessThanOrEqual(610)
    expect(new Set(TOOLS.map((t) => t.name)).size).toBe(TOOLS.length)
    for (const compact of [false, true]) {
      const text = (name: string) => toolList(compact).find((t) => t.name === name)!.description
      for (const name of ['activate_profile', 'restore_profile', 'recommend', 'context_status']) expect(text(name), name).toMatch(/Changes nothing/)
      for (const name of ['recommend', 'context_status']) expect(text(name), name).toMatch(/ask (the user )?first/)
      expect(text('install_plan')).toMatch(/Runs nothing.*advancedUse.*yes first/s)
      expect(text('open_in_app')).toMatch(/confirm/)
    }
    expect(JSON.stringify(toolList(true))).not.toMatch(/"(minimum|maximum|minItems|maxItems)":/)
  })

  it('a 3.2.0 tool name and an inherited name are not tools (english-names R28)', async () => {
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }) })
    for (const name of ['achar_skills', 'carregar_skill', 'ativar_perfil', 'constructor', '__proto__', 'toString']) {
      const r: any = await handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: {} } }, tools, 'v1')
      expect(r.error.code, name).toBe(-32602)
    }
  })

  it('short answer: no indentation, no nulls and no empty fields, but with the warnings', async () => {
    expect(prune({ a: null, b: '', c: [], d: {}, e: false, f: 0, tip: 'x', g: { h: null, i: 1 }, securityCheck: { x: 1 } })).toEqual({ e: false, f: 0, g: { i: 1 } })
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }) })
    const call = (compact: boolean) => handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_catalog', arguments: { query: 'roblox' } } }, tools, 'v1', { compact }) as Promise<any>
    const normal = (await call(false)).result.content[0].text
    const short = (await call(true)).result.content[0].text
    expect(short).not.toContain('\n')
    expect(short.length).toBeLessThan(normal.length)
    expect(JSON.parse(short).items[0].id).toBe(JSON.parse(normal).items[0].id)
    const advanced = catalog.items.find((m) => m.advanced)!
    const plan = JSON.parse(((await handleMessage({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'install_plan', arguments: { ids: [advanced.id] } } }, tools, 'v1', { compact: true })) as any).result.content[0].text)
    expect(plan.advancedUse.mustShowUser).toMatch(/explicit yes/)
  })
})

describe('MCP connector: find, load and activate a profile', { timeout: 30000 }, () => {
  it('the AI comes from initialize; find_skills finds in the library and load_skill returns the instructions', async () => {
    const fakeHome = createFakeHome()
    const ctl = createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, os: 'linux', catalog })
    ctl.store(['remotion-video', 'vid@mkt', 'game-designer', 'postgres'], { ai: 'claude' })
    ctl.store(['cursor-web'], { ai: 'cursor' })
    let ai: Ai | null = null
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), controller: () => ctl, ai: () => ai })
    const options = { compact: true, client: (n: string | undefined) => (ai = aiOfClient(n)) }
    const call = async (name: string, args: Record<string, unknown>) => JSON.parse(((await handleMessage({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name, arguments: args } }, tools, 'v1', options)) as any).result.content[0].text)

    // Before initialize the client is unknown: nothing changes and the response lists the supported clients.
    const photo = () => snapshot(fakeHome.root, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
    const before = photo()
    const noInit = { activate: await call('activate_profile', { name: 'video' }), find: await call('find_skills', { task: 'video with captions' }), load: await call('load_skill', { id: 'claude:skill:remotion-video' }) }
    expect(noInit.activate.error).toMatch(/claude-code.*cursor.*codex/)
    // In compact mode the empty list is pruned; without it, items: [] and the notice come out.
    expect(await tools.find_skills!({ task: 'video with captions' })).toMatchObject({ items: [], notice: expect.stringMatching(/claude-code.*cursor.*codex/) })
    expect(noInit.find.notice).toMatch(/claude-code.*cursor.*codex/)
    expect(noInit.load.error).toMatch(/claude-code.*cursor.*codex/)
    expect(photo()).toEqual(before)
    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'xyz' } } }, tools, 'v1', options)
    expect((await call('activate_profile', { name: 'video' })).error).toMatch(/claude-code/)
    expect((await call('find_skills', { task: 'video' })).notice).toMatch(/cursor/)
    expect(photo()).toEqual(before)

    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-code' } } }, tools, 'v1', options)
    const found = await call('find_skills', { task: 'video with captions' })
    expect(found.items.map((i: any) => i.id)).toEqual(expect.arrayContaining(['claude:skill:remotion-video', 'claude:skill:vid:subtitles']))
    expect(found.items.find((i: any) => i.id === 'claude:skill:remotion-video')).toMatchObject({ name: 'remotion-video', kind: 'skill' })
    for (const i of found.items) expect(Object.keys(i).filter((k) => !['id', 'kind', 'name', 'summary'].includes(k))).toEqual([])
    expect(found.profile).toBe('video')
    expect(found.tip).toBeUndefined()
    const skill = await call('load_skill', { id: 'claude:skill:remotion-video' })
    expect(skill).toMatchObject({ id: 'claude:skill:remotion-video', name: 'remotion-video', kind: 'skill' })
    expect(skill.instructions).toMatch(/Instruções de remotion-video/)
    expect(skill.files).toEqual(['rules/timing.md'])
    expect(skill.folder).toBe(join(fakeHome.home, '.specialist-agent', 'library', 'claude', 'skill', 'remotion-video'))
    // The replies are the library's, with its keys and tool names, which are the connector's own.
    const agent = await call('load_skill', { id: 'claude:agent:game-designer' })
    expect(agent).toMatchObject({ kind: 'agent', instructions: 'You design games.' })
    expect(agent.note).toBeTruthy()
    const server = await call('load_skill', { id: 'claude:mcp:postgres' })
    expect(server).toMatchObject({ kind: 'mcp', howToEnable: 'specialist-agent library return claude:mcp:postgres (vale na próxima sessão)' })
    expect(server.enabled).toBe(false)
    const plugin = await call('load_skill', { id: 'claude:plugin:vid@mkt' })
    expect(plugin.parts).toEqual(expect.arrayContaining([{ id: 'claude:agent:vid:editor', name: 'vid:editor', kind: 'agent' }]))
    const missing = await call('load_skill', { id: 'nada' })
    expect(missing.error).toBe('Não achei "nada". Use find_skills primeiro.')
    for (const reply of [found, skill, agent, server, plugin, missing]) expect(JSON.stringify(reply)).not.toMatch(/achar_skills|carregar_skill|ativar_perfil|specialist-context/)
    expect((await call('load_skill', {})).error).toBeTruthy()
    expect((await call('find_skills', { task: '' })).error).toBeTruthy()

    // Cursor asks: it sees its own library.
    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'cursor-vscode' } } }, tools, 'v1', options)
    expect((await call('find_skills', { task: 'tailwind landing page' })).items[0].id).toBe('cursor:skill:cursor-web')
    // The command is for the AI that asked, not for the terminal's default one.
    expect((await call('activate_profile', { name: 'web' })).command).toBe('specialist-agent profile web --ai cursor')

    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'claude-code' } } }, tools, 'v1', options)
    // The connector never changes the disk: it returns what the profile would enable and stash, and the command the user runs (R4).
    const beforeProfile = photo()
    const profile = await call('activate_profile', { name: 'video' })
    expect(profile.profile).toBe('video')
    expect(profile.enabled).toContain('claude:skill:remotion-video')
    expect(profile.stored).toBeGreaterThan(0)
    expect(profile.savings).toBeDefined()
    expect(profile.command).toBe('specialist-agent profile video --ai claude')
    expect(profile.confirmed).toBeUndefined()
    // "confirmed: true" does not exist: the AI does not confirm for them.
    const tried = await call('activate_profile', { name: 'video', confirmed: true })
    expect(tried.command).toBe('specialist-agent profile video --ai claude')
    expect(photo()).toEqual(beforeProfile)
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'remotion-video', 'SKILL.md'))).toBe(false)
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'))).toBe(true)
    expect(ctl.library.read().profiles).toEqual({})
    expect((await call('activate_profile', { name: 'nao-existe' })).error).toMatch(/Perfil desconhecido/)
  })
})

describe('MCP connector: recommend (advisor)', { timeout: 30000 }, () => {
  const setup = (client: Ai | null = 'claude') => {
    const fakeHome = createFakeHome()
    const ctl = createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, os: 'linux', catalog })
    ctl.pin(['caveman'])
    ctl.store(['remotion-video', 'vid@mkt'], { ai: 'claude' })
    const asked: string[][] = []
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), controller: () => ctl, ai: () => client, request: async (ids) => (asked.push(ids), true) })
    return { fakeHome, ctl, tools, asked }
  }

  it('suggests what to turn on, stash and install, with the reason, the weight and the commands, and changes nothing', async () => {
    const { fakeHome, ctl, tools, asked } = setup()
    const before = snapshot(fakeHome.root)
    const r: any = await tools.recommend!({ task: 'edit a video with captions' })
    expect(r.profile.id).toBe('video')
    expect(r.turnOn.items.map((i: any) => i.id)).toEqual(expect.arrayContaining(['claude:skill:remotion-video', 'claude:plugin:vid@mkt']))
    const stashed = r.stash.items.map((i: any) => i.name)
    expect(stashed).toContain('frontend-ui')
    // Pinned, a plugin with hooks and what the task needs are never offered to stash.
    for (const name of ['caveman', 'hooky@mkt', 'remotion-video', 'vid@mkt']) expect(stashed).not.toContain(name)
    for (const list of [r.turnOn, r.stash]) {
      expect(list.command).toMatch(/^specialist-agent library (return|store) .+ --ai claude$/)
      for (const i of list.items) {
        expect(list.command).toContain(i.id)
        expect(list.undo).toContain(i.id)
        expect(i.reason).toMatch(/profile/)
        expect(typeof i.tokens).toBe('number')
      }
    }
    expect(r.tokensNow).toBeGreaterThan(0)
    expect(r.notice).toMatch(/Nothing was changed.*ask/i)
    expect(snapshot(fakeHome.root)).toEqual(before)
    expect(asked).toEqual([])
    // The two commands do what they say, and the undo takes it back.
    const ids = r.stash.items.map((i: any) => i.id)
    ctl.store(ids, { ai: 'claude' })
    expect(ctl.items('claude').filter((i) => ids.includes(i.id)).every((i) => i.inLibrary)).toBe(true)
    asShown(ctl).unstore(ids, { ai: 'claude' })
    expect(ctl.items('claude').filter((i) => ids.includes(i.id)).every((i) => !i.inLibrary)).toBe(true)
  })

  it('installs come from the catalog: matching the task, for this AI, never blocked, at risk, advanced or already installed', async () => {
    const { tools } = setup()
    const r: any = await tools.recommend!({ task: 'edit a video with captions' })
    expect(r.install.length).toBeGreaterThan(0)
    expect(r.install.length).toBeLessThanOrEqual(5)
    for (const i of r.install) {
      const m = catalog.items.find((x) => x.id === i.id)!
      expect(m.advanced ?? false, i.id).toBeFalsy()
      expect(i.security, i.id).not.toBe('risk')
      expect(i.securityLabel, i.id).not.toBe('blocked')
      expect(i.reason).toMatch(/^Matches the task \(.*(video|captions|edit)/i)
    }
    const codex: any = await setup('codex').tools.recommend!({ task: 'edit a video with captions' })
    for (const i of codex.install ?? []) expect(['plugin', 'mod'], i.id).not.toContain(i.kind)
    expect(r.notice).toContain('open_in_app')
    expect(codex.notice).toContain('npx specialist-agent install <ids> --ai codex')
  })

  it('without a task, the package.json of the open project picks the profile; a tie or no signal asks the user (advisor R9)', async () => {
    const { fakeHome, tools } = setup()
    const pkg = join(fakeHome.project, 'package.json')
    write(pkg, { dependencies: { remotion: '4', zod: '3' }, devDependencies: { '@remotion/cli': '4' } })
    const before = snapshot(fakeHome.root)
    const video: any = await tools.recommend!({})
    expect(video).toMatchObject({ profile: { id: 'video' }, project: { dependencies: ['remotion', '@remotion/cli'], tie: [] }, install: [] })
    expect(video.turnOn.items.map((i: any) => i.id)).toContain('claude:skill:remotion-video')
    expect(snapshot(fakeHome.root)).toEqual(before)
    write(pkg, { dependencies: { remotion: '4', '@remotion/cli': '4', react: '19', 'react-dom': '19' } })
    const tie: any = await tools.recommend!({ task: ' ' })
    expect(tie).toMatchObject({ profile: null, turnOn: null, stash: null, notice: expect.stringMatching(/more than one profile/) })
    expect(tie.project.tie.map((p: any) => p.id).sort()).toEqual(['video', 'web'])
    write(pkg, '{ broken')
    expect(await tools.recommend!({})).toMatchObject({ profile: null, turnOn: null, stash: null, install: [], notice: expect.stringMatching(/no signal/) })
  })

  it('no signal suggests nothing; an unknown client is an error', async () => {
    const { tools } = setup()
    expect(await tools.recommend!({ task: 'xyzzy' })).toMatchObject({ profile: null, turnOn: null, stash: null, install: [], notice: expect.stringMatching(/Nothing to change/) })
    expect(await setup(null).tools.recommend!({ task: 'video' })).toMatchObject({ error: expect.stringMatching(/claude-code.*cursor.*codex/) })
  })
})

describe('MCP connector: context_status (context-budget.md)', { timeout: 30000 }, () => {
  const setup = (client: 'claude' | 'cursor' | 'codex' | null = 'claude', env: Record<string, string> = {}) => {
    const fakeHome = createFakeHome()
    const ctl = createContextController({ home: fakeHome.home, project: fakeHome.project, env, os: 'linux', catalog })
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), controller: () => ctl, ai: () => client, policy: () => [] })
    return { fakeHome, ctl, tools }
  }

  it('shows the total and the ceiling, proposes what to stash above it, and changes nothing; the commands do what they say', async () => {
    const { fakeHome, ctl, tools } = setup()
    ctl.pin(['caveman'])
    const within: any = await tools.context_status!({})
    expect(within).toMatchObject({ ai: 'claude', budget: { tokens: 10_000, source: 'default' }, proposal: null, profile: null, beforeProfile: null, usageDays: null })
    expect(within.total).toBe(ctl.context(['claude'])[0]!.total)
    ctl.setBudget('claude', 20)
    const before = snapshot(fakeHome.root)
    const over: any = await tools.context_status!({})
    expect(snapshot(fakeHome.root)).toEqual(before)
    expect(over.budget).toEqual({ tokens: 20, source: 'profiles' })
    const names = over.proposal.items.map((i: any) => i.name)
    expect(names).toContain('frontend-ui')
    for (const name of ['caveman', 'hooky@mkt', 'proj-skill', 'specialist-agent']) expect(names).not.toContain(name)
    expect(over.notice).toMatch(/Nothing was changed.*no usage data/)
    expect(over.proposal.command).toMatch(/^specialist-agent library store .+ --ai claude$/)
    const ids = over.proposal.items.map((i: any) => i.id)
    ctl.store(ids, { ai: 'claude' })
    const after = ctl.context(['claude'])[0]!
    expect(after.items.filter((i) => ids.includes(i.id)).every((i) => i.inLibrary)).toBe(true)
  })

  it('restore_profile previews going back, with the command, and the total before the profile agrees', async () => {
    const { fakeHome, ctl, tools } = setup()
    const start = ctl.context(['claude'])[0]!.total
    expect(await tools.restore_profile!({})).toMatchObject({ active: false })
    asShown(ctl).applyProfile('video', 'claude')
    const before = snapshot(fakeHome.root)
    const r: any = await tools.restore_profile!({})
    expect(r).toMatchObject({ active: true, profile: 'video', command: 'specialist-agent profile --restore --ai claude' })
    expect(r.enabled).toContain('claude:skill:frontend-ui')
    const status: any = await tools.context_status!({})
    expect(status.profile).toBe('video')
    expect(status.beforeProfile).toBe(status.total - r.savings)
    expect(snapshot(fakeHome.root)).toEqual(before)
    asShown(ctl).restore('claude')
    // The router stays, and it is the only thing more than before.
    const { total, items } = ctl.context(['claude'])[0]!
    expect(total).toBe(status.beforeProfile)
    expect(total - items.filter((i) => i.name === 'specialist-router' || i.name === 'specialist-agent').reduce((n, i) => n + i.tokens, 0)).toBe(start)
  })

  it('tool search off is said; an unknown client is an error', async () => {
    expect(await setup('claude', { ENABLE_TOOL_SEARCH: 'false' }).tools.context_status!({})).toMatchObject({ toolSearch: expect.stringMatching(/^ENABLE_TOOL_SEARCH=false/) })
    expect((await setup().tools.context_status!({}) as any).toolSearch).toBeNull()
    const { tools } = setup(null)
    expect(await tools.context_status!({})).toMatchObject({ error: expect.stringMatching(/claude-code.*cursor.*codex/) })
  })
})

describe("the manager's router and connector over the library", { timeout: 30000 }, () => {
  const routerFile = (home: string, ...where: string[]) => join(home, ...where, 'specialist-router', 'SKILL.md')

  it('storing writes the specialist-router router and the specialist-agent connector, never the library ones', () => {
    const fakeHome = createFakeHome()
    const ctl = createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, os: 'linux', catalog: null })
    const [r] = ctl.store(['frontend-ui'], { ai: 'claude' })
    expect(r!.errors).toEqual([])
    expect(r!.router).toEqual([routerFile(fakeHome.home, '.claude', 'skills'), 'specialist-agent (MCP)'])
    expect(readFileSync(routerFile(fakeHome.home, '.claude', 'skills'), 'utf8')).toBe(managerRouterSkill())
    expect(json(join(fakeHome.home, '.claude.json')).mcpServers['specialist-agent']).toEqual({ type: 'stdio', command: 'npx', args: ['-y', 'specialist-agent', 'mcp', '--compact'] })
    expect(MANAGER_SERVER_ARGS).toEqual(['-y', 'specialist-agent', 'mcp', '--compact'])

    const [c] = ctl.store(['blender'], { ai: 'codex' })
    expect(c!.router).toEqual([routerFile(fakeHome.home, '.agents', 'skills'), 'specialist-agent (MCP)'])
    expect(readFileSync(join(fakeHome.home, '.codex', 'config.toml'), 'utf8')).toContain('\n[mcp_servers.specialist-agent]\ncommand = "npx"\nargs = ["-y", "specialist-agent", "mcp", "--compact"]\n')
    // Cursor reads ~/.agents/skills: it gets only the connector.
    const [u] = ctl.store(['cursor-web'], { ai: 'cursor' })
    expect(u!.router).toEqual(['specialist-agent (MCP)'])
    expect(json(join(fakeHome.home, '.cursor', 'mcp.json')).mcpServers['specialist-agent']).toEqual({ command: 'npx', args: ['-y', 'specialist-agent', 'mcp', '--compact'] })

    const all = snapshot(fakeHome.home)
    expect(Object.keys(all).some((rel) => rel.includes('specialist-context'))).toBe(false)
    expect(Object.values(all).some((text) => text.includes('specialist-context'))).toBe(false)
    // The router names the English tools only.
    expect(managerRouterSkill()).toMatch(/find_skills[\s\S]*load_skill[\s\S]*activate_profile/)
    expect(Object.values(all).some((text) => /achar_skills|carregar_skill|ativar_perfil/.test(text))).toBe(false)
    // The router and the connector are the manager's: they never go to the library.
    expect(() => ctl.store(['specialist-router'], { ai: 'claude' })).toThrow(/Não achei/)
    expect(ctl.items('claude').find((i) => i.kind === 'mcp' && i.name === 'specialist-agent')!.manageable).toBe(false)
    // Measuring never starts the manager's own connector.
    expect(ctl.adapters.claude.servers().map((s) => s.name)).toEqual(['playwright', 'postgres'])

    // Returning the last item leaves both where they are.
    const [back] = asShown(ctl).unstore(['frontend-ui'], { ai: 'claude' })
    expect([back!.enable.map((i) => i.name), back!.router]).toEqual([['frontend-ui'], []])
    expect(readFileSync(routerFile(fakeHome.home, '.claude', 'skills'), 'utf8')).toBe(managerRouterSkill())
    expect(json(join(fakeHome.home, '.claude.json')).mcpServers['specialist-agent']).toMatchObject({ command: 'npx' })
  })

  it('"router": false in profiles.json: none is created, what was created leaves at the next change, and what the person changed stays and is told', async () => {
    const fakeHome = createFakeHome()
    const ctl = createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, os: 'linux', catalog: null })
    const router = routerFile(fakeHome.home, '.claude', 'skills')
    const connector = join(fakeHome.home, '.claude.json')
    ctl.store(['frontend-ui'], { ai: 'claude' })
    writeFileSync(router, 'mine now')
    write(join(fakeHome.home, '.specialist-agent', 'profiles.json'), { version: 1, router: false })
    const [r] = asShown(ctl).unstore(['frontend-ui'], { ai: 'claude' })
    expect(r!.router).toEqual([`- ${connector} (mcpServers.specialist-agent)`, `= ${router}`])
    expect(readFileSync(router, 'utf8')).toBe('mine now')
    expect(json(connector).mcpServers['specialist-agent']).toBeUndefined()
    expect(ctl.store(['cursor-web'], { ai: 'cursor' })[0]!.router).toEqual([])
    expect(json(join(fakeHome.home, '.cursor', 'mcp.json')).mcpServers['specialist-agent']).toBeUndefined()

    const lines = r!.router.map(routerLine)
    expect(lines[0]).toMatch(/^(tirei|removed) .*mcpServers\.specialist-agent/)
    expect(lines[1]).toMatch(/SKILL\.md (foi mudado por você e ficou no lugar|was changed by you and stayed in place)$/)
    const said: string[] = []
    const spy = vi.spyOn(console, 'log').mockImplementation((x = '') => void said.push(String(x)))
    try {
      expect(await library(ctl, ['router'], {})).toBe(0)
    } finally {
      spy.mockRestore()
    }
    expect(said.join('\n')).toMatch(/profiles\.json (tem|has) "router": false/)
    expect(existsSync(routerFile(fakeHome.home, '.cursor', 'skills'))).toBe(false)
  })

  it('Cursor with --project gets the .mdc rule; on Windows the connector runs through cmd /c and an npx one is updated', () => {
    const fakeHome = createFakeHome()
    const linux = createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, os: 'linux', catalog: null })
    expect(linux.ensureRouter('cursor', { project: true })).toEqual([join(fakeHome.project, '.cursor', 'rules', 'specialist-router.mdc'), 'specialist-agent (MCP)'])
    expect(readFileSync(join(fakeHome.project, '.cursor', 'rules', 'specialist-router.mdc'), 'utf8')).toBe(managerRouterRule())
    const win = createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, os: 'win', catalog: null })
    expect(win.ensureRouter('cursor', { project: true })).toEqual(['specialist-agent (MCP, cmd /c npx)'])
    expect(json(join(fakeHome.home, '.cursor', 'mcp.json')).mcpServers['specialist-agent']).toEqual({ command: 'cmd', args: ['/c', 'npx', '-y', 'specialist-agent', 'mcp', '--compact'] })
    expect(win.ensureRouter('claude')).toEqual([routerFile(fakeHome.home, '.claude', 'skills'), 'specialist-agent (MCP)'])
    expect(json(join(fakeHome.home, '.claude.json')).mcpServers['specialist-agent']).toEqual({ type: 'stdio', command: 'cmd', args: ['/c', 'npx', '-y', 'specialist-agent', 'mcp', '--compact'] })
  })

  it('a connector the user already has (an enabled plugin, an inline Codex table) is not registered again', () => {
    const fakeHome = createFakeHome()
    write(join(fakeHome.home, '.claude', 'plugins', 'installed_plugins.json'), { version: 2, plugins: { 'specialist-agent@howlks': [{ scope: 'user', installPath: join(fakeHome.cache, 'sa'), version: '3.2.0' }] } })
    write(join(fakeHome.cache, 'sa', '.claude-plugin', 'plugin.json'), { name: 'specialist-agent' })
    write(join(fakeHome.home, '.codex', 'config.toml'), 'model = "gpt-5"\n\n[mcp_servers]\nspecialist-agent = { command = "npx", args = ["-y", "specialist-agent", "mcp", "--compact"] }\n')
    const ctl = createContextController({ home: fakeHome.home, project: null, env: {}, os: 'linux', catalog: null })
    expect(ctl.ensureRouter('claude')).toEqual([routerFile(fakeHome.home, '.claude', 'skills')])
    expect(json(join(fakeHome.home, '.claude.json')).mcpServers['specialist-agent']).toBeUndefined()
    expect(ctl.ensureRouter('codex')).toEqual([routerFile(fakeHome.home, '.agents', 'skills')])
    expect(readFileSync(join(fakeHome.home, '.codex', 'config.toml'), 'utf8')).not.toContain('[mcp_servers.specialist-agent]')
  })

  it('a connector with variables is registered with them in Cursor and Codex, and an existing one is left alone', () => {
    const fakeHome = createFakeHome()
    const ctl = createContextController({ home: fakeHome.home, project: null, env: {}, os: 'linux', catalog: null })
    const config = { command: 'npx', args: ['-y', 'x@1.2.3'], env: { A_AUTOINSTALL: '0', A_AUTOUPDATE: '0' } }
    expect(ctl.register('cursor', 'x', config).status).toBe('created')
    expect(json(join(fakeHome.home, '.cursor', 'mcp.json')).mcpServers.x).toEqual(config)
    expect(ctl.register('codex', 'x', config).status).toBe('created')
    expect(ctl.adapters.codex.servers().find((s) => s.name === 'x')).toMatchObject({ config })
    // Installing again does not add a variable to a connector that is already there: the item's page says to remove it first.
    expect(ctl.register('cursor', 'x', { ...config, env: { ...config.env, B: '0' } }).status).toBe('exists')
    expect(json(join(fakeHome.home, '.cursor', 'mcp.json')).mcpServers.x).toEqual(config)
  })

  it("Cursor reads Claude Code's router: it keeps it when Claude Code's library empties, and gets no second one", () => {
    const fakeHome = createFakeHome()
    const ctl = createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, os: 'linux', catalog: null })
    ctl.store(['frontend-ui'], { ai: 'claude' })
    expect(ctl.store(['cursor-web'], { ai: 'cursor' })[0]!.router).toEqual(['specialist-agent (MCP)'])
    asShown(ctl).unstore(['frontend-ui'], { ai: 'claude' })
    expect(readFileSync(routerFile(fakeHome.home, '.claude', 'skills'), 'utf8')).toBe(managerRouterSkill())
    expect(existsSync(routerFile(fakeHome.home, '.cursor', 'skills'))).toBe(false)
  })

  it("the plugin stands in for the connector only where Claude Code loads it: not from another project's scope, not when this project turns it off", () => {
    const withPlugin = (entry: object, settings?: object) => {
      const fakeHome = createFakeHome()
      write(join(fakeHome.home, '.claude', 'plugins', 'installed_plugins.json'), { version: 2, plugins: { 'specialist-agent@howlks': [{ installPath: join(fakeHome.cache, 'sa'), version: '3.2.0', ...entry }] } })
      write(join(fakeHome.cache, 'sa', '.claude-plugin', 'plugin.json'), { name: 'specialist-agent' })
      if (settings) write(join(fakeHome.project, '.claude', 'settings.json'), settings)
      return createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, os: 'linux', catalog: null }).ensureRouter('claude')
    }
    expect(withPlugin({ scope: 'project', projectPath: join(tmpdir(), 'another-project') })).toContain('specialist-agent (MCP)')
    expect(withPlugin({ scope: 'user' }, { enabledPlugins: { 'specialist-agent@howlks': false } })).toContain('specialist-agent (MCP)')
    expect(withPlugin({ scope: 'user' })).not.toContain('specialist-agent (MCP)')
  })

  it('context recommends --compact when the manager connector runs without it', () => {
    const fakeHome = createFakeHome()
    write(join(fakeHome.home, '.claude.json'), { mcpServers: { 'specialist-agent': { type: 'stdio', command: 'npx', args: ['-y', 'specialist-agent', 'mcp'] } } })
    const ctl = createContextController({ home: fakeHome.home, project: null, env: {}, os: 'linux', catalog: null })
    const texts = ctl.recommendations(ctl.context(['claude'])).map((r) => r.text)
    expect(texts).toContain('O conector do Specialist Agent roda sem --compact: as respostas dele saem mais longas.')
    write(join(fakeHome.home, '.claude.json'), { mcpServers: { 'specialist-agent': { type: 'stdio', command: 'npx', args: ['-y', 'specialist-agent', 'mcp', '--compact'] } } })
    expect(ctl.recommendations(ctl.context(['claude'])).map((r) => r.text).join()).not.toMatch(/--compact/)
    // The Portuguese --compacto is no longer a flag (english-names.md R27): it counts as no --compact.
    write(join(fakeHome.home, '.claude.json'), { mcpServers: { 'specialist-agent': { type: 'stdio', command: 'npx', args: ['-y', 'specialist-agent', 'mcp', '--compacto'] } } })
    expect(ctl.recommendations(ctl.context(['claude'])).map((r) => r.text)).toContain('O conector do Specialist Agent roda sem --compact: as respostas dele saem mais longas.')
  })
})

describe('terminal: context, library and profile', { timeout: 120000 }, () => {
  it('context shows a table per AI, the total and where to save', () => {
    const fakeHome = createFakeHome()
    const r = run(fakeHome, 'context')
    expect(r.code).toBe(0)
    for (const t of ['Claude Code', 'Cursor', 'Codex', 'Sempre carregado', 'remotion-video', 'Para gastar menos', 'library store cursor:mcp:figma']) expect(r.out).toContain(t)
    const only = run(fakeHome, 'context', '--ai', 'codex')
    expect(only.out).toContain('Codex')
    expect(only.out).not.toContain('Cursor  ')
    expect(run(fakeHome, 'context', 'x').code).toBe(1)
  })

  it('profile enables and disables, and --restore leaves everything as before, but for the router, which stays', async () => {
    const fakeHome = createFakeHome()
    const photo = () => snapshot(fakeHome.root, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
    const before = photo()
    const yes = run(fakeHome, 'profile', 'video', '--dry-run')
    expect(yes.out).toMatch(/simulação/)
    expect(photo()).toEqual(before)
    // Nobody to ask: the real terminal exits with 1 and changes nothing.
    expect(run(fakeHome, 'profile', 'video')).toMatchObject({ code: 1, out: expect.stringContaining('Nada mudou') })
    expect(photo()).toEqual(before)
    const p = await confirmed(fakeHome, ['video'])
    expect(p.code).toBe(0)
    expect(p.out).toMatch(/Guarda \(\d+\)/)
    expect(p.out).toContain('roteador: specialist-agent (MCP)')
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'frontend-ui'))).toBe(false)
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'specialist-router', 'SKILL.md'))).toBe(true)
    expect(run(fakeHome, 'library').out).toContain('claude:skill:frontend-ui')
    expect(run(fakeHome, 'context', '--ai', 'claude').out).toContain('perfil: video')
    expect(run(fakeHome, 'profile').out).toMatch(/ativo Claude Code: video/)
    const rollback = await confirmed(fakeHome, [], { restore: true })
    expect(rollback.out).toContain('O que os perfis guardaram voltou ao lugar')
    const { 'home/.claude/skills/specialist-router/SKILL.md': router, 'home/.claude.json': servers, ...rest } = photo()
    const { 'home/.claude.json': serversBefore, ...restBefore } = before
    expect(rest).toEqual(restBefore)
    expect(router).toBe(managerRouterSkill())
    const { 'specialist-agent': _, ...own } = JSON.parse(servers!).mcpServers
    expect({ ...JSON.parse(servers!), mcpServers: own }).toEqual(JSON.parse(serversBefore!))
    expect(run(fakeHome, 'profile', 'xyz').code).toBe(1)
  })

  it('profile <id> --explain prints the five parts in order and changes nothing (item-guide R19 to R21)', () => {
    const fakeHome = createFakeHome()
    expect(run(fakeHome, 'library', 'store', 'remotion-video', '--ai', 'claude').code).toBe(0)
    const photo = () => snapshot(fakeHome.root)
    const before = photo()
    const r = run(fakeHome, 'profile', 'video', '--explain')
    expect(r.code, r.err).toBe(0)
    const at = ['O que é', 'Como funciona', 'O que muda', 'Arquivos e pastas que mudam', 'Segurança do que ele liga'].map((p) => r.out.indexOf(p))
    expect(at.every((n) => n >= 0)).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    expect(r.out).toMatch(/Liga \(1\): remotion-video/)
    expect(r.out).toContain('profile --restore')
    expect(r.out).toMatch(/~[\\/]\.specialist-agent[\\/]library/)
    expect(r.out).toMatch(/Analisado \d+ · Código não lido \d+ · Revise antes \d+ · Risco \d+ · Sem selo \d+/)
    expect(r.out).not.toMatch(/\bsegur[oa]\b|\bsafe\b|\bsecure\b/i)
    // It only reads: also without --dry-run, the fake home stays the same.
    expect(photo()).toEqual(before)
    for (const bad of [['video', '--explain', '--restore'], ['--explain'], ['pin', 'caveman', '--explain'], ['video', 'web', '--explain'], ['xyz', '--explain']]) expect(run(fakeHome, 'profile', ...bad).code, bad.join(' ')).toBe(1)
    expect(photo()).toEqual(before)
  })

  it('profile --explain without a catalog: every item is "Sem selo" and the other parts come out the same (item-guide R21)', async () => {
    const fakeHome = createFakeHome()
    const ctl = createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, os: 'linux', catalog: null })
    ctl.store(['remotion-video'], { ai: 'claude' })
    const lines: string[] = []
    const log = vi.spyOn(console, 'log').mockImplementation((x: unknown = '') => void lines.push(String(x)))
    try {
      expect(await profile(ctl, ['video'], { explain: true, ai: 'claude' })).toBe(0)
    } finally {
      log.mockRestore()
    }
    const out = lines.join('\n')
    for (const p of ['O que é', 'Como funciona', 'O que muda', 'Arquivos e pastas que mudam']) expect(out).toContain(p)
    expect(out).toContain('Analisado 0 · Código não lido 0 · Revise antes 0 · Risco 0 · Sem selo 1')
    expect(out).toContain('O catálogo não carregou')
  })

  it('profile --explain: code nobody read is not "Analisado", also next to a warning (item-guide R20)', async () => {
    const item = (id: string, security: object) => ({ id, name: id, repo: 'dono/' + id, kind: 'skill', env: ['ccpc'], cats: ['video'], gh: { stars: 1000 }, i: { t: 'cmd', c: ['npx -y skills@1.9.1 add dono/' + id] }, security })
    const explain = async (security: object) => {
      const fakeHome = createFakeHome()
      const catalog = { version: 1, starThreshold: 500, categories: { video: 'Vídeo' }, kinds: { skill: 'Skill' }, environments: {}, prerequisites: {}, packs: [], items: [item('remotion-video', security)] } as unknown as Catalog
      const ctl = createContextController({ home: fakeHome.home, project: fakeHome.project, env: {}, os: 'linux', catalog })
      ctl.store(['remotion-video'], { ai: 'claude' })
      const lines: string[] = []
      const log = vi.spyOn(console, 'log').mockImplementation((x: unknown = '') => void lines.push(String(x)))
      try {
        expect(await profile(ctl, ['video'], { explain: true, ai: 'claude' })).toBe(0)
      } finally {
        log.mockRestore()
      }
      return lines.join('\n')
    }
    expect(await explain({ level: 'ok', reading: { coverage: 'full' } })).toContain('Analisado 1 · Código não lido 0 · Revise antes 0 · Risco 0 · Sem selo 0')
    expect(await explain({ level: 'ok', reading: { coverage: 'none' } })).toContain('Analisado 0 · Código não lido 1 · Revise antes 0 · Risco 0 · Sem selo 0')
    const warned = await explain({ level: 'warning', reading: { coverage: 'none' } })
    expect(warned).toContain('Analisado 0 · Código não lido 0 · Revise antes 1 · Risco 0 · Sem selo 0')
    expect(warned).toContain('Revise antes: remotion-video (código não lido).')
  })

  it('profile --explain speaks English with SA_LANG=en (item-guide R20)', () => {
    const fakeHome = createFakeHome()
    process.env.SA_LANG = 'en'
    try {
      const r = run(fakeHome, 'profile', 'video', '--explain')
      expect(r.code, r.err).toBe(0)
      for (const p of ['What it is', 'How it works', 'What changes', 'Files and folders that change', 'Security of what it turns on']) expect(r.out).toContain(p)
      expect(r.out).toMatch(/Analyzed \d+ · Code not read \d+ · Review first \d+ · Risk \d+ · No seal \d+/)
      expect(r.out).not.toMatch(/\bsafe\b|\bsecure\b|Como funciona|sem selo/i)
      expect(run(fakeHome, 'profile', '--explain').err).toContain('Say which profile to explain')
    } finally {
      process.env.SA_LANG = 'pt'
    }
  })

  it('library without --ai checks the targets: nonexistent or ambiguous exits with 1 and nothing changes (R13)', () => {
    const fakeHome = createFakeHome()
    const photo = () => snapshot(fakeHome.root, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
    const before = photo()
    const nonexistent = run(fakeHome, 'library', 'store', 'frontend-ui', 'nao-existe')
    expect(nonexistent.code).toBe(1)
    expect(nonexistent.out + nonexistent.err).toContain('Não achei "nao-existe"')
    expect(photo()).toEqual(before)
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'))).toBe(true)
    expect(run(fakeHome, 'library', 'return', 'frontend-ui').code).toBe(1)
    writeFileSync(join(fakeHome.home, '.claude', 'commands', 'frontend-ui.md'), '---\ndescription: Abre a UI\n---\n\nAbra.\n')
    const ambiguous = run(fakeHome, 'library', 'store', 'remotion-video', 'frontend-ui')
    expect(ambiguous.code).toBe(1)
    expect(ambiguous.out + ambiguous.err).toContain('claude:command:frontend-ui, claude:skill:frontend-ui')
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'remotion-video', 'SKILL.md'))).toBe(true)
    // A target that exists only in one AI applies only to it.
    expect(run(fakeHome, 'library', 'store', 'cursor-web', 'blender').code).toBe(0)
    expect(existsSync(join(fakeHome.home, '.cursor', 'skills', 'cursor-web'))).toBe(false)
  })

  it('library stashes and restores by name, and pinning applies to the profiles', async () => {
    const fakeHome = createFakeHome()
    const toml = readFileSync(join(fakeHome.home, '.codex', 'config.toml'), 'utf8')
    expect(run(fakeHome, 'library', 'store', 'blender', '--ai', 'codex').code).toBe(0)
    expect(readFileSync(join(fakeHome.home, '.codex', 'config.toml'), 'utf8')).toMatch(/\[mcp_servers\.blender\]\nenabled = false/)
    expect(run(fakeHome, 'library', 'return', 'blender', '--ai', 'codex').code).toBe(0)
    expect(readFileSync(join(fakeHome.home, '.codex', 'config.toml'), 'utf8').split('\n[mcp_servers.specialist-agent]')[0]!.trimEnd()).toBe(toml.trimEnd())
    expect(run(fakeHome, 'library', 'store').code).toBe(1)
    expect(run(fakeHome, 'library', 'jogar').code).toBe(1)
    expect(run(fakeHome, 'profile', 'pin', 'caveman').out).toContain('caveman')
    await confirmed(fakeHome, ['data'])
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'caveman', 'SKILL.md'))).toBe(true)
  })
})
