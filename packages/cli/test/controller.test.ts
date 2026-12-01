// The controller in the terminal (contexto, biblioteca, perfil) and in the MCP connector (achar_skills, carregar_skill,
// ativar_perfil, --compacto). Everything in a fake home folder: the real ~/.claude, ~/.cursor and ~/.codex
// are not touched.
import { describe, expect, it } from 'vitest'
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { criarControlador } from '@specialist-agent/core/node/controlador/controlador'
import { snapshot, createFakeHome } from '../../core/test/fake-home.ts'
import { checkFlags, parseArgs, UsageError, COMMANDS } from '../src/args.ts'
import { iaDoCliente, lerIa } from '../src/controlador.ts'
import { loadCliCatalog } from '../src/context.ts'
import { handleMessage } from '../src/mcp/server.ts'
import { createTools, toolList, prune, TOOLS } from '../src/mcp/tools.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
const { catalog } = loadCliCatalog()

/** Runs the real terminal with the fake folder as the home folder and the fake project as the current folder. */
function run(fakeHome: ReturnType<typeof createFakeHome>, ...args: string[]) {
  const env = { ...process.env, NO_COLOR: '1', HOME: fakeHome.home, USERPROFILE: fakeHome.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', ENABLE_TOOL_SEARCH: '', SPECIALIST_CATALOG_URL: '' }
  const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd: fakeHome.projeto, timeout: 60000 })
  return { code: p.status, out: p.stdout, err: p.stderr }
}

describe('arguments', () => {
  it('new commands and flags, with English aliases', () => {
    expect(COMMANDS.contexto).toBe('contexto')
    expect(COMMANDS.context).toBe('contexto')
    expect(COMMANDS.library).toBe('biblioteca')
    expect(COMMANDS.profile).toBe('perfil')
    expect(parseArgs(['perfil', 'video', '--ia', 'cursor', '--simular']).flags).toEqual({ ia: 'cursor', simular: true })
    expect(parseArgs(['mcp', '--compact']).flags).toEqual({ compacto: true })
    expect(() => checkFlags('mcp', { compacto: true })).not.toThrow()
    expect(() => checkFlags('contexto', { restaurar: true })).toThrow(UsageError)
    expect(() => parseArgs(['contexto', '--ia'])).toThrow(/Falta o valor/)
  })

  it('--ia and the MCP client name become the right AI', () => {
    expect(lerIa(undefined)).toBeUndefined()
    expect(lerIa('Claude-Code')).toBe('claude')
    expect(lerIa('all')).toBe('todas')
    expect(() => lerIa('chatgpt')).toThrow(/IA desconhecida/)
    expect(iaDoCliente('claude-code')).toBe('claude')
    expect(iaDoCliente('cursor-vscode')).toBe('cursor')
    expect(iaDoCliente('codex-mcp-client')).toBe('codex')
    // Without initialize, or with another name, the client is unknown: it never becomes Claude Code by default (R5).
    expect(iaDoCliente(undefined)).toBeNull()
    expect(iaDoCliente('xyz')).toBeNull()
    expect(iaDoCliente('')).toBeNull()
  })
})

describe('MCP connector: compact mode', { timeout: 30000 }, () => {
  it('short tools/list: small descriptions and none for the parameters', async () => {
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }) })
    const normal: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, tools, 'v1')
    const short: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, tools, 'v1', { compacto: true })
    expect(short.result.tools.map((t: any) => t.name)).toEqual(TOOLS.map((t) => t.name))
    for (const n of ['achar_skills', 'carregar_skill', 'ativar_perfil']) expect(short.result.tools.map((t: any) => t.name)).toContain(n)
    const size = (x: unknown) => JSON.stringify(x).length
    expect(size(short.result.tools)).toBeLessThan(size(normal.result.tools) * 0.6)
    expect(JSON.stringify(short.result.tools)).not.toContain('"description":"Words to search')
    // The curta field is ours only: it does not go to the client.
    expect(normal.result.tools.every((t: any) => Object.keys(t).sort().join() === 'description,inputSchema,name')).toBe(true)
    expect(toolList(true).find((t) => t.name === 'install_plan')!.description).toMatch(/advancedUse/)
  })

  it('short answer: no indentation, no nulls and no empty fields, but with the warnings', async () => {
    expect(prune({ a: null, b: '', c: [], d: {}, e: false, f: 0, tip: 'x', g: { h: null, i: 1 }, securityCheck: { x: 1 } })).toEqual({ e: false, f: 0, g: { i: 1 } })
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }) })
    const call = (compacto: boolean) => handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_catalog', arguments: { query: 'roblox' } } }, tools, 'v1', { compacto }) as Promise<any>
    const normal = (await call(false)).result.content[0].text
    const short = (await call(true)).result.content[0].text
    expect(short).not.toContain('\n')
    expect(short.length).toBeLessThan(normal.length)
    expect(JSON.parse(short).items[0].id).toBe(JSON.parse(normal).items[0].id)
    const advanced = catalog.itens.find((m) => m.avancado)!
    const plan = JSON.parse(((await handleMessage({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'install_plan', arguments: { ids: [advanced.id] } } }, tools, 'v1', { compacto: true })) as any).result.content[0].text)
    expect(plan.advancedUse.mustShowUser).toMatch(/explicit yes/)
  })
})

