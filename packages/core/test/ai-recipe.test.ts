// The install recipe for the AIs other than Claude Code (manager/manage-cursor-and-codex.md R10 to R14), with a small made-up catalog
// in the shapes the real one has.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { INSTALL_AIS, SKILLS_AGENT, catalogServer, launchWords, readMcpAdd, splitWords, type InstallAi, type OtherAi } from '../src/ai-recipe.ts'
import { indexCatalog, normalizeCatalog } from '../src/catalog.ts'
import { buildPlan, itemSteps } from '../src/plan.ts'
import type { Catalog, OS } from '../src/types.ts'

const H = '/casa/ana'
const BASE = '/casa/ana/SpecialistAgent'

const cat: Catalog = normalizeCatalog({
  version: 1,
  starThreshold: 500,
  categories: { codigo: 'Código' },
  kinds: { skill: 'Skill' },
  environments: { ccpc: { name: 'Claude Code', short: 'Claude Code' } },
  prerequisites: {},
  packs: [],
  items: [
    { id: 'emil', kind: 'skill', need: ['node'], i: { t: 'cmd', c: ['npx -y skills@latest add emilkowalski/skills --skill emil-design-eng -a claude-code -g -y'] } },
    { id: 'reverse', kind: 'skill', need: ['uv', 'node', 'claude'], i: { t: 'cmd', c: ['uv tool install reverse-api-engineer', 'npx -y skills add kalil0321/reverse-api-engineer -a claude-code -g -y'] } },
    { id: 'via-claude', kind: 'skill', need: ['claude'], i: { t: 'cmd', c: ['claude plugin install x@y', 'npx -y skills add a/b -a claude-code -g -y'] } },
    { id: 'no-skills-add', kind: 'skill', need: ['node'], i: { t: 'cmd', c: ['npx --yes img2threejs@latest install'] } },
    { id: 'roblox', kind: 'skill', need: ['git'], i: { t: 'skilldir', url: 'https://github.com/a/roblox', dir: 'roblox-game' } },
    { id: 'playwright', kind: 'mcp', need: ['claude', 'node'], i: { t: 'cmd', c: ['claude mcp add --scope user playwright -- npx @playwright/mcp@latest'] } },
    { id: 'supabase', kind: 'mcp', need: ['claude'], i: { t: 'cmd', c: ['claude mcp add --scope user --transport http supabase https://mcp.supabase.com/mcp'] } },
    { id: 'burp', kind: 'mcp', need: ['claude'], i: { t: 'cmd', c: ['claude mcp add --scope user --transport sse burp http://127.0.0.1:9876'] } },
    { id: 'with-env', kind: 'mcp', need: ['claude'], i: { t: 'cmd', c: ['claude mcp add --scope user -e KEY=1 envy -- npx envy'] } },
    { id: 'jadx', kind: 'mcp', need: ['git', 'uv', 'claude'], i: { t: 'cmd', c: ['uv tool install --python 3.12 git+https://github.com/z/jadx-mcp-server', 'claude mcp add --scope user jadx -- jadx_mcp_server'] } },
    { id: 'field', kind: 'mcp', need: ['claude'], mcp: { command: 'npx', args: ['field-mcp@1.2.3'] }, i: { t: 'cmd', c: ['claude mcp add --scope user field -- npx field-mcp@latest'] } },
    { id: 'via-plugin', kind: 'mcp', need: ['claude'], i: { t: 'cmd', c: ['claude plugin marketplace add a/b', 'claude plugin install c@b'] } },
    { id: 'info-mcp', kind: 'mcp', need: ['claude'], i: { t: 'info', msg: 'Rode npx ctx7 setup.' } },
    { id: 'hud', kind: 'plugin', need: ['claude'], i: { t: 'cmd', c: ['claude plugin install hud@x'] } },
    { id: 'skin', kind: 'mod', need: ['claude'], i: { t: 'cmd', c: ['claude plugin install skin@x'] } },
    { id: 'tool', kind: 'app', need: ['git'], i: { t: 'repo', url: 'https://github.com/a/tool', dir: 'tool' } },
  ].map((m) => ({ name: m.id, repo: 'a/' + m.id, env: ['ccpc'], cats: ['code'], gh: { stars: 1000 }, ...m })),
} as unknown as Catalog)
const index = indexCatalog(cat)

