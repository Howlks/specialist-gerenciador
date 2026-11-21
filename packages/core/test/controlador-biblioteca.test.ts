// Biblioteca e perfis: guardar e devolver cada tipo de item, perfil liga e desliga, restauração volta tudo,
// nada é apagado, o roteador entra e sai, achar e carregar sob demanda, e a medida dos conectores.
import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lerToml, tabelaPorCaminho } from '../src/controlador/toml.ts'
import { loadCatalog } from '../src/node/catalog.ts'
import { criarControlador } from '../src/node/controlador/controlador.ts'
import { medirServidor } from '../src/node/controlador/medir.ts'
import { escrever, fotografar, montarCasa } from './casa-falsa.ts'

const { catalog } = loadCatalog({ path: join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), cachePath: null })
const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
const AGORA = () => new Date('2026-11-09T12:00:00Z')

function novo() {
  const casa = montarCasa()
  const ctl = criarControlador({ home: casa.home, projeto: casa.projeto, env: {}, os: 'linux', catalog, agora: AGORA })
  // A foto ignora o que é do próprio Specialist Agent (biblioteca, manifesto, perfis).
  const foto = () => fotografar(casa.raiz, (rel) => rel.startsWith('home/.specialist-agent'))
  return { casa, ctl, foto }
}

const ids = (lista: { id: string }[]) => lista.map((x) => x.id).sort()

