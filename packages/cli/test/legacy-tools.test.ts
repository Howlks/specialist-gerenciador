// The 3.2.0 names of the controller's MCP tools (planned/english-names.md, P2): the exact table, that a call to an old name
// always works and answers as the English tool, that tools/list shows the old names only while a router that names them is
// visible to the client's AI, and that no other source file names them. Fake controller and temporary home folders only.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { type ContextController, MANAGER_ROUTER_NAME, managerRouterRule, managerRouterSkill } from '@specialist-agent/core/node/context-controller'
import type { Ai } from 'specialist-context'
import { loadCliCatalog } from '../src/context.ts'
import { LEGACY_TOOLS, currentArgs, legacyRouterVisible } from '../src/mcp/legacy-tools.ts'
import { handleMessage } from '../src/mcp/server.ts'
import { createTools, toolList } from '../src/mcp/tools.ts'
import { tempFolder } from './temp-folder.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const OLD_NAMES = /\b(?:achar_skills|carregar_skill|ativar_perfil)\b/
const { catalog } = loadCliCatalog()

/** Fake controller: records what each tool asked for. */
function fakeController() {
  const calls: unknown[][] = []
  const ctl = {
    find: (task: string, o: unknown) => (calls.push(['find', task, o]), { items: [{ id: 'claude:skill:x', name: 'x', kind: 'skill', summary: 'Does x.', ai: 'claude', enabled: false, score: 1 }], profile: { id: 'video', name: 'Video' } }),
    load: (id: string, o: unknown) => (calls.push(['load', id, o]), { id, name: 'x', kind: 'skill', instructions: 'Do x.' }),
    applyProfile: (name: string, ai: string, o: unknown) => (calls.push(['profile', name, ai, o]), { profile: name, enable: [{ id: 'a' }], store: [{}, {}], savings: 10, restartNeeded: false }),
  }
  return { calls, ctl: ctl as unknown as ContextController }
}

const tools = (ctl: ContextController) => createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), controller: () => ctl, ai: () => 'claude' })

describe('the 3.2.0 tool names', () => {
  it('the table is exactly the 3.2.0 one, and each old name points to a listed English tool', () => {
    expect(LEGACY_TOOLS).toEqual({
      achar_skills: { tool: 'find_skills', params: { tarefa: 'task', limite: 'limit' } },
      carregar_skill: { tool: 'load_skill', params: {} },
      ativar_perfil: { tool: 'activate_profile', params: { nome: 'name' } },
    })
    const names = toolList().map((t) => t.name)
    for (const { tool } of Object.values(LEGACY_TOOLS)) expect(names).toContain(tool)
    for (const old of Object.keys(LEGACY_TOOLS)) expect(names).not.toContain(old)
  })

  it('the old parameters become the English ones; an English one that also came wins; no key reaches a prototype', () => {
    expect(currentArgs('achar_skills', { tarefa: 'video', limite: 3 })).toEqual({ task: 'video', limit: 3 })
    expect(currentArgs('achar_skills', { tarefa: 'old', task: 'new' })).toEqual({ task: 'new' })
    expect(currentArgs('ativar_perfil', { nome: 'video', other: 1 })).toEqual({ name: 'video', other: 1 })
    expect(currentArgs('carregar_skill', { id: 'a' })).toEqual({ id: 'a' })
    expect(currentArgs('__proto__', { nome: 'x' })).toEqual({ nome: 'x' })
    const crafted = currentArgs('achar_skills', JSON.parse('{"__proto__":{"polluted":1},"tarefa":"x"}'))
    expect(Object.getPrototypeOf(crafted)).toBe(Object.prototype)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('a call to an old name always works and answers exactly as the English tool', async () => {
    const { calls, ctl } = fakeController()
    const t = tools(ctl)
    expect(await t.achar_skills!({ tarefa: 'video', limite: 3 })).toEqual(await t.find_skills!({ task: 'video', limit: 3 }))
    expect(calls.slice(-2)).toEqual([
      ['find', 'video', { ai: 'claude', limit: 3 }],
      ['find', 'video', { ai: 'claude', limit: 3 }],
    ])
    expect(await t.carregar_skill!({ id: 'claude:skill:x' })).toEqual(await t.load_skill!({ id: 'claude:skill:x' }))
    expect(await t.ativar_perfil!({ nome: 'video' })).toEqual(await t.activate_profile!({ name: 'video' }))
    expect(calls.at(-1)).toEqual(['profile', 'video', 'claude', { simulate: true }])
    // Through the connector, even when tools/list does not show the old name (no old router).
    const reply: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'achar_skills', arguments: { tarefa: 'video' } } }, t, 'v1', { compacto: true })
    expect(reply.result.isError).toBe(false)
    expect(JSON.parse(reply.result.content[0].text)).toEqual({ items: [{ id: 'claude:skill:x', name: 'x', kind: 'skill', summary: 'Does x.' }], profile: 'video' })
    // An inherited name is not a tool.
    for (const name of ['constructor', '__proto__', 'toString']) {
      const r: any = await handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: {} } }, t, 'v1')
      expect(r.error.code).toBe(-32602)
    }
  })

  it('tools/list shows the old names only when asked, after the English tools, with the old parameters and one short line each', async () => {
    const t = tools(fakeController().ctl)
    const list = async (legacy: boolean, compacto = true) => ((await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, t, 'v1', { compacto, legacyTools: () => legacy })) as any).result.tools as { name: string; description: string; inputSchema: any }[]
    const without = await list(false)
    expect(without.some((x) => OLD_NAMES.test(x.name))).toBe(false)
    const withOld = await list(true)
    expect(withOld.slice(0, without.length)).toEqual(without)
    const extra = withOld.slice(without.length)
    expect(extra.map((x) => [x.name, x.description])).toEqual([
      ['achar_skills', 'Same as find_skills.'],
      ['carregar_skill', 'Same as load_skill.'],
      ['ativar_perfil', 'Same as activate_profile.'],
    ])
    expect(extra.map((x) => [Object.keys(x.inputSchema.properties), x.inputSchema.required])).toEqual([
      [['tarefa', 'limite'], ['tarefa']],
      [['id'], ['id']],
      [['nome'], ['nome']],
    ])
    // The cost for whoever still has an old router: a few hundred characters in compact mode.
    expect(JSON.stringify(extra).length).toBeLessThan(600)
    expect((await list(true, false)).length).toBe(withOld.length)
  })
})