const steps = (id: string, ai: InstallAi, os: OS = 'linux') =>
  itemSteps(index.byId[id]!, { os, base: BASE, home: H, torch: 'cpu', seen: new Set(), join, ai })

describe('skills (R11)', () => {
  const shared = { type: 'msg', text: `A skill fica em ${join('~', '.agents', 'skills')}, a pasta de skills que Cursor, Codex, Antigravity, VS Code, Gemini CLI, Windsurf e OpenCode leem: vale em todos os que estiverem neste computador.` }

  it('skills add with -a claude-code becomes -a cursor or -a codex; the other commands stay', () => {
    expect(steps('emil', 'cursor')).toEqual({ status: 'install', ai: 'cursor', steps: [{ type: 'shell', cwd: BASE, lenient: false, cmd: 'npx -y skills@latest add emilkowalski/skills --skill emil-design-eng -a cursor -g -y' }, shared] })
    expect(steps('reverse', 'codex').steps.map((s) => (s.type === 'shell' ? s.cmd : s.type))).toEqual(['uv tool install reverse-api-engineer', 'npx -y skills add kalil0321/reverse-api-engineer -a codex -g -y', 'msg'])
  })

  it('every other AI gets the id the skills CLI knows it by; Antigravity has its own folder, so no note about sharing', () => {
    for (const ai of INSTALL_AIS.filter((x): x is OtherAi => x !== 'claude')) {
      const r = steps('emil', ai)
      expect(r.status, ai).toBe('install')
      expect(r.steps[0], ai).toMatchObject({ type: 'shell', cmd: `npx -y skills@latest add emilkowalski/skills --skill emil-design-eng -a ${SKILLS_AGENT[ai]} -g -y` })
      expect(r.steps.slice(1), ai).toEqual(ai === 'antigravity' ? [] : [shared])
    }
    // skills 1.9.1 sends `-a windsurf` to a folder Windsurf's docs no longer list.
    expect([SKILLS_AGENT.vscode, SKILLS_AGENT.antigravity, SKILLS_AGENT.windsurf]).toEqual(['github-copilot', 'antigravity', 'universal'])
    expect(steps('roblox', 'antigravity').steps).toEqual([expect.objectContaining({ type: 'exec', unlessExists: join(H, '.gemini', 'config', 'skills', 'roblox-game') })])
    expect(steps('roblox', 'opencode').steps[0]).toMatchObject({ unlessExists: join(H, '.agents', 'skills', 'roblox-game') })
  })

  it('no recipe when a command starts with claude, or there is no skills add', () => {
    expect(steps('via-claude', 'cursor')).toEqual({ status: 'skip', ai: 'cursor', steps: [], reason: 'Sem receita para o Cursor' })
    expect(steps('no-skills-add', 'codex').reason).toBe('Sem receita para o Codex')
  })

  // skills add -a cursor -g writes to ~/.agents/skills (the skills CLI's source, not its docs table): the clone goes there too.
  it('skilldir clones into ~/.agents/skills for both AIs, unless the folder exists, and says the folder is shared', () => {
    for (const ai of ['cursor', 'codex'] as const) {
      const dest = join(H, '.agents', 'skills', 'roblox-game')
      expect(steps('roblox', ai).steps).toEqual([{ type: 'exec', file: 'git', args: ['clone', '--depth', '1', 'https://github.com/a/roblox', dest], cwd: BASE, unlessExists: dest, cloneOf: 'https://github.com/a/roblox' }, shared])
    }
  })

  it('with pinning on, the skilldir clone goes to the analyzed commit, as in Claude Code (install-plan.md R25)', () => {
    const commit = 'a'.repeat(40)
    const m = { ...index.byId['roblox']!, repo: 'a/roblox', security: { commit } } as unknown as Parameters<typeof itemSteps>[0]
    const dest = join(H, '.agents', 'skills', 'roblox-game')
    const r = itemSteps(m, { os: 'linux', base: BASE, home: H, torch: 'cpu', seen: new Set(), join, ai: 'cursor', pinCommits: true })
    expect(r.steps.map((s) => (s.type === 'exec' ? s.args.slice(0, 2).join(' ') : s.type))).toEqual(['clone --depth', 'fetch --depth', 'checkout --detach', 'msg'])
    expect(r.steps[1]).toMatchObject({ cwd: dest, afterClone: dest })
  })
})