describe('biblioteca: guardar e devolver', { timeout: 30000 }, () => {
  it('skill (pasta), agente e comando (arquivo) vão para a biblioteca e voltam iguais', () => {
    const { casa, ctl, foto } = novo()
    const antes = foto()
    const [r] = ctl.guardar(['remotion-video', 'claude:agente:game-designer', 'deploy'], { ia: 'claude' })
    expect(ids(r!.guardar)).toEqual(['claude:agente:game-designer', 'claude:comando:deploy', 'claude:skill:remotion-video'])
    expect(r!.erros).toEqual([])
    expect(existsSync(join(casa.home, '.claude', 'skills', 'remotion-video'))).toBe(false)
    const lib = join(casa.home, '.specialist-agent', 'biblioteca', 'claude')
    expect(readFileSync(join(lib, 'skill', 'remotion-video', 'rules', 'timing.md'), 'utf8')).toBe('Use frames, not seconds.')
    expect(existsSync(join(lib, 'agente', 'game-designer.md'))).toBe(true)
    // Some do contexto, aparece como guardado e o custo cai.
    const resumo = ctl.contexto(['claude'])[0]!
    expect(resumo.itens.find((i) => i.id === 'claude:skill:remotion-video')!.naBiblioteca).toBe(true)
    expect(resumo.biblioteca.itens).toBe(3)
    expect(r!.economia).toBeGreaterThan(0)
    // O roteador entrou com o conector.
    expect(existsSync(join(casa.home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md'))).toBe(true)
    expect(json(join(casa.home, '.claude.json')).mcpServers['specialist-agent'].args).toContain('--compacto')
    const [d] = ctl.devolver([], { ia: 'claude', todos: true })
    expect(ids(d!.ligar)).toEqual(['claude:agente:game-designer', 'claude:comando:deploy', 'claude:skill:remotion-video'])
    // Biblioteca vazia: o roteador e o conector saem, e tudo fica como antes, byte a byte.
    expect(foto()).toEqual(antes)
  })

  it('conector MCP (json): a entrada sai do ~/.claude.json e volta com tudo o que tinha', () => {
    const { casa, ctl, foto } = novo()
    const antes = foto()
    ctl.guardar(['playwright'], { ia: 'claude' })
    const cfg = json(join(casa.home, '.claude.json'))
    expect(cfg.mcpServers.playwright).toBeUndefined()
    expect(cfg.numStartups).toBe(3)
    expect(json(join(casa.home, '.specialist-agent', 'biblioteca', 'claude', 'mcp', 'playwright.json'))).toEqual({ type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] })
    ctl.devolver(['claude:mcp:playwright'])
    expect(foto()).toEqual(antes)
  })

  it('plugin (flag): enabledPlugins = false e volta ao valor de antes', () => {
    const { casa, ctl, foto } = novo()
    const antes = foto()
    ctl.guardar(['vid@mkt'], { ia: 'claude' })
    expect(json(join(casa.home, '.claude', 'settings.json')).enabledPlugins['vid@mkt']).toBe(false)
    const plugin = ctl.universo('claude').find((i) => i.id === 'claude:plugin:vid@mkt')!
    expect(plugin.naBiblioteca).toBe(true)
    expect(plugin.tokens).toBe(0)
    ctl.devolver(['vid@mkt'], { ia: 'claude' })
    expect(foto()).toEqual(antes)
  })

  it('Codex (toml): enabled = false na tabela, e a linha sai na volta', () => {
    const { casa, ctl, foto } = novo()
    const antes = foto()
    ctl.guardar(['codex:mcp:blender'])
    const toml = readFileSync(join(casa.home, '.codex', 'config.toml'), 'utf8')
    expect(tabelaPorCaminho(lerToml(toml), ['mcp_servers', 'blender'])!.valores.enabled).toBe(false)
    expect(toml).toContain('# conectores')
    // O roteador do Codex: skill em ~/.agents/skills e a tabela do conector.
    expect(tabelaPorCaminho(lerToml(toml), ['mcp_servers', 'specialist-agent'])!.valores.args).toContain('--compacto')
    expect(existsSync(join(casa.home, '.agents', 'skills', 'specialist-roteador', 'SKILL.md'))).toBe(true)
    ctl.devolver(['codex:mcp:blender'])
    expect(foto()).toEqual(antes)
  })

  it('Cursor (json do mcp.json e skill própria)', () => {
    const { casa, ctl, foto } = novo()
    const antes = foto()
    ctl.guardar(['figma', 'cursor-web'], { ia: 'cursor' })
    expect(json(join(casa.home, '.cursor', 'mcp.json')).mcpServers.figma).toBeUndefined()
    expect(json(join(casa.home, '.cursor', 'mcp.json')).mcpServers['specialist-agent']).toBeTruthy()
    ctl.devolver([], { ia: 'cursor', todos: true })
    expect(foto()).toEqual(antes)
  })

  it('não mexe no que não é gerenciável e não sobrescreve quem ocupou o lugar', () => {
    const { casa, ctl } = novo()
    expect(() => ctl.guardar(['claude:projeto:skill:proj-skill'], { ia: 'claude' })).toThrow(/Não achei/)
    expect(() => ctl.guardar(['specialist-roteador'], { ia: 'claude' })).toThrow(/Não achei/)
    ctl.guardar(['frontend-ui'], { ia: 'claude' })
    escrever(join(casa.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'), 'outra versão')
    const [r] = ctl.devolver(['frontend-ui'], { ia: 'claude' })
    expect(r!.erros[0]!.erro).toMatch(/já existe outro/)
    expect(readFileSync(join(casa.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'), 'utf8')).toBe('outra versão')
    expect(ctl.universo('claude').filter((i) => i.naBiblioteca).map((i) => i.nome)).toContain('frontend-ui')
  })

  it('se mover falha, a anotação no manifesto sai e o erro aparece', () => {
    const { casa, ctl } = novo()
    const item = ctl.universo('claude').find((i) => i.id === 'claude:skill:sql-helper')!
    rmSync(join(casa.home, '.claude', 'skills', 'sql-helper'), { recursive: true })
    expect(() => ctl.biblioteca.guardar(item)).toThrow()
    expect(ctl.biblioteca.ler().guardados).toEqual([])
  })

  it('--simular não muda nada', () => {
    const { ctl, foto } = novo()
    const antes = foto()
    const [r] = ctl.guardar([], { ia: 'claude', todos: true, simular: true })
    expect(r!.simulado).toBe(true)
    expect(r!.guardar.length).toBeGreaterThan(5)
    expect(foto()).toEqual(antes)
  })
})

describe('perfis: liga, desliga e restaura', { timeout: 30000 }, () => {
  it('perfil video deixa ligado só o que é de vídeo (e os fixos), e a restauração volta tudo', () => {
    const { casa, ctl, foto } = novo()
    const antes = foto()
    ctl.fixar(['caveman'])
    const r = ctl.aplicarPerfil('video', 'claude')
    expect(r.perfil).toBe('video')
    expect(r.erros).toEqual([])
    const guardados = ids(r.guardar)
    for (const id of ['claude:skill:frontend-ui', 'claude:skill:sql-helper', 'claude:agente:game-designer', 'claude:comando:deploy', 'claude:mcp:playwright', 'claude:mcp:postgres']) expect(guardados).toContain(id)
    // Ficam: a skill de vídeo, o plugin de vídeo, o plugin com hooks, a fixa e o que não é gerenciável.
    for (const id of ['claude:skill:remotion-video', 'claude:plugin:vid@mkt', 'claude:plugin:hooky@mkt', 'claude:skill:caveman', 'claude:skill:manual-only']) expect(guardados).not.toContain(id)
    expect(existsSync(join(casa.home, '.claude', 'skills', 'remotion-video', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(casa.projeto, '.claude', 'skills', 'proj-skill', 'SKILL.md'))).toBe(true)
    expect(r.reiniciar).toBe(true)
    expect(r.economia).toBeGreaterThan(0)
    expect(ctl.contexto(['claude'])[0]!.perfil).toBe('video')

    // Trocar de perfil: o de vídeo sai, o de web entra.
    const web = ctl.aplicarPerfil('web', 'claude')
    expect(ids(web.ligar)).toContain('claude:skill:frontend-ui')
    expect(ids(web.guardar)).toContain('claude:skill:remotion-video')

    const volta = ctl.restaurar('claude')!
    expect(volta.erros).toEqual([])
    expect(ctl.contexto(['claude'])[0]!.perfil).toBeNull()
    expect(foto()).toEqual(antes)
    expect(ctl.restaurar('claude')).toBeNull()
  })

  it('a economia do perfil e a da volta se anulam', () => {
    const { ctl } = novo()
    const ida = ctl.aplicarPerfil('video', 'claude')
    const volta = ctl.restaurar('claude')!
    expect(ida.economia).toBeGreaterThan(0)
    expect(volta.economia).toBe(-ida.economia)
    expect(ctl.contexto(['claude'])[0]!.biblioteca).toEqual({ itens: 0, tokens: 0 })
  })

  it('a restauração respeita o que já estava guardado antes do perfil e o que a pessoa guardou depois', () => {
    const { ctl } = novo()
    ctl.guardar(['postgres'], { ia: 'claude' })
    ctl.aplicarPerfil('dados', 'claude')
    // O perfil de dados devolve o postgres; a pessoa guarda o sql-helper na mão.
    expect(ctl.universo('claude').find((i) => i.id === 'claude:mcp:postgres')!.naBiblioteca).toBeFalsy()
    ctl.guardar(['sql-helper'], { ia: 'claude' })
    ctl.restaurar('claude')
    const naBib = ctl.universo('claude').filter((i) => i.naBiblioteca).map((i) => i.id).sort()
    expect(naBib).toEqual(['claude:mcp:postgres', 'claude:skill:sql-helper'])
  })

  it('perfil no Codex usa enabled = false e volta', () => {
    const { ctl, foto } = novo()
    const antes = foto()
    const r = ctl.aplicarPerfil('jogos', 'codex')
    expect(ids(r.guardar)).toEqual(['codex:skill:codex-data'])
    // blender é de jogos (3D): fica ligado.
    expect(ids(r.guardar)).not.toContain('codex:mcp:blender')
    ctl.restaurar('codex')
    expect(foto()).toEqual(antes)
  })

  it('simular mostra o plano sem mudar; perfil desconhecido é erro', () => {
    const { ctl, foto } = novo()
    const antes = foto()
    const r = ctl.aplicarPerfil('video', 'claude', { simular: true })
    expect(r.guardar.length).toBeGreaterThan(0)
    expect(foto()).toEqual(antes)
    expect(ctl.contexto(['claude'])[0]!.perfil).toBeNull()
    expect(() => ctl.aplicarPerfil('nao-existe', 'claude')).toThrow(/Perfil desconhecido/)
  })
})

describe('roteador sob demanda: achar e carregar', { timeout: 30000 }, () => {
  it('acha na biblioteca, com o perfil sugerido, e carrega as instruções', () => {
    const { ctl } = novo()
    ctl.aplicarPerfil('web', 'claude')
    const r = ctl.achar('fazer um vídeo com legenda', { ia: 'claude' })
    expect(r.perfil!.id).toBe('video')
    expect(r.itens.map((i) => i.id)).toContain('claude:skill:remotion-video')
    expect(r.itens.every((i) => !i.ligado)).toBe(true)
    // O que já está ligado não volta (a IA já vê); com todos, volta.
    expect(ctl.achar('react tailwind', { ia: 'claude' }).itens.map((i) => i.id)).not.toContain('claude:skill:frontend-ui')
    expect(ctl.achar('react tailwind', { ia: 'claude', todos: true }).itens[0]!.id).toBe('claude:skill:frontend-ui')

    const s = ctl.carregar('claude:skill:remotion-video', { ia: 'claude' }) as Record<string, unknown>
    expect(s.instrucoes).toBe('# remotion-video\n\nInstruções de remotion-video.')
    expect(s.arquivos).toEqual(['rules/timing.md'])
    expect(String(s.pasta)).toMatch(/biblioteca/)
    const mcp = ctl.carregar('claude:mcp:postgres', { ia: 'claude' }) as Record<string, unknown>
    expect(mcp.comoLigar).toMatch(/biblioteca devolver/)
    expect(ctl.carregar('nada', { ia: 'claude' })).toEqual({ erro: 'Não achei "nada". Use achar_skills primeiro.' })
  })

  it('acha e carrega uma skill de dentro de um plugin desligado', () => {
    const { ctl } = novo()
    ctl.guardar(['vid@mkt'], { ia: 'claude' })
    const r = ctl.achar('subtitles for a video', { ia: 'claude' })
    expect(r.itens[0]!.id).toBe('claude:skill:vid:subtitles')
    const s = ctl.carregar('claude:skill:vid:subtitles', { ia: 'claude' }) as Record<string, unknown>
    expect(s.instrucoes).toMatch(/Instruções de subtitles/)
    const a = ctl.carregar('claude:agente:vid:editor', { ia: 'claude' }) as Record<string, unknown>
    expect(a.nota).toMatch(/subagent/)
  })
})

describe('contexto e recomendações', { timeout: 30000 }, () => {
  it('total por IA, conectores pesados fora do perfil e a medida real', async () => {
    const { casa, ctl } = novo()
    const [claude] = ctl.contexto(['claude'])
    expect(claude!.total).toBe(claude!.itens.reduce((s, i) => s + (i.ligado ? i.tokens : 0), 0))
    expect(ctl.presentes()).toEqual(['claude', 'cursor', 'codex'])
    // Sem medir, o conector do Cursor (esquemas inteiros) aparece como pesado.
    const rec = ctl.recomendacoes(ctl.contexto(['cursor']))
    expect(rec[0]!.comando).toBe('biblioteca guardar cursor:mcp:figma')
    // Mede com um conector falso: o custo vira o real.
    const servidor = join(casa.raiz, 'servidor.mjs')
    escrever(servidor, SERVIDOR_FALSO)
    escrever(join(casa.home, '.claude.json'), { mcpServers: { falso: { command: process.execPath, args: [servidor] } } })
    const medidas = await ctl.medir(['claude'])
    expect(medidas).toEqual([{ nome: 'falso', ferramentas: 2 }])
    const falso = ctl.universo('claude').find((i) => i.id === 'claude:mcp:falso')!
    expect(falso.estimado).toBe(false)
    expect(falso.ferramentas).toEqual(['um', 'dois'])
    // A medida guarda só as ferramentas, nunca a configuração.
    expect(readFileSync(join(casa.home, '.specialist-agent', 'mcp-medidas.json'), 'utf8')).not.toContain('servidor.mjs')
  })

  it('o medidor recusa conector remoto e avisa quando o servidor não responde', async () => {
    await expect(medirServidor({ url: 'https://x' })).rejects.toThrow(/remoto/)
    await expect(medirServidor({ command: process.execPath, args: ['-e', 'setTimeout(()=>{},5000)'] }, { tempo: 300 })).rejects.toThrow(/a tempo/)
  })
})

const SERVIDOR_FALSO = `
import { createInterface } from 'node:readline'
const rl = createInterface({ input: process.stdin })
const out = (m) => process.stdout.write(JSON.stringify(m) + '\\n')
rl.on('line', (l) => {
  const m = JSON.parse(l)
  if (m.method === 'initialize') out({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'falso', version: '1' } } })
  if (m.method === 'tools/list' && !m.params?.cursor) out({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'um', description: 'Primeira', inputSchema: { type: 'object' } }], nextCursor: 'p2' } })
  if (m.method === 'tools/list' && m.params?.cursor === 'p2') out({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'dois', description: 'Segunda', inputSchema: { type: 'object' } }] } })
})
`