describe('an old router visible to the AI', () => {
  const setup = () => {
    const root = tempFolder('sa-legacy-tools-')
    const env = { home: join(root, 'home'), project: join(root, 'project'), env: {}, os: 'linux' as const }
    mkdirSync(env.project, { recursive: true })
    return env
  }
  const write = (file: string, text: string) => {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
  const OLD_ROUTER = managerRouterSkill().replace('find_skills', 'achar_skills').replace('load_skill', 'carregar_skill')
  const visible = (env: ReturnType<typeof setup>) => Object.fromEntries((['claude', 'cursor', 'codex'] as Ai[]).map((ai) => [ai, legacyRouterVisible(ai, env)]))

  it('nothing, or only the English router: the old names are not listed', () => {
    const env = setup()
    expect(visible(env)).toEqual({ claude: false, cursor: false, codex: false })
    expect(legacyRouterVisible(null, env)).toBe(false)
    write(join(env.home, '.claude', 'skills', MANAGER_ROUTER_NAME, 'SKILL.md'), managerRouterSkill())
    write(join(env.home, '.agents', 'skills', MANAGER_ROUTER_NAME, 'SKILL.md'), managerRouterSkill())
    write(join(env.project, '.cursor', 'rules', `${MANAGER_ROUTER_NAME}.mdc`), managerRouterRule())
    expect(visible(env)).toEqual({ claude: false, cursor: false, codex: false })
  })

  it("an old router counts for each AI that reads its folder: Claude Code's for Claude Code and Cursor, ~/.agents for Codex and Cursor", () => {
    const claude = setup()
    write(join(claude.home, '.claude', 'skills', MANAGER_ROUTER_NAME, 'SKILL.md'), OLD_ROUTER)
    expect(visible(claude)).toEqual({ claude: true, cursor: true, codex: false })
    const codex = setup()
    write(join(codex.home, '.agents', 'skills', MANAGER_ROUTER_NAME, 'SKILL.md'), OLD_ROUTER)
    expect(visible(codex)).toEqual({ claude: false, cursor: true, codex: true })
    const codexOld = setup()
    write(join(codexOld.home, '.codex', 'skills', MANAGER_ROUTER_NAME, 'SKILL.md'), OLD_ROUTER)
    expect(visible(codexOld)).toEqual({ claude: false, cursor: true, codex: true })
    const cursorRule = setup()
    write(join(cursorRule.project, '.cursor', 'rules', `${MANAGER_ROUTER_NAME}.mdc`), managerRouterRule().replace('find_skills', 'achar_skills'))
    expect(visible(cursorRule)).toEqual({ claude: false, cursor: true, codex: false })
  })

  it('a router that cannot be read does not count', () => {
    const env = setup()
    mkdirSync(join(env.home, '.claude', 'skills', MANAGER_ROUTER_NAME, 'SKILL.md'), { recursive: true })
    expect(visible(env)).toEqual({ claude: false, cursor: false, codex: false })
  })
})

describe('the old tool names stay hidden', () => {
  it('no source file, script or user doc names them, except legacy-tools.ts', () => {
    const SCANNED = /^(apps|packages)\/[^/]+\/(src|public|scripts)\/|^scripts\/|^\.github\/|^plugins\/|^\.claude-plugin\/|^(?:(?:apps|packages)\/[^/]+\/)?README\.md$|^docs\/APP\.md$/
    const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter((f) => f && SCANNED.test(f) && f !== 'packages/cli/src/mcp/legacy-tools.ts' && /\.(tsx?|mjs|js|json|ya?ml|md|ps1|sh|html)$/.test(f) && existsSync(join(ROOT, f)))
    expect(files.length).toBeGreaterThan(100)
    expect(files.filter((f) => OLD_NAMES.test(readFileSync(join(ROOT, f), 'utf8')))).toEqual([])
  })
})