describe('connectors (R12)', () => {
  it('claude mcp add -- <command> becomes an mcp step; on Windows npx runs through cmd /c', () => {
    expect(steps('playwright', 'cursor').steps).toEqual([{ type: 'mcp', ai: 'cursor', name: 'playwright', config: { command: 'npx', args: ['@playwright/mcp@latest'] } }])
    expect(steps('playwright', 'codex', 'win').steps).toEqual([{ type: 'mcp', ai: 'codex', name: 'playwright', config: { command: 'cmd', args: ['/c', 'npx', '@playwright/mcp@latest'] } }])
  })

  it('--transport http gives a url in both AIs; sse only in Cursor', () => {
    for (const ai of ['cursor', 'codex'] as const) expect(steps('supabase', ai).steps).toEqual([{ type: 'mcp', ai, name: 'supabase', config: { url: 'https://mcp.supabase.com/mcp' } }])
    expect(steps('burp', 'cursor').steps).toEqual([{ type: 'mcp', ai: 'cursor', name: 'burp', config: { url: 'http://127.0.0.1:9876' } }])
    expect(steps('burp', 'codex')).toMatchObject({ status: 'skip', reason: 'Sem receita para o Codex' })
  })

  it('sse goes to the AIs that read it, named where their file names the transport, and has no recipe in the others', () => {
    const url = 'http://127.0.0.1:9876'
    for (const ai of ['vscode', 'gemini-cli', 'windsurf'] as const) {
      expect(steps('burp', ai).steps, ai).toEqual([{ type: 'mcp', ai, name: 'burp', config: { url, type: 'sse' } }])
      expect(steps('supabase', ai).steps, ai).toEqual([{ type: 'mcp', ai, name: 'supabase', config: { url: 'https://mcp.supabase.com/mcp' } }])
    }
    for (const ai of ['antigravity', 'opencode'] as const) expect(steps('burp', ai).status, ai).toBe('skip')
    expect(steps('burp', 'antigravity').reason).toBe('Sem receita para o Antigravity')
  })

  it('the other commands stay; a flag beyond --scope and --transport, a plugin or an info item has no recipe', () => {
    expect(steps('jadx', 'cursor').steps.map((s) => s.type)).toEqual(['shell', 'mcp'])
    expect(steps('with-env', 'cursor').status).toBe('skip')
    expect(steps('via-plugin', 'codex').status).toBe('skip')
    expect(steps('info-mcp', 'cursor').status).toBe('skip')
  })

  it("the catalog's mcp field wins over the command", () => {
    expect(steps('field', 'cursor').steps).toEqual([{ type: 'mcp', ai: 'cursor', name: 'field', config: { command: 'npx', args: ['field-mcp@1.2.3'] } }])
  })

  it('the switches of the command go with the mcp field, and one that cannot be read leaves the item with no recipe', () => {
    const mcp = { command: 'npx', args: ['-y', 'x@1.2.3'] }
    const line = (flags: string) => ({ mcp, i: { c: [`claude mcp add ${flags}--scope user x -- npx -y x@1.2.3`] } })
    expect(catalogServer(line('--env A_B=0 --env C=off '))).toEqual({ ...mcp, env: { A_B: '0', C: 'off' } })
    expect(catalogServer(line(''))).toEqual(mcp)
    expect(catalogServer({ mcp, i: {} })).toEqual(mcp)
    for (const flags of ['--env KEY=sk-123 ', '-e A=0 ', '--env=A=0 ', '--env A ', '--env A=0 B=0 ']) expect(catalogServer(line(flags)), flags).toBeNull()
    expect(catalogServer({ mcp: { url: 'https://a.example/mcp' }, i: {} })).toEqual({ url: 'https://a.example/mcp' })
    expect(launchWords({ ...mcp, env: { A: '0' } })).toEqual(['A=0', 'npx', '-y', 'x@1.2.3'])
    expect(readMcpAdd('claude mcp add --env A=0 --scope user --transport http x https://a.example/mcp')).toBeNull()
  })

  it('comfyui-mcp goes to every AI with the panel and the self-update off', () => {
    const real = normalizeCatalog(JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'data', 'catalog.json'), 'utf8')) as Catalog)
    const m = real.items.find((x) => x.id === 'comfyui-mcp')!
    const env = { COMFYUI_MCP_PANEL_AUTOINSTALL: '0', COMFYUI_MCP_AUTOUPDATE: '0' }
    const flags = '--env COMFYUI_MCP_PANEL_AUTOINSTALL=0 --env COMFYUI_MCP_AUTOUPDATE=0'
    for (const os of ['linux', 'mac', 'win'] as const) {
      const plan = (ai: InstallAi) => buildPlan([m.id], real, indexCatalog(real), { os, base: BASE, home: H, join, ai, hasPrereq: () => true }).items.find((x) => x.m.id === m.id)!.steps
      expect(plan('claude').map((s) => (s.type === 'shell' ? s.cmd : s.type))).toEqual([expect.stringContaining(`claude mcp add ${flags} --scope user comfyui -- `)])
      for (const ai of INSTALL_AIS.filter((x) => x !== 'claude')) expect(plan(ai)).toEqual([expect.objectContaining({ type: 'mcp', name: 'comfyui', config: expect.objectContaining({ command: os === 'win' ? 'cmd' : 'npx', env }) })])
    }
  })

  it('readMcpAdd and splitWords read only the shapes of R12', () => {
    expect(readMcpAdd('claude mcp add --scope user x -- npx -y "a b"')).toEqual({ name: 'x', transport: 'stdio', config: { command: 'npx', args: ['-y', 'a b'] } })
    expect(readMcpAdd('claude mcp add x -- npx a')).toBeNull()
    expect(readMcpAdd('claude mcp add --scope project x -- npx a')).toBeNull()
    expect(readMcpAdd('claude mcp add --scope user --transport http x https://a/mcp extra')).toBeNull()
    expect(readMcpAdd('claude mcp add --scope user --transport http x --header "A: b" https://a')).toBeNull()
    expect(splitWords('a "b c" \'d\' ""')).toEqual(['a', 'b c', 'd', ''])
    expect(splitWords('a "b')).toBeNull()
  })
})

