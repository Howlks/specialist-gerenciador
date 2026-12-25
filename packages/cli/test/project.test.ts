// specialist-agent project: the specialist.json against Claude Code, in a fake home folder with fake executePlan,
// askAgent and terminal questions. No real install command runs and the real ~/.claude is never read.
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createContextController, useManagerLanguage } from '@specialist-agent/core/node/context-controller'
import { pinMatch } from 'specialist-context'
import { indexCatalog } from '@specialist-agent/core/catalog'
import type { Plan } from '@specialist-agent/core/plan'
import { resolveDeps } from '@specialist-agent/core/resolve'
import type { Catalog } from '@specialist-agent/core/types'
import { snapshot, skill, write } from '../../core/test/fake-home.ts'
import { UsageError } from '../src/args.ts'
import { removeTree, tempFolder } from './temp-folder.ts'

const execute = vi.hoisted(() => vi.fn((_plan: unknown) => ({ ok: [], manual: [], skipped: [], failed: [] })))
const agent = vi.hoisted(() => vi.fn(async (_paths: unknown, _ids: string[]) => false))
const answers = vi.hoisted(() => ({ list: [] as string[], asked: [] as string[], during: null as (() => unknown) | null }))
vi.mock('../src/install/execute.ts', () => ({ executePlan: execute }))
vi.mock('../src/agent/open.ts', () => ({ askAgent: agent }))
vi.mock('../src/ui.ts', async (original) => ({
  ...(await original<typeof import('../src/ui.ts')>()),
  ask: async (question: string) => {
    answers.asked.push(question)
    answers.during?.()
    return answers.list.shift() ?? ''
  },
}))

const { project } = await import('../src/commands/project.ts')
const { loadCliCatalog } = await import('../src/context.ts')
const { run: runCli } = await import('../src/run.ts')

useManagerLanguage()
// The first comparison reads the whole catalog and the fake home: slow on a busy machine.
vi.setConfig({ testTimeout: 30000 })

const A = 'a'.repeat(40)
const C = 'c'.repeat(40)
const E = 'e'.repeat(40)
const F = 'f'.repeat(40)
const realCatalog = loadCliCatalog().catalog

/** A copy of the catalog with some fields changed per item id. */
function catalogWith(changes: Record<string, Record<string, unknown>> = {}): Catalog {
  const copy = structuredClone(realCatalog)
  for (const [id, change] of Object.entries(changes)) {
    const m = copy.items.find((x) => x.id === id)!
    Object.assign(m, change)
  }
  return copy
}
const withSecurity = (id: string, security: Record<string, unknown>) => ({ [id]: { security: { ...(realCatalog.items.find((x) => x.id === id)!.security as object), ...security } } })

/**
 * Claude Code with the superpowers plugin at commit C, the roblox skill (a skilldir clone at commit B), the caveman
 * skill, the frontend-design plugin, the playwright connector and one skill the catalog does not know.
 */
