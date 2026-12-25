// Antigravity, VS Code, Gemini CLI, Windsurf and OpenCode in the core (more-ais-and-manifest.md R1, R14, R15): the
// manager's router, registering, removing and the skill folders, in a fake home folder. The library's own battery covers
// how each file is read and written.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AI_NAME, MANAGER_SERVER_NAME, TABLE_AIS, type Environment, type TableAi } from 'specialist-context'
import { describe, expect, it } from 'vitest'
import { AI_LABEL, INSTALL_AIS } from '../src/ai-recipe.ts'
import { createContextController, useManagerLanguage } from '../src/node/context-controller.ts'
import { planRemoval, runRemoval } from '../src/node/remove-from-ai.ts'
import { saveSkillTo } from '../src/node/skill-draft.ts'
import { skillTargets } from '../src/node/skill-targets.ts'
import { MANAGER_ROUTER_NAME } from '../src/skill-text.ts'
import { skill, snapshot, write } from './fake-home.ts'
import { tempFolder } from './temp-folder.ts'
import { asShown } from './as-shown.ts'

useManagerLanguage()

const URL = 'https://mcp.supabase.com/mcp'

/** On Linux: the skill folder, the project's, the server file with a server in it, and the entry `register` writes for a url. */
const FACTS: Record<TableAi, { skills: string; project: string; file: string; before: object; key: string[]; entry: object }> = {
  antigravity: { skills: '.gemini/config/skills', project: '.agents/skills', file: '.gemini/config/mcp_config.json', before: { mcpServers: {} }, key: ['mcpServers'], entry: { serverUrl: URL } },
  vscode: { skills: '.copilot/skills', project: '.github/skills', file: '.copilot/mcp-config.json', before: { mcpServers: {} }, key: ['mcpServers'], entry: { type: 'http', url: URL, tools: ['*'] } },
  'gemini-cli': { skills: '.gemini/skills', project: '.gemini/skills', file: '.gemini/settings.json', before: { ui: { theme: 'Default' }, mcpServers: {} }, key: ['mcpServers'], entry: { url: URL, type: 'http' } },
  windsurf: { skills: '.config/devin/skills', project: '.devin/skills', file: '.config/devin/mcp_config.json', before: { mcpServers: {} }, key: ['mcpServers'], entry: { url: URL, transport: 'http' } },
  opencode: { skills: '.config/opencode/skills', project: '.opencode/skills', file: '.config/opencode/opencode.json', before: { mcp: {} }, key: ['mcp'], entry: { type: 'remote', url: URL } },
}

function setup(ai: TableAi) {
  const f = FACTS[ai]
  const root = tempFolder('sa-more-ais-')
  const env: Environment = { home: join(root, 'home'), project: join(root, 'project'), env: {}, os: 'linux' }
  mkdirSync(join(env.project!, '.git'), { recursive: true })
  write(join(env.home, f.file), f.before)
  write(join(env.home, f.skills, 'own', 'SKILL.md'), skill('own', 'Its own skill.'))
  const ctl = createContextController({ ...env, catalog: null })
  const server = (name: string) => f.key.reduce((at: any, k) => at?.[k], JSON.parse(readFileSync(join(env.home, f.file), 'utf8')))?.[name]
  return { ...f, env, ctl, server }
}

const files = (home: string) => snapshot(home, (rel) => rel.startsWith('.specialist-agent') || rel.endsWith('.sa-bak'))

it('the AIs a plan can install in are the ones the library manages', () => {
  expect(INSTALL_AIS.filter((x) => !['claude', 'cursor', 'codex'].includes(x)).sort()).toEqual([...TABLE_AIS].sort())
  // One name per AI on every screen: the core's (no node:*) and the library's.
  expect(AI_LABEL).toEqual(AI_NAME)
})