describe('plan (R10, R14)', () => {
  it('plugin and mod in another AI are skipped with the Claude Code reason; other kinds keep their steps and get no AI', () => {
    for (const id of ['hud', 'skin']) expect(steps(id, 'codex')).toEqual({ status: 'skip', ai: 'codex', steps: [], reason: 'Sem receita para o Codex: só no Claude Code' })
    expect(steps('tool', 'cursor')).toEqual({ ...steps('tool', 'claude'), ai: null })
    expect(steps('tool', 'claude').ai).toBeNull()
  })

  it('with claude (or no ai) the plan is the Claude Code one, step by step', () => {
    const ids = cat.items.map((m) => m.id)
    const opts = { os: 'win' as const, base: BASE, home: H, join, hasPrereq: () => false, has: () => true }
    const before = buildPlan(ids, cat, index, opts)
    const claude = buildPlan(ids, cat, index, { ...opts, ai: 'claude' })
    expect(claude).toEqual(before)
    expect(claude.ai).toBe('claude')
    expect(claude.items.find((it) => it.m.id === 'roblox')!.steps[0]).toMatchObject({ unlessExists: join(H, '.claude', 'skills', 'roblox-game') })
    expect(claude.items.filter((it) => it.ai === 'claude').map((it) => it.m.id)).toEqual(ids.filter((id) => id !== 'tool'))
  })

  it('an item with a Cursor or Codex recipe does not pull Claude Code', () => {
    const plan = buildPlan(['supabase', 'jadx', 'hud'], cat, index, { os: 'linux', base: BASE, home: H, join, ai: 'cursor', hasPrereq: () => false })
    expect(plan.prereqs.map((p) => p.id)).toEqual(['git', 'uv'])
    expect(plan.installsClaude).toBe(false)
    expect(buildPlan(['supabase'], cat, index, { os: 'linux', base: BASE, home: H, join, hasPrereq: () => false }).installsClaude).toBe(true)
  })

  it('the recipe module runs in the browser: no node: import', () => {
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'ai-recipe.ts'), 'utf8')
    expect(src).not.toMatch(/from ['"]node:/)
  })
})