function fakeHome() {
  const root = tempFolder('sa-project-')
  const home = join(root, 'home')
  const folder = join(root, 'projeto')
  const cache = join(home, 'cache')
  write(join(home, '.claude', 'skills', 'roblox-game', 'SKILL.md'), skill('roblox-game', 'Roblox games.'))
  write(join(home, '.claude', 'skills', 'roblox-game', '.git', 'HEAD'), 'b'.repeat(40) + '\n')
  write(join(home, '.claude', 'skills', 'caveman', 'SKILL.md'), skill('caveman', 'Terse answers.'))
  write(join(home, '.claude', 'skills', 'my-own', 'SKILL.md'), skill('my-own', 'Not from the catalog.'))
  write(join(home, '.claude', 'settings.json'), { enabledPlugins: { 'superpowers@claude-plugins-official': true, 'frontend-design@claude-plugins-official': true } })
  write(join(home, '.claude', 'plugins', 'installed_plugins.json'), {
    version: 2,
    plugins: {
      'superpowers@claude-plugins-official': [{ scope: 'user', installPath: join(cache, 'sp'), version: '1.0.0', gitCommitSha: C }],
      'frontend-design@claude-plugins-official': [{ scope: 'user', installPath: join(cache, 'fd'), version: '1.0.0', gitCommitSha: 'd'.repeat(40) }],
    },
  })
  write(join(cache, 'sp', '.claude-plugin', 'plugin.json'), { name: 'superpowers', description: 'Skills for planning.' })
  write(join(cache, 'fd', '.claude-plugin', 'plugin.json'), { name: 'frontend-design', description: 'Front-end design.' })
  write(join(home, '.claude.json'), { mcpServers: { playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp@0.0.86'] } } })
  write(join(folder, 'README.md'), '# projeto\n')
  return { root, home, folder }
}

type Home = ReturnType<typeof fakeHome>

const manifest = (h: Home, data: unknown) => writeFileSync(join(h.folder, 'specialist.json'), typeof data === 'string' ? data : JSON.stringify(data, null, 2))
const controllerFor = (h: Home) => (catalog: Catalog) => createContextController({ home: h.home, project: h.folder, env: {}, os: 'linux', catalog })
const run = (h: Home, flags: Record<string, true>, catalog: Catalog = realCatalog) => project(flags, { folder: h.folder, catalog, controller: controllerFor(h) })
const state = (h: Home) => snapshot(h.root)

const output = () => {
  const lines: string[] = []
  const store = (...a: unknown[]) => void lines.push(a.map(String).join(' '))
  vi.spyOn(console, 'log').mockImplementation(store)
  vi.spyOn(console, 'error').mockImplementation(store)
  return () => lines.join('\n')
}

/** The manifest with what is missing (claude-motion, context7), the other commit (superpowers) and nothing for the extras. */
const BASIC = { version: 1, items: [`superpowers@${A}`, `roblox@${'b'.repeat(40)}`, `claude-motion@${E}`, 'context7'] }

beforeEach(() => {
  answers.list = []
  answers.asked = []
  answers.during = null
})
afterEach(() => {
  vi.restoreAllMocks()
  execute.mockClear()
  agent.mockClear()
  agent.mockImplementation(async () => false)
})

describe('project: the three lists (R8)', () => {
  it('missing, extra and other commit, read from the folder .git and from gitCommitSha', async () => {
    const h = fakeHome()
    manifest(h, BASIC)
    const text = output()
    expect(await run(h, { dryRun: true })).toBe(0)
    const out = text()
    expect(out).toMatch(/Faltam \(2\).*claude-motion, context7/)
    expect(out).toMatch(/Sobram \(3\).*caveman, frontend-design, playwright-mcp/)
    expect(out).toMatch(/Em outro commit \(1\)[\s\S]*superpowers: o manifesto pede aaaaaaa, instalado ccccccc/)
    expect(out).not.toMatch(/roblox: o manifesto pede/)
    // The skill without a catalog link goes into no list: only counted.
    expect(out).toMatch(/1 item do Claude Code sem ligação com o catálogo: fica como está\./)
  })
})

describe('project: the plan of the missing items (R19)', () => {
  it('with the agent running and without --yes, only askAgent runs, with the missing ids', async () => {
    const h = fakeHome()
    manifest(h, BASIC)
    const before = state(h)
    agent.mockImplementation(async () => true)
    const text = output()
    expect(await run(h, {})).toBe(0)
    expect(agent).toHaveBeenCalledTimes(1)
    expect(agent.mock.calls[0]![1]).toEqual(['claude-motion', 'context7'])
    expect(execute).not.toHaveBeenCalled()
    expect(answers.asked).toEqual([])
    expect(text()).toMatch(/confirme na janela/)
    expect(state(h)).toEqual(before)
  })

  it('without the agent, "no" exits with 0 and changes nothing', async () => {
    const h = fakeHome()
    manifest(h, { ...BASIC, profile: { include: ['caveman'], exclude: [], categories: [] } })
    const before = state(h)
    answers.list = ['n']
    output()
    expect(await run(h, {})).toBe(0)
    expect(answers.asked).toHaveLength(1)
    expect(answers.asked[0]).toMatch(/Instalar agora\?/)
    expect(execute).not.toHaveBeenCalled()
    expect(state(h)).toEqual(before)
  })

  it('--dry-run only prints: no agent, no question, no change', async () => {
    const h = fakeHome()
    manifest(h, { ...BASIC, profile: { include: ['caveman'], exclude: [], categories: [] } })
    const before = state(h)
    const text = output()
    expect(await run(h, { dryRun: true })).toBe(0)
    expect(agent).not.toHaveBeenCalled()
    expect(answers.asked).toEqual([])
    expect(execute).not.toHaveBeenCalled()
    expect(text()).toMatch(/Simulação: nada foi instalado/)
    // The profile is shown like profile --dry-run.
    expect(text()).toMatch(/Perfil .*project\b/)
    expect(state(h)).toEqual(before)
  })

  it('--yes runs executePlan only with the missing items', async () => {
    const h = fakeHome()
    manifest(h, BASIC)
    output()
    expect(await run(h, { yes: true })).toBe(0)
    expect(agent).not.toHaveBeenCalled()
    expect(execute).toHaveBeenCalledTimes(1)
    const plan = execute.mock.calls[0]![0] as Plan
    expect(plan.ai).toBe('claude')
    // The plan of `install claude-motion context7`: the missing items and their dependencies, nothing installed or extra.
    const ids = plan.items.map((it) => it.m.id)
    expect(ids).toEqual(expect.arrayContaining(['claude-motion', 'context7']))
    expect([...ids].sort()).toEqual(resolveDeps(['claude-motion', 'context7'], indexCatalog(realCatalog).byId).ids.sort())
    for (const id of ['superpowers', 'roblox', 'caveman', 'frontend-design', 'playwright-mcp']) expect(ids).not.toContain(id)
  })

  it('with nothing missing, it exits with 0 without asking anything', async () => {
    const h = fakeHome()
    // caveman is a plugin in the catalog: its plain skill copy has no commit to list, so it leaves this home.
    removeTree(join(h.home, '.claude', 'skills', 'caveman'))
    manifest(h, { version: 1, items: [`superpowers@${C}`, `roblox@${'b'.repeat(40)}`, `frontend-design@${'d'.repeat(40)}`, 'playwright-mcp'] })
    const before = state(h)
    const text = output()
    const code = await run(h, {})
    expect(code, text()).toBe(0)
    expect(agent).not.toHaveBeenCalled()
    expect(answers.asked).toEqual([])
    expect(execute).not.toHaveBeenCalled()
    expect(text()).toMatch(/já tem o que o specialist\.json pede/)
    expect(state(h)).toEqual(before)
  })
})

describe('project: seals and advanced use (R10)', () => {
  it('an item with the risco seal exits with 1 even with --yes --advanced, and installs nothing', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: ['context7'] })
    const text = output()
    expect(await run(h, { yes: true, advanced: true }, catalogWith(withSecurity('context7', { level: 'risk' })))).toBe(1)
    expect(execute).not.toHaveBeenCalled()
    expect(agent).not.toHaveBeenCalled()
    expect(text()).toMatch(/selo risco/)
  })

  it('an advanced-use item with --yes and without --advanced exits with 1 without installing', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [`universal-modder@${A}`] })
    const text = output()
    expect(await run(h, { yes: true })).toBe(1)
    expect(execute).not.toHaveBeenCalled()
    expect(text()).toMatch(/Uso avançado: leia antes de instalar[\s\S]*--yes --advanced/)
  })
})

