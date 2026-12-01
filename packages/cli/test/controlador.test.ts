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
import { createTools, listaDeFerramentas, podar, TOOLS } from '../src/mcp/tools.ts'

const MAIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main.ts')
const { catalog } = loadCliCatalog()

/** Runs the real terminal with the fake folder as the home folder and the fake project as the current folder. */
function rodar(casa: ReturnType<typeof createFakeHome>, ...args: string[]) {
  const env = { ...process.env, NO_COLOR: '1', HOME: casa.home, USERPROFILE: casa.home, CLAUDE_CONFIG_DIR: '', CODEX_HOME: '', ENABLE_TOOL_SEARCH: '', SPECIALIST_CATALOG_URL: '' }
  const p = spawnSync(process.execPath, [MAIN, ...args], { encoding: 'utf8', env, cwd: casa.projeto, timeout: 60000 })
  return { code: p.status, out: p.stdout, err: p.stderr }
}

describe('argumentos', () => {
  it('comandos e opções novos, com apelidos em inglês', () => {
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

  it('--ia e o nome do cliente MCP viram a IA certa', () => {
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

describe('conector MCP: modo compacto', { timeout: 30000 }, () => {
  it('tools/list curto: descrições pequenas e sem as dos parâmetros', async () => {
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }) })
    const normal: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, tools, 'v1')
    const curto: any = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, tools, 'v1', { compacto: true })
    expect(curto.result.tools.map((t: any) => t.name)).toEqual(TOOLS.map((t) => t.name))
    for (const n of ['achar_skills', 'carregar_skill', 'ativar_perfil']) expect(curto.result.tools.map((t: any) => t.name)).toContain(n)
    const tamanho = (x: unknown) => JSON.stringify(x).length
    expect(tamanho(curto.result.tools)).toBeLessThan(tamanho(normal.result.tools) * 0.6)
    expect(JSON.stringify(curto.result.tools)).not.toContain('"description":"Words to search')
    // The curta field is ours only: it does not go to the client.
    expect(normal.result.tools.every((t: any) => Object.keys(t).sort().join() === 'description,inputSchema,name')).toBe(true)
    expect(listaDeFerramentas(true).find((t) => t.name === 'install_plan')!.description).toMatch(/advancedUse/)
  })

  it('resposta curta: sem recuo, sem nulos e sem campos vazios, mas com os avisos', async () => {
    expect(podar({ a: null, b: '', c: [], d: {}, e: false, f: 0, tip: 'x', g: { h: null, i: 1 }, securityCheck: { x: 1 } })).toEqual({ e: false, f: 0, g: { i: 1 } })
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }) })
    const chamar = (compacto: boolean) => handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'search_catalog', arguments: { query: 'roblox' } } }, tools, 'v1', { compacto }) as Promise<any>
    const normal = (await chamar(false)).result.content[0].text
    const curto = (await chamar(true)).result.content[0].text
    expect(curto).not.toContain('\n')
    expect(curto.length).toBeLessThan(normal.length)
    expect(JSON.parse(curto).items[0].id).toBe(JSON.parse(normal).items[0].id)
    const avancado = catalog.itens.find((m) => m.avancado)!
    const plano = JSON.parse(((await handleMessage({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'install_plan', arguments: { ids: [avancado.id] } } }, tools, 'v1', { compacto: true })) as any).result.content[0].text)
    expect(plano.advancedUse.mustShowUser).toMatch(/explicit yes/)
  })
})