describe('MCP connector: find, load and activate a profile', { timeout: 30000 }, () => {
  it('the AI comes from initialize; achar_skills finds in the library and carregar_skill returns the instructions', async () => {
    const fakeHome = createFakeHome()
    const ctl = criarControlador({ home: fakeHome.home, projeto: fakeHome.projeto, env: {}, os: 'linux', catalog })
    ctl.guardar(['remotion-video', 'vid@mkt'], { ia: 'claude' })
    ctl.guardar(['cursor-web'], { ia: 'cursor' })
    let ai: 'claude' | 'cursor' | 'codex' | null = null
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), controlador: () => ctl, ia: () => ai })
    const options = { compacto: true, cliente: (n: string | undefined) => (ai = iaDoCliente(n)) }
    const call = async (name: string, args: Record<string, unknown>) => JSON.parse(((await handleMessage({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name, arguments: args } }, tools, 'v1', options)) as any).result.content[0].text)

    // Before initialize the client is unknown: nothing changes and the response lists the supported clients.
    const photo = () => snapshot(fakeHome.raiz, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
    const before = photo()
    const noInit = { ativar: await call('ativar_perfil', { nome: 'video' }), achar: await call('achar_skills', { tarefa: 'video with captions' }), carregar: await call('carregar_skill', { id: 'claude:skill:remotion-video' }) }
    expect(noInit.ativar.error).toMatch(/claude-code.*cursor.*codex/)
    // In compact mode the empty list is pruned; without it, itens: [] and the warning come out.
    expect(await tools.achar_skills!({ tarefa: 'video with captions' })).toMatchObject({ itens: [], aviso: expect.stringMatching(/claude-code.*cursor.*codex/) })
    expect(noInit.achar.aviso).toMatch(/claude-code.*cursor.*codex/)
    expect(noInit.carregar.error).toMatch(/claude-code.*cursor.*codex/)
    expect(photo()).toEqual(before)
    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'xyz' } } }, tools, 'v1', options)
    expect((await call('ativar_perfil', { nome: 'video' })).error).toMatch(/claude-code/)
    expect((await call('achar_skills', { tarefa: 'video' })).aviso).toMatch(/cursor/)
    expect(photo()).toEqual(before)

    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-code' } } }, tools, 'v1', options)
    const found = await call('achar_skills', { tarefa: 'video with captions' })
    expect(found.itens.map((i: any) => i.id)).toEqual(expect.arrayContaining(['claude:skill:remotion-video', 'claude:skill:vid:subtitles']))
    expect(found.perfil).toBe('video')
    const skill = await call('carregar_skill', { id: 'claude:skill:remotion-video' })
    expect(skill.instrucoes).toMatch(/Instruções de remotion-video/)
    expect(skill.arquivos).toEqual(['rules/timing.md'])
    expect((await call('carregar_skill', {})).error).toBeTruthy()
    expect((await call('achar_skills', { tarefa: '' })).error).toBeTruthy()

    // Cursor asks: it sees its own library.
    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'cursor-vscode' } } }, tools, 'v1', options)
    expect((await call('achar_skills', { tarefa: 'tailwind landing page' })).itens[0].id).toBe('cursor:skill:cursor-web')

    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'claude-code' } } }, tools, 'v1', options)
    // The connector never changes the disk: it returns what the profile would enable and stash, and the command the user runs (R4).
    const beforeProfile = photo()
    const profile = await call('ativar_perfil', { nome: 'video' })
    expect(profile.perfil).toBe('video')
    expect(profile.ligados).toContain('claude:skill:remotion-video')
    expect(profile.guardados).toBeGreaterThan(0)
    expect(profile.economia).toBeDefined()
    expect(profile.comando).toBe('specialist-agent perfil video')
    expect(profile.voltar).toBeUndefined()
    expect(profile.confirmado).toBeUndefined()
    // "confirmado: true" does not exist: the AI does not confirm for them.
    const tried = await call('ativar_perfil', { nome: 'video', confirmado: true })
    expect(tried.comando).toBe('specialist-agent perfil video')
    expect(photo()).toEqual(beforeProfile)
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'remotion-video', 'SKILL.md'))).toBe(false)
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'))).toBe(true)
    expect(ctl.biblioteca.ler().perfis).toEqual({})
    expect((await call('ativar_perfil', { nome: 'nao-existe' })).error).toMatch(/Perfil desconhecido/)
  })
})