describe('project: the analyzed commit (R21)', () => {
  it('a manifest commit other than security.commit shows both and never installs the manifest commit', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [`claude-motion@${E}`] })
    const text = output()
    const code = await run(h, { yes: true }, catalogWith(withSecurity('claude-motion', { commit: F })))
    expect(code, text()).toBe(0)
    expect(text()).toMatch(/claude-motion: manifesto pede eeeeeee, analisado fffffff/)
    expect(execute).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(execute.mock.calls[0]![0])).not.toContain(E)
  })

  it('without security.commit it says there is no analyzed commit and follows the install plan', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [`claude-motion@${E}`] })
    const text = output()
    // Without the analyzed commit, whatever the daily scan wrote in the catalog.
    expect(await run(h, { yes: true }, catalogWith(withSecurity('claude-motion', { commit: undefined })))).toBe(0)
    expect(text()).toMatch(/claude-motion: sem commit analisado/)
    expect(execute).toHaveBeenCalledTimes(1)
  })
})

describe('project: the extras and the profile ask, and --yes is not an answer (R22, R23)', () => {
  it('--yes installs, then asks about the extras and the profile; no answer changes nothing', async () => {
    const h = fakeHome()
    manifest(h, { ...BASIC, profile: { include: [], exclude: ['caveman'], categories: [] } })
    const before = state(h)
    output()
    expect(await run(h, { yes: true })).toBe(0)
    expect(execute).toHaveBeenCalledTimes(1)
    expect(answers.asked.some((q) => /Guardar esses itens na biblioteca\?/.test(q))).toBe(true)
    expect(answers.asked.some((q) => /Aplicar o perfil do projeto\?/.test(q))).toBe(true)
    expect(state(h)).toEqual(before)
  })

  it('a yes to the extras stashes them in the library and says how to bring them back', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [`superpowers@${C}`, `roblox@${'b'.repeat(40)}`, `frontend-design@${'d'.repeat(40)}`, 'playwright-mcp'] })
    answers.list = ['s']
    const text = output()
    const code = await run(h, {})
    expect(code, text()).toBe(0)
    expect(existsSync(join(h.home, '.claude', 'skills', 'caveman'))).toBe(false)
    expect(text()).toMatch(/Itens: caveman/)
    expect(text()).toMatch(/library return claude:skill:caveman/)
  })

  it('an extra that changed while the question was open is left out and named, and the others go', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [`superpowers@${C}`, `frontend-design@${'d'.repeat(40)}`, 'playwright-mcp'] })
    const skills = join(h.home, '.claude', 'skills')
    answers.list = ['s']
    answers.during = () => {
      renameSync(join(skills, 'caveman'), join(h.home, 'moved-by-the-person'))
      write(join(skills, 'caveman', 'SKILL.md'), skill('caveman', 'Another one.'))
    }
    const text = output()
    expect(await run(h, {}), text()).toBe(1)
    expect(answers.asked).toHaveLength(1)
    expect(text().replace(/\s+/g, ' ')).toContain('Mudaram enquanto você decidia e ficam como estão: caveman.')
    expect([existsSync(join(skills, 'caveman')), existsSync(join(skills, 'roblox-game'))]).toEqual([true, false])
    expect(text()).toMatch(/library return claude:skill:roblox-game/)
  })

  const PLUGIN = 'frontend-design@claude-plugins-official'
  it.each<[string, string, (h: Home) => void]>([
    ['a connector', 'playwright', (h) => write(join(h.home, '.claude.json'), { mcpServers: { playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp@0.0.87'] } } })],
    ['a plugin', 'frontend-design', (h) => {
      const file = join(h.home, '.claude', 'plugins', 'installed_plugins.json')
      const next = join(h.home, 'cache', 'fd-2')
      write(join(next, '.claude-plugin', 'plugin.json'), { name: 'frontend-design', description: 'Another version.' })
      const data = JSON.parse(readFileSync(file, 'utf8'))
      data.plugins[PLUGIN] = [{ scope: 'user', installPath: next, version: '2.0.0' }]
      write(file, data)
    }],
  ])('%s that became another one while the question was open stays, and the skill next to it goes', async (_kind, name, change) => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [`superpowers@${C}`, `roblox@${'b'.repeat(40)}`, ...(name === 'playwright' ? [`frontend-design@${'d'.repeat(40)}`] : ['playwright-mcp'])] })
    answers.list = ['s']
    answers.during = () => change(h)
    const text = output()
    expect(await run(h, {}), text()).toBe(1)
    expect(text().replace(/\s+/g, ' ')).toMatch(new RegExp(`Mudaram enquanto você decidia e ficam como estão: ${name}[^,]*\\.`))
    expect(existsSync(join(h.home, '.claude', 'skills', 'caveman'))).toBe(false)
    expect(readFileSync(join(h.home, '.claude.json'), 'utf8')).toContain('@playwright/mcp')
    expect(JSON.parse(readFileSync(join(h.home, '.claude', 'settings.json'), 'utf8')).enabledPlugins[PLUGIN]).toBe(true)
  })

  it('reads the policy again after the question: what it now requires stays, and an invalid file stops everything', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [`superpowers@${C}`, `frontend-design@${'d'.repeat(40)}`, 'playwright-mcp'] })
    const file = join(h.folder, 'specialist-policy.json')
    const [caveman, roblox] = ['caveman', 'roblox-game'].map((x) => join(h.home, '.claude', 'skills', x)) as [string, string]
    answers.list = ['s', 's']
    answers.during = () => writeFileSync(file, '{ "version": 1, "skip": true }')
    const text = output()
    await expect(run(h, {})).rejects.toMatchObject({ name: 'PolicyError' })
    rmSync(file)
    expect([existsSync(caveman), existsSync(roblox)]).toEqual([true, true])
    answers.during = () => write(file, { version: 1, required: ['caveman'] })
    expect(await run(h, {}), text()).toBe(1)
    expect(text().replace(/\s+/g, ' ')).toContain('A política agora exige estes itens, e eles ficam como estão: caveman.')
    expect([existsSync(caveman), existsSync(roblox)]).toEqual([true, false])
  })

  it.each(['gone', 'pinned'])('with nothing left to store, because the only extra is now %s, nothing changes', async (how) => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [`superpowers@${C}`, `roblox@${'b'.repeat(40)}`, `frontend-design@${'d'.repeat(40)}`, 'playwright-mcp'] })
    const at = join(h.home, '.claude', 'skills', 'caveman')
    answers.list = ['s']
    answers.during = () => (how === 'gone' ? rmSync(at, { recursive: true }) : write(join(h.home, '.specialist-agent', 'profiles.json'), { version: 1, pinned: ['caveman'], profiles: {} }))
    const text = output()
    expect(await run(h, {}), text()).toBe(1)
    expect(text()).toContain('Nada foi guardado.')
    expect(existsSync(at)).toBe(how === 'pinned')
    expect(existsSync(join(h.home, '.specialist-agent', 'library'))).toBe(false)
  })
})