describe('conector MCP: achar, carregar e ativar perfil', { timeout: 30000 }, () => {
  it('a IA vem do initialize; achar_skills acha na biblioteca e carregar_skill devolve as instruções', async () => {
    const casa = createFakeHome()
    const ctl = criarControlador({ home: casa.home, projeto: casa.projeto, env: {}, os: 'linux', catalog })
    ctl.guardar(['remotion-video', 'vid@mkt'], { ia: 'claude' })
    ctl.guardar(['cursor-web'], { ia: 'cursor' })
    let ia: 'claude' | 'cursor' | 'codex' | null = null
    const tools = createTools({ catalog, os: 'linux', lang: 'en', detect: () => ({ os: 'linux', brand: '', vram: null, ram: null }), controlador: () => ctl, ia: () => ia })
    const opcoes = { compacto: true, cliente: (n: string | undefined) => (ia = iaDoCliente(n)) }
    const chamar = async (name: string, args: Record<string, unknown>) => JSON.parse(((await handleMessage({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name, arguments: args } }, tools, 'v1', opcoes)) as any).result.content[0].text)

    // Before initialize the client is unknown: nothing changes and the response lists the supported clients.
    const foto = () => snapshot(casa.raiz, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
    const antes = foto()
    const semInit = { ativar: await chamar('ativar_perfil', { nome: 'video' }), achar: await chamar('achar_skills', { tarefa: 'video with captions' }), carregar: await chamar('carregar_skill', { id: 'claude:skill:remotion-video' }) }
    expect(semInit.ativar.error).toMatch(/claude-code.*cursor.*codex/)
    // In compact mode the empty list is pruned; without it, itens: [] and the warning come out.
    expect(await tools.achar_skills!({ tarefa: 'video with captions' })).toMatchObject({ itens: [], aviso: expect.stringMatching(/claude-code.*cursor.*codex/) })
    expect(semInit.achar.aviso).toMatch(/claude-code.*cursor.*codex/)
    expect(semInit.carregar.error).toMatch(/claude-code.*cursor.*codex/)
    expect(foto()).toEqual(antes)
    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'xyz' } } }, tools, 'v1', opcoes)
    expect((await chamar('ativar_perfil', { nome: 'video' })).error).toMatch(/claude-code/)
    expect((await chamar('achar_skills', { tarefa: 'video' })).aviso).toMatch(/cursor/)
    expect(foto()).toEqual(antes)

    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'claude-code' } } }, tools, 'v1', opcoes)
    const achou = await chamar('achar_skills', { tarefa: 'video with captions' })
    expect(achou.itens.map((i: any) => i.id)).toEqual(expect.arrayContaining(['claude:skill:remotion-video', 'claude:skill:vid:subtitles']))
    expect(achou.perfil).toBe('video')
    const skill = await chamar('carregar_skill', { id: 'claude:skill:remotion-video' })
    expect(skill.instrucoes).toMatch(/Instruções de remotion-video/)
    expect(skill.arquivos).toEqual(['rules/timing.md'])
    expect((await chamar('carregar_skill', {})).error).toBeTruthy()
    expect((await chamar('achar_skills', { tarefa: '' })).error).toBeTruthy()

    // Cursor asks: it sees its own library.
    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'cursor-vscode' } } }, tools, 'v1', opcoes)
    expect((await chamar('achar_skills', { tarefa: 'tailwind landing page' })).itens[0].id).toBe('cursor:skill:cursor-web')

    await handleMessage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { clientInfo: { name: 'claude-code' } } }, tools, 'v1', opcoes)
    // The connector never changes the disk: it returns what the profile would enable and stash, and the command the user runs (R4).
    const antesDoPerfil = foto()
    const perfil = await chamar('ativar_perfil', { nome: 'video' })
    expect(perfil.perfil).toBe('video')
    expect(perfil.ligados).toContain('claude:skill:remotion-video')
    expect(perfil.guardados).toBeGreaterThan(0)
    expect(perfil.economia).toBeDefined()
    expect(perfil.comando).toBe('specialist-agent perfil video')
    expect(perfil.voltar).toBeUndefined()
    expect(perfil.confirmado).toBeUndefined()
    // "confirmado: true" does not exist: the AI does not confirm for them.
    const tentou = await chamar('ativar_perfil', { nome: 'video', confirmado: true })
    expect(tentou.comando).toBe('specialist-agent perfil video')
    expect(foto()).toEqual(antesDoPerfil)
    expect(existsSync(join(casa.home, '.claude', 'skills', 'remotion-video', 'SKILL.md'))).toBe(false)
    expect(existsSync(join(casa.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'))).toBe(true)
    expect(ctl.biblioteca.ler().perfis).toEqual({})
    expect((await chamar('ativar_perfil', { nome: 'nao-existe' })).error).toMatch(/Perfil desconhecido/)
  })
})