describe('terminal: context, library and profile', { timeout: 120000 }, () => {
  it('context shows a table per AI, the total and where to save', () => {
    const fakeHome = createFakeHome()
    const r = run(fakeHome, 'contexto')
    expect(r.code).toBe(0)
    for (const t of ['Claude Code', 'Cursor', 'Codex', 'Sempre carregado', 'remotion-video', 'Para gastar menos', 'biblioteca guardar cursor:mcp:figma']) expect(r.out).toContain(t)
    const only = run(fakeHome, 'contexto', '--ia', 'codex')
    expect(only.out).toContain('Codex')
    expect(only.out).not.toContain('Cursor  ')
    expect(run(fakeHome, 'contexto', 'x').code).toBe(1)
  })

  it('profile enables and disables, and --restaurar leaves everything as before', () => {
    const fakeHome = createFakeHome()
    const photo = () => snapshot(fakeHome.raiz, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
    const before = photo()
    const yes = run(fakeHome, 'perfil', 'video', '--simular')
    expect(yes.out).toMatch(/simulação/)
    expect(photo()).toEqual(before)
    const p = run(fakeHome, 'perfil', 'video')
    expect(p.code).toBe(0)
    expect(p.out).toMatch(/Guarda \(\d+\)/)
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'frontend-ui'))).toBe(false)
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md'))).toBe(true)
    expect(run(fakeHome, 'biblioteca').out).toContain('claude:skill:frontend-ui')
    expect(run(fakeHome, 'contexto', '--ia', 'claude').out).toContain('perfil: video')
    expect(run(fakeHome, 'perfil').out).toMatch(/ativo Claude Code: video/)
    const rollback = run(fakeHome, 'perfil', '--restaurar')
    expect(rollback.out).toContain('Voltou ao que era antes dos perfis')
    expect(photo()).toEqual(before)
    expect(run(fakeHome, 'perfil', 'xyz').code).toBe(1)
  })

  it('library without --ia checks the targets: nonexistent or ambiguous exits with 1 and nothing changes (R13)', () => {
    const fakeHome = createFakeHome()
    const photo = () => snapshot(fakeHome.raiz, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
    const before = photo()
    const nonexistent = run(fakeHome, 'biblioteca', 'guardar', 'frontend-ui', 'nao-existe')
    expect(nonexistent.code).toBe(1)
    expect(nonexistent.out + nonexistent.err).toContain('Não achei "nao-existe"')
    expect(photo()).toEqual(before)
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'))).toBe(true)
    expect(run(fakeHome, 'biblioteca', 'devolver', 'frontend-ui').code).toBe(1)
    writeFileSync(join(fakeHome.home, '.claude', 'commands', 'frontend-ui.md'), '---\ndescription: Abre a UI\n---\n\nAbra.\n')
    const ambiguous = run(fakeHome, 'biblioteca', 'guardar', 'remotion-video', 'frontend-ui')
    expect(ambiguous.code).toBe(1)
    expect(ambiguous.out + ambiguous.err).toContain('claude:comando:frontend-ui, claude:skill:frontend-ui')
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'remotion-video', 'SKILL.md'))).toBe(true)
    // A target that exists only in one AI applies only to it.
    expect(run(fakeHome, 'biblioteca', 'guardar', 'cursor-web', 'blender').code).toBe(0)
    expect(existsSync(join(fakeHome.home, '.cursor', 'skills', 'cursor-web'))).toBe(false)
  })

  it('library stashes and restores by name, and pinning applies to the profiles', () => {
    const fakeHome = createFakeHome()
    const toml = readFileSync(join(fakeHome.home, '.codex', 'config.toml'), 'utf8')
    expect(run(fakeHome, 'biblioteca', 'guardar', 'blender', '--ia', 'codex').code).toBe(0)
    expect(readFileSync(join(fakeHome.home, '.codex', 'config.toml'), 'utf8')).toMatch(/\[mcp_servers\.blender\]\nenabled = false/)
    expect(run(fakeHome, 'biblioteca', 'devolver', 'blender', '--ia', 'codex').code).toBe(0)
    expect(readFileSync(join(fakeHome.home, '.codex', 'config.toml'), 'utf8')).toBe(toml)
    expect(run(fakeHome, 'biblioteca', 'guardar').code).toBe(1)
    expect(run(fakeHome, 'biblioteca', 'jogar').code).toBe(1)
    expect(run(fakeHome, 'perfil', 'fixar', 'caveman').out).toContain('caveman')
    run(fakeHome, 'perfil', 'dados')
    expect(existsSync(join(fakeHome.home, '.claude', 'skills', 'caveman', 'SKILL.md'))).toBe(true)
  })
})