describe('project: the profile that applies is the one shown (R23)', () => {
  const ITEMS = [`superpowers@${C}`, `roblox@${'b'.repeat(40)}`, `frontend-design@${'d'.repeat(40)}`, 'playwright-mcp']
  it('an item that left while the question was open stops it, with nothing changed', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: ITEMS, profile: { include: [], exclude: ['caveman', 'roblox'], categories: [] } })
    // No to storing the extra one, yes to the profile.
    answers.list = ['n', 's']
    answers.during = () => answers.asked.length === 2 && rmSync(join(h.home, '.claude', 'skills', 'caveman'), { recursive: true })
    const text = output()
    expect(await run(h, {}), text()).toBe(1)
    expect(answers.asked, text()).toEqual([expect.stringMatching(/Guardar esses itens/), expect.stringMatching(/Aplicar o perfil do projeto\?/)])
    expect(text().replace(/\s+/g, ' ')).toContain('mudaram enquanto você decidia')
    expect(existsSync(join(h.home, '.claude', 'skills', 'roblox-game'))).toBe(true)
  })
})

describe('project: the policy of the moment also judges the profile (R23)', () => {
  it('a required item the profile would store, with the policy written while the question was open, stops it', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [`superpowers@${C}`, `roblox@${'b'.repeat(40)}`, `frontend-design@${'d'.repeat(40)}`, 'playwright-mcp'], profile: { include: [], exclude: ['roblox'], categories: [] } })
    answers.list = ['n', 's']
    answers.during = () => answers.asked.length === 2 && write(join(h.folder, 'specialist-policy.json'), { version: 1, required: ['roblox'] })
    const text = output()
    expect(await run(h, {}), text()).toBe(1)
    expect(text()).toContain('A política exige estes itens')
    expect(existsSync(join(h.home, '.claude', 'skills', 'roblox-game'))).toBe(true)
  })
})