describe('terminal: contexto, biblioteca e perfil', { timeout: 120000 }, () => {
  it('contexto mostra uma tabela por IA, o total e onde economizar', () => {
    const casa = createFakeHome()
    const r = rodar(casa, 'contexto')
    expect(r.code).toBe(0)
    for (const t of ['Claude Code', 'Cursor', 'Codex', 'Sempre carregado', 'remotion-video', 'Para gastar menos', 'biblioteca guardar cursor:mcp:figma']) expect(r.out).toContain(t)
    const so = rodar(casa, 'contexto', '--ia', 'codex')
    expect(so.out).toContain('Codex')
    expect(so.out).not.toContain('Cursor  ')
    expect(rodar(casa, 'contexto', 'x').code).toBe(1)
  })

  it('perfil liga e desliga, e --restaurar deixa tudo como antes', () => {
    const casa = createFakeHome()
    const foto = () => snapshot(casa.raiz, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
    const antes = foto()
    const sim = rodar(casa, 'perfil', 'video', '--simular')
    expect(sim.out).toMatch(/simulação/)
    expect(foto()).toEqual(antes)
    const p = rodar(casa, 'perfil', 'video')
    expect(p.code).toBe(0)
    expect(p.out).toMatch(/Guarda \(\d+\)/)
    expect(existsSync(join(casa.home, '.claude', 'skills', 'frontend-ui'))).toBe(false)
    expect(existsSync(join(casa.home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md'))).toBe(true)
    expect(rodar(casa, 'biblioteca').out).toContain('claude:skill:frontend-ui')
    expect(rodar(casa, 'contexto', '--ia', 'claude').out).toContain('perfil: video')
    expect(rodar(casa, 'perfil').out).toMatch(/ativo Claude Code: video/)
    const volta = rodar(casa, 'perfil', '--restaurar')
    expect(volta.out).toContain('Voltou ao que era antes dos perfis')
    expect(foto()).toEqual(antes)
    expect(rodar(casa, 'perfil', 'xyz').code).toBe(1)
  })

  it('biblioteca sem --ia confere os alvos: inexistente ou ambíguo sai com 1 e nada muda (R13)', () => {
    const casa = createFakeHome()
    const foto = () => snapshot(casa.raiz, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
    const antes = foto()
    const inexistente = rodar(casa, 'biblioteca', 'guardar', 'frontend-ui', 'nao-existe')
    expect(inexistente.code).toBe(1)
    expect(inexistente.out + inexistente.err).toContain('Não achei "nao-existe"')
    expect(foto()).toEqual(antes)
    expect(existsSync(join(casa.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'))).toBe(true)
    expect(rodar(casa, 'biblioteca', 'devolver', 'frontend-ui').code).toBe(1)
    writeFileSync(join(casa.home, '.claude', 'commands', 'frontend-ui.md'), '---\ndescription: Abre a UI\n---\n\nAbra.\n')
    const ambiguo = rodar(casa, 'biblioteca', 'guardar', 'remotion-video', 'frontend-ui')
    expect(ambiguo.code).toBe(1)
    expect(ambiguo.out + ambiguo.err).toContain('claude:comando:frontend-ui, claude:skill:frontend-ui')
    expect(existsSync(join(casa.home, '.claude', 'skills', 'remotion-video', 'SKILL.md'))).toBe(true)
    // A target that exists only in one AI applies only to it.
    expect(rodar(casa, 'biblioteca', 'guardar', 'cursor-web', 'blender').code).toBe(0)
    expect(existsSync(join(casa.home, '.cursor', 'skills', 'cursor-web'))).toBe(false)
  })

  it('biblioteca guarda e devolve pelo nome, e fixar vale para os perfis', () => {
    const casa = createFakeHome()
    const toml = readFileSync(join(casa.home, '.codex', 'config.toml'), 'utf8')
    expect(rodar(casa, 'biblioteca', 'guardar', 'blender', '--ia', 'codex').code).toBe(0)
    expect(readFileSync(join(casa.home, '.codex', 'config.toml'), 'utf8')).toMatch(/\[mcp_servers\.blender\]\nenabled = false/)
    expect(rodar(casa, 'biblioteca', 'devolver', 'blender', '--ia', 'codex').code).toBe(0)
    expect(readFileSync(join(casa.home, '.codex', 'config.toml'), 'utf8')).toBe(toml)
    expect(rodar(casa, 'biblioteca', 'guardar').code).toBe(1)
    expect(rodar(casa, 'biblioteca', 'jogar').code).toBe(1)
    expect(rodar(casa, 'perfil', 'fixar', 'caveman').out).toContain('caveman')
    rodar(casa, 'perfil', 'dados')
    expect(existsSync(join(casa.home, '.claude', 'skills', 'caveman', 'SKILL.md'))).toBe(true)
  })
})