// OpenCode 1.18.0 and older refuse to start with `mcp.servers` (more-ais-and-manifest.md R15).
it('OpenCode: a new connector goes to mcp.<name>, and to mcp.servers only in a file that already has it', () => {
  const entry = { type: 'remote', url: URL }
  const after = (mcp?: object) => {
    const { ctl, env, file } = setup('opencode')
    write(join(env.home, file), mcp ? { mcp } : {})
    expect(ctl.register('opencode', 'supabase', { url: URL }).status).toBe('created')
    expect(ctl.register('opencode', 'supabase', { url: URL }).status).toBe('exists')
    return JSON.parse(readFileSync(join(env.home, file), 'utf8')).mcp
  }
  expect(after()).toEqual({ supabase: entry })
  expect(after({ own: entry })).toEqual({ own: entry, supabase: entry })
  expect(after({ servers: entry })).toEqual({ servers: entry, supabase: entry })
  expect(after({ servers: {} })).toEqual({ servers: { supabase: entry } })
  expect(after({ servers: { own: entry } })).toEqual({ servers: { own: entry, supabase: entry } })
})

describe.each(TABLE_AIS)('%s', (ai) => {
  it('storing a skill leaves the manager router and connector in its place, they stay when it returns, and "router": false gives the files back', () => {
    const { ctl, env, skills, server } = setup(ai)
    expect(ctl.present()).toEqual([ai])
    const before = files(env.home)
    expect(ctl.store(['own'], { ai })[0]!.errors).toEqual([])
    expect(existsSync(join(env.home, skills, 'own'))).toBe(false)
    expect(readFileSync(join(env.home, skills, MANAGER_ROUTER_NAME, 'SKILL.md'), 'utf8')).toContain('find_skills')
    expect(JSON.stringify(server(MANAGER_SERVER_NAME))).toContain('--compact')
    expect(asShown(ctl).unstore(['own'], { ai })[0]!.errors).toEqual([])
    expect(existsSync(join(env.home, skills, 'own', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(env.home, skills, MANAGER_ROUTER_NAME, 'SKILL.md'))).toBe(true)
    expect(server(MANAGER_SERVER_NAME)).toBeDefined()
    write(join(env.home, '.specialist-agent', 'profiles.json'), { version: 1, router: false })
    ctl.store(['own'], { ai })
    asShown(ctl).unstore(['own'], { ai })
    expect(files(env.home)).toEqual(before)
  })

  it('registers a connector the way the AI reads it, and removes it and a skill with a copy', () => {
    const { ctl, env, entry, server } = setup(ai)
    const before = files(env.home)
    expect(ctl.register(ai, 'supabase', { url: URL }).status).toBe('created')
    expect(server('supabase')).toEqual(entry)
    expect(ctl.register(ai, 'supabase', { url: URL }).status).toBe('exists')
    const plan = planRemoval(ctl, ['supabase', `${ai}:skill:own`])
    expect(plan.problems).toEqual([])
    const results = runRemoval(ctl, plan)
    expect(results.map((r) => [r.ok, existsSync(r.to!)])).toEqual([[true, true], [true, true]])
    const own = Object.keys(before).find((k) => k.endsWith('own/SKILL.md'))!
    const left = { ...before }
    delete left[own]
    expect(files(env.home)).toEqual(left)
  })

  it('a new skill goes to its folder, or to the project one, and the AI lists it', () => {
    const { ctl, env, skills, project } = setup(ai)
    const { destinations } = skillTargets(ai, env)
    expect(destinations.map((d) => d.folder)).toEqual([join(env.home, skills)])
    expect(skillTargets(ai, env, { project: true }).destinations.map((d) => d.folder)).toEqual([join(env.project!, project)])
    saveSkillTo(destinations, { name: 'pdf-tools', description: 'Extracts text from PDF files. Use when the user mentions a PDF.', steps: ['Read the PDF.'] })
    expect(ctl.items(ai).find((i) => i.name === 'pdf-tools')).toMatchObject({ id: `${ai}:skill:pdf-tools`, manageable: true })
  })
})