describe('project: a pinned extra stays (R22)', () => {
  it('a pinned extra is not offered: no question, nothing stashed', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [`superpowers@${C}`, `roblox@${'b'.repeat(40)}`, `frontend-design@${'d'.repeat(40)}`, 'playwright-mcp'] })
    controllerFor(h)(realCatalog).pin(['caveman'])
    const before = state(h)
    const text = output()
    const code = await run(h, {})
    expect(code, text()).toBe(0)
    expect(answers.asked).toEqual([])
    expect(state(h)).toEqual(before)
  })
})

describe('project --check (R9, R18)', () => {
  it('reads only the file: an invalid item, a risco seal and a commit other than the analyzed one', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: ['not-in-catalog', 'context7', `roblox@${A}`] })
    const catalog = catalogWith({ ...withSecurity('context7', { level: 'risk' }), ...withSecurity('roblox', { commit: F }) })
    const text = output()
    const code = await project({ check: true }, { folder: h.folder, catalog, controller: () => { throw new Error('the machine was read') } })
    expect(code).toBe(1)
    const out = text()
    expect(out).toMatch(/not-in-catalog/)
    expect(out).toMatch(/--update/)
    expect(out).toMatch(/context7.*selo risco/)
    expect(out).toMatch(/roblox: manifesto pede aaaaaaa, analisado fffffff/)
  })

  it('a valid file exits with 0; a missing file exits with 1', async () => {
    const h = fakeHome()
    output()
    const options = { folder: h.folder, catalog: realCatalog, controller: () => { throw new Error('the machine was read') } }
    expect(await project({ check: true }, options)).toBe(1)
    manifest(h, { version: 1, items: ['context7'] })
    expect(await project({ check: true }, options)).toBe(0)
  })

  it('refuses --yes, --dry-run, --advanced and --write together with --check, and --advanced with --write', async () => {
    const h = fakeHome()
    const options = { folder: h.folder, catalog: realCatalog }
    await expect(project({ check: true, yes: true }, options)).rejects.toThrow(/--yes não serve com --check/)
    await expect(project({ check: true, dryRun: true }, options)).rejects.toThrow(UsageError)
    await expect(project({ check: true, dryRun: true }, options)).rejects.toThrow(/--dry-run não serve com --check/)
    await expect(project({ check: true, advanced: true }, options)).rejects.toThrow(/--advanced não serve com --check/)
    await expect(project({ check: true, write: true }, options)).rejects.toThrow(/--check ou --write/)
    await expect(project({ write: true, advanced: true }, options)).rejects.toThrow(UsageError)
    await expect(project({ write: true, advanced: true }, options)).rejects.toThrow(/--advanced não serve com --write/)
  })
})

describe('project: usage on the command line (R19)', () => {
  it.each([[['project', 'x'], 'não recebe "x"'], [['project', '--ai', 'claude'], 'A opção --ai não serve para o comando project']])('%j exits with 1 and shows the usage message', async (argv, message) => {
    const text = output()
    expect(await runCli(argv)).toBe(1)
    expect(text()).toContain(message)
    expect(text()).toContain('help project')
    expect(execute).not.toHaveBeenCalled()
    expect(agent).not.toHaveBeenCalled()
  })
})

describe('project: no file (R18)', () => {
  it('says how to create it with --write, not --check', async () => {
    const h = fakeHome()
    const before = state(h)
    const text = output()
    expect(await run(h, {})).toBe(1)
    expect(text()).toContain('project --write')
    expect(text()).not.toContain('project --check')
    expect(state(h)).toEqual(before)
  })
})

describe('pinMatch (R22)', () => {
  it('matches the whole id, the name, the end of the id and a plugin by its name before the @', () => {
    const pinned = pinMatch([' Caveman ', 'superpowers', 'roblox-game'])
    expect(pinned({ id: 'claude:skill:caveman', name: 'caveman', kind: 'skill' })).toBe(true)
    expect(pinned({ id: 'claude:plugin:superpowers@claude-plugins-official', name: 'superpowers@claude-plugins-official', kind: 'plugin' })).toBe(true)
    expect(pinned({ id: 'claude:skill:roblox-game', name: 'Roblox', kind: 'skill' })).toBe(true)
    expect(pinned({ id: 'claude:skill:superpowers@x', name: 'superpowers@x', kind: 'skill' })).toBe(false)
    expect(pinned({ id: 'claude:skill:other', name: 'other', kind: 'skill' })).toBe(false)
    expect(pinMatch(['', '  '])({ id: 'claude:skill:caveman', name: 'caveman', kind: 'skill' })).toBe(false)
  })
})

describe('project --write (R24)', () => {
  const read = (h: Home) => JSON.parse(readFileSync(join(h.folder, 'specialist.json'), 'utf8'))

  it('shows the file and asks: "no" writes nothing, "yes" writes the linked items with their commits', async () => {
    const h = fakeHome()
    const text = output()
    answers.list = ['n']
    expect(await run(h, { write: true })).toBe(0)
    expect(existsSync(join(h.folder, 'specialist.json'))).toBe(false)
    expect(text()).toMatch(/"version": 1/)
    // caveman is a plugin in the catalog, installed here as a plain skill: no commit to read, left out and listed.
    expect(text()).toMatch(/Ficaram de fora.*caveman/)
    answers.list = ['s']
    expect(await run(h, { write: true })).toBe(0)
    expect(read(h)).toEqual({ version: 1, items: [`frontend-design@${'d'.repeat(40)}`, 'playwright-mcp', `roblox@${'b'.repeat(40)}`, `superpowers@${C}`] })
  })

  it('keeps profile and budget; --yes writes without asking; --dry-run only shows', async () => {
    const h = fakeHome()
    manifest(h, { version: 1, items: [], profile: { include: ['x'], exclude: [], categories: [] }, budget: { claude: 5000 } })
    const before = readFileSync(join(h.folder, 'specialist.json'), 'utf8')
    output()
    expect(await run(h, { write: true, dryRun: true })).toBe(0)
    expect(readFileSync(join(h.folder, 'specialist.json'), 'utf8')).toBe(before)
    expect(await run(h, { write: true, yes: true })).toBe(0)
    expect(answers.asked).toEqual([])
    const after = read(h)
    expect(after.profile).toEqual({ include: ['x'], exclude: [], categories: [] })
    expect(after.budget).toEqual({ claude: 5000 })
    expect(after.items).toContain(`superpowers@${C}`)
  })

  it('a file equal but for a BOM and CRLF line endings is not rewritten; a rewrite keeps CRLF', async () => {
    const h = fakeHome()
    const file = join(h.folder, 'specialist.json')
    const lf = JSON.stringify({ version: 1, items: [`frontend-design@${'d'.repeat(40)}`, 'playwright-mcp', `roblox@${'b'.repeat(40)}`, `superpowers@${C}`] }, null, 2) + '\n'
    const crlf = String.fromCharCode(0xfeff) + lf.replace(/\n/g, '\r\n')
    writeFileSync(file, crlf)
    const text = output()
    expect(await run(h, { write: true, yes: true })).toBe(0)
    expect(text()).toMatch(/O arquivo já está assim/)
    expect(readFileSync(file, 'utf8')).toBe(crlf)
    writeFileSync(file, JSON.stringify({ version: 1, items: [] }, null, 2).replace(/\n/g, '\r\n') + '\r\n')
    expect(await run(h, { write: true, yes: true })).toBe(0)
    expect(readFileSync(file, 'utf8')).toBe(lf.replace(/\n/g, '\r\n'))
  })

  it('a file that is not JSON is not rewritten', async () => {
    const h = fakeHome()
    manifest(h, '{ not json')
    const text = output()
    expect(await run(h, { write: true, yes: true })).toBe(1)
    expect(readFileSync(join(h.folder, 'specialist.json'), 'utf8')).toBe('{ not json')
    expect(text()).toMatch(/Nada foi gravado/)
  })
})
