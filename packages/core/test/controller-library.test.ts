// Library and profiles: stash and restore each item type, a profile enables and disables, restoring brings everything back,
// nothing is deleted, the router goes in and out, find and load on demand, and the connector measurement.
import { describe, expect, it } from 'vitest'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lerToml, tabelaPorCaminho } from '../src/controlador/toml.ts'
import { loadCatalog } from '../src/node/catalog.ts'
import { criarControlador } from '../src/node/controlador/controlador.ts'
import { medirServidor } from '../src/node/controlador/medir.ts'
import { write, snapshot, createFakeHome } from './fake-home.ts'

const { catalog } = loadCatalog({ path: join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'catalog', 'catalog.json'), cachePath: null })
const json = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
const NOW = () => new Date('2026-11-09T12:00:00Z')

function freshHome() {
  const casa = createFakeHome()
  const ctl = criarControlador({ home: casa.home, projeto: casa.projeto, env: {}, os: 'linux', catalog, agora: NOW })
  // The snapshot ignores what belongs to Specialist Agent itself (library, manifest, profiles).
  const foto = () => snapshot(casa.raiz, (rel) => rel.startsWith('home/.specialist-agent') || rel.endsWith('.sa-bak'))
  return { casa, ctl, foto }
}

const ids = (list: { id: string }[]) => list.map((x) => x.id).sort()

describe('library: stash and restore', { timeout: 30000 }, () => {
  it('skill (folder), agent and command (file) go to the library and come back the same', () => {
    const { casa, ctl, foto } = freshHome()
    const before = foto()
    const [r] = ctl.guardar(['remotion-video', 'claude:agente:game-designer', 'deploy'], { ia: 'claude' })
    expect(ids(r!.guardar)).toEqual(['claude:agente:game-designer', 'claude:comando:deploy', 'claude:skill:remotion-video'])
    expect(r!.erros).toEqual([])
    expect(existsSync(join(casa.home, '.claude', 'skills', 'remotion-video'))).toBe(false)
    const lib = join(casa.home, '.specialist-agent', 'biblioteca', 'claude')
    expect(readFileSync(join(lib, 'skill', 'remotion-video', 'rules', 'timing.md'), 'utf8')).toBe('Use frames, not seconds.')
    expect(existsSync(join(lib, 'agente', 'game-designer.md'))).toBe(true)
    // It disappears from the context, shows up as stashed and the cost drops.
    const summary = ctl.contexto(['claude'])[0]!
    expect(summary.itens.find((i) => i.id === 'claude:skill:remotion-video')!.naBiblioteca).toBe(true)
    expect(summary.biblioteca.itens).toBe(3)
    expect(r!.economia).toBeGreaterThan(0)
    // The router went in with the connector.
    expect(existsSync(join(casa.home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md'))).toBe(true)
    expect(json(join(casa.home, '.claude.json')).mcpServers['specialist-agent'].args).toContain('--compact')
    const [d] = ctl.devolver([], { ia: 'claude', todos: true })
    expect(ids(d!.ligar)).toEqual(['claude:agente:game-designer', 'claude:comando:deploy', 'claude:skill:remotion-video'])
    // Empty library: the router and the connector leave, and everything is as before, byte for byte.
    expect(foto()).toEqual(before)
  })

  it('MCP connector (json): the entry leaves ~/.claude.json and comes back with everything it had', () => {
    const { casa, ctl, foto } = freshHome()
    const before = foto()
    ctl.guardar(['playwright'], { ia: 'claude' })
    const cfg = json(join(casa.home, '.claude.json'))
    expect(cfg.mcpServers.playwright).toBeUndefined()
    expect(cfg.numStartups).toBe(3)
    expect(json(join(casa.home, '.specialist-agent', 'biblioteca', 'claude', 'mcp', 'playwright.json'))).toEqual({ type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] })
    ctl.devolver(['claude:mcp:playwright'])
    expect(foto()).toEqual(before)
  })

  it('plugin (flag): enabledPlugins = false and back to the previous value', () => {
    const { casa, ctl, foto } = freshHome()
    const before = foto()
    ctl.guardar(['vid@mkt'], { ia: 'claude' })
    expect(json(join(casa.home, '.claude', 'settings.json')).enabledPlugins['vid@mkt']).toBe(false)
    const plugin = ctl.universo('claude').find((i) => i.id === 'claude:plugin:vid@mkt')!
    expect(plugin.naBiblioteca).toBe(true)
    expect(plugin.tokens).toBe(0)
    ctl.devolver(['vid@mkt'], { ia: 'claude' })
    expect(foto()).toEqual(before)
  })

  it('Codex (toml): enabled = false in the table, and the line goes away on restore', () => {
    const { casa, ctl, foto } = freshHome()
    const before = foto()
    ctl.guardar(['codex:mcp:blender'])
    const toml = readFileSync(join(casa.home, '.codex', 'config.toml'), 'utf8')
    expect(tabelaPorCaminho(lerToml(toml), ['mcp_servers', 'blender'])!.valores.enabled).toBe(false)
    expect(toml).toContain('# conectores')
    // The Codex router: skill in ~/.agents/skills and the connector table.
    expect(tabelaPorCaminho(lerToml(toml), ['mcp_servers', 'specialist-agent'])!.valores.args).toContain('--compact')
    expect(existsSync(join(casa.home, '.agents', 'skills', 'specialist-roteador', 'SKILL.md'))).toBe(true)
    ctl.devolver(['codex:mcp:blender'])
    expect(foto()).toEqual(before)
  })

  it('Cursor (mcp.json json and its own skill)', () => {
    const { casa, ctl, foto } = freshHome()
    const before = foto()
    ctl.guardar(['figma', 'cursor-web'], { ia: 'cursor' })
    expect(json(join(casa.home, '.cursor', 'mcp.json')).mcpServers.figma).toBeUndefined()
    expect(json(join(casa.home, '.cursor', 'mcp.json')).mcpServers['specialist-agent']).toBeTruthy()
    ctl.devolver([], { ia: 'cursor', todos: true })
    expect(foto()).toEqual(before)
  })

  it('does not touch what is not manageable and does not overwrite what took the place', () => {
    const { casa, ctl } = freshHome()
    expect(() => ctl.guardar(['claude:projeto:skill:proj-skill'], { ia: 'claude' })).toThrow(/Não achei/)
    expect(() => ctl.guardar(['specialist-roteador'], { ia: 'claude' })).toThrow(/Não achei/)
    ctl.guardar(['frontend-ui'], { ia: 'claude' })
    write(join(casa.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'), 'outra versão')
    const [r] = ctl.devolver(['frontend-ui'], { ia: 'claude' })
    expect(r!.erros[0]!.erro).toMatch(/já existe outro/)
    expect(readFileSync(join(casa.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'), 'utf8')).toBe('outra versão')
    expect(ctl.universo('claude').filter((i) => i.naBiblioteca).map((i) => i.nome)).toContain('frontend-ui')
  })

  it('when the move fails, the manifest entry goes away and the error shows', () => {
    const { casa, ctl } = freshHome()
    const item = ctl.universo('claude').find((i) => i.id === 'claude:skill:sql-helper')!
    rmSync(join(casa.home, '.claude', 'skills', 'sql-helper'), { recursive: true })
    expect(() => ctl.biblioteca.guardar(item)).toThrow()
    expect(ctl.biblioteca.ler().guardados).toEqual([])
  })

  it('--dry-run changes nothing', () => {
    const { ctl, foto } = freshHome()
    const before = foto()
    const [r] = ctl.guardar([], { ia: 'claude', todos: true, simular: true })
    expect(r!.simulado).toBe(true)
    expect(r!.guardar.length).toBeGreaterThan(5)
    expect(foto()).toEqual(before)
  })
})

describe('profiles: enable, disable and restore', { timeout: 30000 }, () => {
  it('the video profile keeps only the video items enabled (and the pinned ones), and the restore brings everything back', () => {
    const { casa, ctl, foto } = freshHome()
    const before = foto()
    ctl.fixar(['caveman'])
    const r = ctl.aplicarPerfil('video', 'claude')
    expect(r.perfil).toBe('video')
    expect(r.erros).toEqual([])
    const stashed = ids(r.guardar)
    for (const id of ['claude:skill:frontend-ui', 'claude:skill:sql-helper', 'claude:agente:game-designer', 'claude:comando:deploy', 'claude:mcp:playwright', 'claude:mcp:postgres']) expect(stashed).toContain(id)
    // They stay: the video skill, the video plugin, the plugin with hooks, the pinned one and what is not manageable.
    for (const id of ['claude:skill:remotion-video', 'claude:plugin:vid@mkt', 'claude:plugin:hooky@mkt', 'claude:skill:caveman', 'claude:skill:manual-only']) expect(stashed).not.toContain(id)
    expect(existsSync(join(casa.home, '.claude', 'skills', 'remotion-video', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(casa.projeto, '.claude', 'skills', 'proj-skill', 'SKILL.md'))).toBe(true)
    expect(r.reiniciar).toBe(true)
    expect(r.economia).toBeGreaterThan(0)
    expect(ctl.contexto(['claude'])[0]!.perfil).toBe('video')

    // Switching profile: the video one leaves, the web one comes in.
    const web = ctl.aplicarPerfil('web', 'claude')
    expect(ids(web.ligar)).toContain('claude:skill:frontend-ui')
    expect(ids(web.guardar)).toContain('claude:skill:remotion-video')

    const back = ctl.restaurar('claude')!
    expect(back.erros).toEqual([])
    expect(ctl.contexto(['claude'])[0]!.perfil).toBeNull()
    expect(foto()).toEqual(before)
    expect(ctl.restaurar('claude')).toBeNull()
  })

  it('the profile savings and the restore savings cancel out', () => {
    const { ctl } = freshHome()
    const away = ctl.aplicarPerfil('video', 'claude')
    const back = ctl.restaurar('claude')!
    expect(away.economia).toBeGreaterThan(0)
    expect(back.economia).toBe(-away.economia)
    expect(ctl.contexto(['claude'])[0]!.biblioteca).toEqual({ itens: 0, tokens: 0 })
  })

  it('the restore respects what was already stashed before the profile and what the user stashed afterwards', () => {
    const { ctl } = freshHome()
    ctl.guardar(['postgres'], { ia: 'claude' })
    ctl.aplicarPerfil('dados', 'claude')
    // The data profile restores postgres; the user stashes sql-helper by hand.
    expect(ctl.universo('claude').find((i) => i.id === 'claude:mcp:postgres')!.naBiblioteca).toBeFalsy()
    ctl.guardar(['sql-helper'], { ia: 'claude' })
    ctl.restaurar('claude')
    const inLibrary = ctl.universo('claude').filter((i) => i.naBiblioteca).map((i) => i.id).sort()
    expect(inLibrary).toEqual(['claude:mcp:postgres', 'claude:skill:sql-helper'])
  })

  it('a profile in Codex uses enabled = false and comes back', () => {
    const { ctl, foto } = freshHome()
    const before = foto()
    const r = ctl.aplicarPerfil('jogos', 'codex')
    expect(ids(r.guardar)).toEqual(['codex:skill:codex-data'])
    // blender belongs to games (3D): it stays enabled.
    expect(ids(r.guardar)).not.toContain('codex:mcp:blender')
    ctl.restaurar('codex')
    expect(foto()).toEqual(before)
  })

  it('simulate shows the plan without changing anything; an unknown profile is an error', () => {
    const { ctl, foto } = freshHome()
    const before = foto()
    const r = ctl.aplicarPerfil('video', 'claude', { simular: true })
    expect(r.guardar.length).toBeGreaterThan(0)
    expect(foto()).toEqual(before)
    expect(ctl.contexto(['claude'])[0]!.perfil).toBeNull()
    expect(() => ctl.aplicarPerfil('nao-existe', 'claude')).toThrow(/Perfil desconhecido/)
  })
})

describe('on-demand router: find and load', { timeout: 30000 }, () => {
  it('finds in the library, with the suggested profile, and loads the instructions', () => {
    const { ctl } = freshHome()
    ctl.aplicarPerfil('web', 'claude')
    const r = ctl.achar('fazer um vídeo com legenda', { ia: 'claude' })
    expect(r.perfil!.id).toBe('video')
    expect(r.itens.map((i) => i.id)).toContain('claude:skill:remotion-video')
    expect(r.itens.every((i) => !i.ligado)).toBe(true)
    // What is already enabled does not come back (the AI already sees it); with all, it comes back.
    expect(ctl.achar('react tailwind', { ia: 'claude' }).itens.map((i) => i.id)).not.toContain('claude:skill:frontend-ui')
    expect(ctl.achar('react tailwind', { ia: 'claude', todos: true }).itens[0]!.id).toBe('claude:skill:frontend-ui')

    const s = ctl.carregar('claude:skill:remotion-video', { ia: 'claude' }) as Record<string, unknown>
    expect(s.instrucoes).toBe('# remotion-video\n\nInstruções de remotion-video.')
    expect(s.arquivos).toEqual(['rules/timing.md'])
    expect(String(s.pasta)).toMatch(/biblioteca/)
    const mcp = ctl.carregar('claude:mcp:postgres', { ia: 'claude' }) as Record<string, unknown>
    expect(mcp.comoLigar).toMatch(/specialist-agent library return /)
    expect(ctl.carregar('nada', { ia: 'claude' })).toEqual({ erro: 'Não achei "nada". Use achar_skills primeiro.' })
  })

  it('finds and loads a skill from inside a disabled plugin', () => {
    const { ctl } = freshHome()
    ctl.guardar(['vid@mkt'], { ia: 'claude' })
    const r = ctl.achar('subtitles for a video', { ia: 'claude' })
    expect(r.itens[0]!.id).toBe('claude:skill:vid:subtitles')
    const s = ctl.carregar('claude:skill:vid:subtitles', { ia: 'claude' }) as Record<string, unknown>
    expect(s.instrucoes).toMatch(/Instruções de subtitles/)
    const a = ctl.carregar('claude:agente:vid:editor', { ia: 'claude' }) as Record<string, unknown>
    expect(a.nota).toMatch(/subagent/)
  })
})

describe('context and recommendations', { timeout: 30000 }, () => {
  it('total per AI, heavy connectors outside the profile and the real measurement', async () => {
    const { casa, ctl } = freshHome()
    const [claude] = ctl.contexto(['claude'])
    expect(claude!.total).toBe(claude!.itens.reduce((s, i) => s + (i.ligado ? i.tokens : 0), 0))
    expect(ctl.presentes()).toEqual(['claude', 'cursor', 'codex'])
    // Without measuring, the Cursor connector (whole schemas) shows up as heavy.
    const rec = ctl.recomendacoes(ctl.contexto(['cursor']))
    expect(rec[0]!.comando).toBe('library store cursor:mcp:figma')
    // Measures with a fake connector: the cost becomes the real one.
    const server = join(casa.raiz, 'servidor.mjs')
    write(server, FAKE_SERVER)
    write(join(casa.home, '.claude.json'), { mcpServers: { falso: { command: process.execPath, args: [server] } } })
    const measures = await ctl.medir(['claude'])
    expect(measures).toEqual([{ nome: 'falso', ferramentas: 2 }])
    const fake = ctl.universo('claude').find((i) => i.id === 'claude:mcp:falso')!
    expect(fake.estimado).toBe(false)
    expect(fake.ferramentas).toEqual(['um', 'dois'])
    // The measurement keeps only the tools, never the configuration.
    expect(readFileSync(join(casa.home, '.specialist-agent', 'mcp-medidas.json'), 'utf8')).not.toContain('servidor.mjs')
  })

  it('the meter refuses a remote connector and warns when the server does not answer', async () => {
    await expect(medirServidor({ url: 'https://x' })).rejects.toThrow(/remoto/)
    await expect(medirServidor({ command: process.execPath, args: ['-e', 'setTimeout(()=>{},5000)'] }, { tempo: 300 })).rejects.toThrow(/a tempo/)
  })
})

const FAKE_SERVER = `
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

describe('configuration: never lose it and always have a way back (R1, R2)', { timeout: 30000 }, () => {
  const read = (p: string) => readFileSync(p, 'utf8')
  const find = (ctl: ReturnType<typeof freshHome>['ctl'], id: string) => ctl.universo('claude').find((i) => i.id === id)!

  it('stash (flag) stops with the path in the error and leaves settings.json the same byte for byte', () => {
    const { casa, ctl } = freshHome()
    const item = find(ctl, 'claude:plugin:vid@mkt')
    const target = join(casa.home, '.claude', 'settings.json')
    for (const bad of ['{\n  // comentário\n  "theme": "dark"\n}', '{"theme":"dark",}', '[1, 2]', '"texto"', '']) {
      writeFileSync(target, bad)
      expect(() => ctl.biblioteca.guardar(item), bad).toThrow(target)
      expect(read(target)).toBe(bad)
      expect(ctl.biblioteca.ler().guardados).toEqual([])
    }
  })

  it('stash (json) with an unreadable ~/.claude.json touches nothing and the item does not go to the library', () => {
    const { casa, ctl } = freshHome()
    const item = find(ctl, 'claude:mcp:playwright')
    const target = join(casa.home, '.claude.json')
    const bad = '{ "mcpServers": { "playwright": {}, },\n}'
    writeFileSync(target, bad)
    expect(() => ctl.biblioteca.guardar(item)).toThrow(target)
    expect(read(target)).toBe(bad)
    expect(existsSync(join(casa.home, '.specialist-agent', 'biblioteca', 'claude', 'mcp', 'playwright.json'))).toBe(false)
    expect(ctl.biblioteca.ler().guardados).toEqual([])
  })

  it('a read error that is not a missing file also stops (a folder in place of the file)', () => {
    const { casa, ctl } = freshHome()
    const item = find(ctl, 'claude:plugin:vid@mkt')
    const target = join(casa.home, '.claude', 'settings.json')
    rmSync(target)
    mkdirSync(target)
    expect(() => ctl.biblioteca.guardar(item)).toThrow(target)
    expect(existsSync(target)).toBe(true)
  })

  it('restore (json and flag) with an unreadable file stops and the item stays stashed', () => {
    const { casa, ctl } = freshHome()
    ctl.guardar(['playwright', 'vid@mkt'], { ia: 'claude' })
    const json = join(casa.home, '.claude.json')
    const settings = join(casa.home, '.claude', 'settings.json')
    const list = ctl.biblioteca.ler().guardados
    for (const [file, id] of [[json, 'claude:mcp:playwright'], [settings, 'claude:plugin:vid@mkt']] as const) {
      const bad = '{ // x\n}'
      writeFileSync(file, bad)
      expect(() => ctl.biblioteca.devolver(list.find((g) => g.id === id)!), id).toThrow(file)
      expect(read(file)).toBe(bad)
    }
    expect(ctl.biblioteca.ler().guardados).toHaveLength(2)
    expect(existsSync(join(casa.home, '.specialist-agent', 'biblioteca', 'claude', 'mcp', 'playwright.json'))).toBe(true)
  })

  it('create (json and toml) with an unreadable file does not write the router and records nothing', () => {
    const { casa, ctl } = freshHome()
    const mcp = join(casa.home, '.cursor', 'mcp.json')
    writeFileSync(mcp, '{ "mcpServers": // x\n }')
    expect(() => ctl.biblioteca.criar({ ia: 'cursor', alavanca: { modo: 'json', arquivo: mcp, chave: ['mcpServers', 'specialist-agent'] }, valor: { command: 'npx' } })).toThrow(mcp)
    expect(read(mcp)).toBe('{ "mcpServers": // x\n }')
    const toml = join(casa.home, '.codex', 'config.toml')
    rmSync(toml)
    mkdirSync(toml)
    expect(() => ctl.biblioteca.criar({ ia: 'codex', alavanca: { modo: 'toml', arquivo: toml, tabela: ['mcp_servers', 'specialist-agent'] }, valor: { command: 'npx' } })).toThrow(toml)
    expect(ctl.biblioteca.ler().criados).toEqual([])
  })

  it('an unreadable manifest or one of another version: nothing changes, not even the item that was going to the library', () => {
    const { casa, ctl } = freshHome()
    const manifest = ctl.biblioteca.arquivo
    for (const bad of ['{"versao":2,"guardados":[]}', '{"versao":1,}', '[]']) {
      mkdirSync(join(manifest, '..'), { recursive: true })
      writeFileSync(manifest, bad)
      expect(() => ctl.guardar(['frontend-ui'], { ia: 'claude' }), bad).toThrow(manifest)
      expect(read(manifest)).toBe(bad)
      expect(existsSync(join(casa.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'))).toBe(true)
      expect(() => ctl.aplicarPerfil('video', 'claude')).toThrow(manifest)
      expect(existsSync(join(casa.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'))).toBe(true)
    }
  })

  it('JSON with a BOM is read and written back', () => {
    const { casa, ctl } = freshHome()
    const target = join(casa.home, '.claude', 'settings.json')
    writeFileSync(target, '﻿' + read(target))
    ctl.guardar(['vid@mkt'], { ia: 'claude' })
    expect(json(target).enabledPlugins['vid@mkt']).toBe(false)
    expect(json(target).theme).toBe('dark')
  })

  it('.sa-bak keeps the previous content, only one per operation, and the next operation replaces the copy', () => {
    const { casa, ctl } = freshHome()
    const target = join(casa.home, '.claude.json')
    const bak = target + '.sa-bak'
    const original = read(target)
    // A profile writes ~/.claude.json several times (several connectors and the router connector): the copy is the one from before everything.
    ctl.aplicarPerfil('video', 'claude')
    expect(read(bak)).toBe(original)
    const middle = read(target)
    expect(middle).not.toBe(original)
    ctl.restaurar('claude')
    expect(read(bak)).toBe(middle)
  })

  it('a file that did not exist has no copy; the Codex toml has one', () => {
    const { casa, ctl } = freshHome()
    rmSync(join(casa.home, '.cursor', 'mcp.json'))
    ctl.garantirRoteador('cursor')
    expect(existsSync(join(casa.home, '.cursor', 'mcp.json'))).toBe(true)
    expect(existsSync(join(casa.home, '.cursor', 'mcp.json.sa-bak'))).toBe(false)
    const toml = join(casa.home, '.codex', 'config.toml')
    const before = read(toml)
    const settings = join(casa.home, '.claude', 'settings.json')
    const settingsBefore = read(settings)
    ctl.guardar(['codex:mcp:blender', 'vid@mkt'])
    expect(read(toml + '.sa-bak')).toBe(before)
    expect(read(settings + '.sa-bak')).toBe(settingsBefore)
  })

  it.skipIf(process.platform === 'win32')('the rewritten file and the copy keep the previous mode; the stashed connector is created as 600', () => {
    const { casa, ctl } = freshHome()
    const target = join(casa.home, '.claude.json')
    chmodSync(target, 0o640)
    ctl.guardar(['playwright'], { ia: 'claude' })
    expect(statSync(target).mode & 0o777).toBe(0o640)
    expect(statSync(target + '.sa-bak').mode & 0o777).toBe(0o640)
    expect(statSync(join(casa.home, '.specialist-agent', 'biblioteca', 'claude', 'mcp', 'playwright.json')).mode & 0o777).toBe(0o600)
  })
})

describe('stash and restore without --ai check the targets as with a single AI (R13)', { timeout: 30000 }, () => {
  it('a target that exists in no present AI: error, and the other targets do not change either', () => {
    const { casa, ctl, foto } = freshHome()
    const before = foto()
    for (const requested of [undefined, 'all' as const]) {
      expect(() => ctl.guardar(['frontend-ui', 'nao-existe'], { ia: requested }), String(requested)).toThrow('Não achei "nao-existe"')
      expect(() => ctl.guardar(['nao-existe'], { ia: requested })).toThrow(/Não achei/)
      expect(foto()).toEqual(before)
    }
    expect(existsSync(join(casa.home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'))).toBe(true)
    expect(ctl.biblioteca.ler().guardados).toEqual([])
    // With the id of an AI that is not present it does not find it either.
    expect(() => ctl.guardar(['windsurf:skill:x'])).toThrow(/Não achei/)
  })

  it('an ambiguous target inside an AI gives the list of ids, and nothing changes', () => {
    const { casa, ctl, foto } = freshHome()
    write(join(casa.home, '.claude', 'commands', 'frontend-ui.md'), '---\ndescription: Abre a UI\n---\n\nAbra.\n')
    const before = foto()
    expect(() => ctl.guardar(['remotion-video', 'frontend-ui'])).toThrow(/ambíguo: claude:comando:frontend-ui, claude:skill:frontend-ui/)
    expect(foto()).toEqual(before)
    expect(ctl.biblioteca.ler().guardados).toEqual([])
    // The whole id resolves.
    const [r] = ctl.guardar(['claude:skill:frontend-ui'])
    expect(ids(r!.guardar)).toEqual(['claude:skill:frontend-ui'])
  })

  it('a target that exists in one AI and not in the other applies only where it exists', () => {
    const { ctl } = freshHome()
    const r = ctl.guardar(['cursor-web', 'blender', 'remotion-video'])
    expect(r.map((x) => [x.ia, ids(x.guardar)])).toEqual([
      ['claude', ['claude:skill:remotion-video']],
      ['cursor', ['cursor:skill:cursor-web']],
      ['codex', ['codex:mcp:blender']],
    ])
  })

  it('restore checks the same way', () => {
    const { ctl, foto } = freshHome()
    ctl.guardar(['remotion-video', 'cursor-web', 'blender'])
    const before = foto()
    expect(() => ctl.devolver(['remotion-video', 'nao-existe'])).toThrow('Não achei "nao-existe"')
    expect(() => ctl.devolver(['frontend-ui'])).toThrow(/Não achei/)
    expect(foto()).toEqual(before)
    expect(ctl.biblioteca.ler().guardados).toHaveLength(3)
    const r = ctl.devolver(['remotion-video', 'cursor-web', 'blender'])
    expect(r.flatMap((x) => ids(x.ligar))).toEqual(['claude:skill:remotion-video', 'cursor:skill:cursor-web', 'codex:mcp:blender'])
  })
})

describe('the connector npx registration on Windows (R14) and the secret kept out of the description (R16)', { timeout: 30000 }, () => {
  const read = (p: string) => readFileSync(p, 'utf8')
  const withOs = (home: ReturnType<typeof freshHome>['casa'], os: 'win' | 'linux') => criarControlador({ home: home.home, projeto: home.projeto, env: {}, os, catalog, agora: NOW })

  it('the npx registration Specialist created becomes cmd /c npx; the manifest follows and the removal still finds it', () => {
    const { casa } = freshHome()
    const linux = withOs(casa, 'linux')
    linux.garantirRoteador('cursor')
    linux.garantirRoteador('codex')
    const mcpCursor = join(casa.home, '.cursor', 'mcp.json')
    const toml = join(casa.home, '.codex', 'config.toml')
    expect(json(mcpCursor).mcpServers['specialist-agent'].command).toBe('npx')
    const win = withOs(casa, 'win')
    win.garantirRoteador('cursor')
    win.garantirRoteador('codex')
    expect(json(mcpCursor).mcpServers['specialist-agent']).toEqual({ command: 'cmd', args: ['/c', 'npx', '-y', 'specialist-agent', 'mcp', '--compact'] })
    const t = tabelaPorCaminho(lerToml(read(toml)), ['mcp_servers', 'specialist-agent'])!
    expect(t.valores.command).toBe('cmd')
    expect(t.valores.args).toEqual(['/c', 'npx', '-y', 'specialist-agent', 'mcp', '--compact'])
    expect(read(toml)).toContain('# conectores')
    expect(win.biblioteca.ler().criados.find((c) => c.ia === 'cursor' && c.alavanca.modo === 'json')!.valor).toEqual({ command: 'cmd', args: ['/c', 'npx', '-y', 'specialist-agent', 'mcp', '--compact'] })
    // A second time changes nothing.
    const before = read(mcpCursor)
    win.garantirRoteador('cursor')
    expect(read(mcpCursor)).toBe(before)
    // Everything Specialist created leaves, in the new format, and the files go back to what they were.
    const r = win.biblioteca.removerCriados('cursor')
    expect(r.removidos.length).toBeGreaterThan(0)
    expect(json(mcpCursor).mcpServers['specialist-agent']).toBeUndefined()
  })

  it('an npx registration the user created or changed stays as it is', () => {
    const { casa } = freshHome()
    const mcpCursor = join(casa.home, '.cursor', 'mcp.json')
    const toml = join(casa.home, '.codex', 'config.toml')
    // Nothing in the manifest: the entry belongs to the user.
    writeFileSync(mcpCursor, JSON.stringify({ mcpServers: { 'specialist-agent': { command: 'npx', args: ['-y', 'specialist-agent', 'mcp'] } } }))
    withOs(casa, 'win').garantirRoteador('cursor')
    expect(json(mcpCursor).mcpServers['specialist-agent']).toEqual({ command: 'npx', args: ['-y', 'specialist-agent', 'mcp'] })
    // Specialist created it, the user changed it later: it stays.
    rmSync(mcpCursor)
    withOs(casa, 'linux').garantirRoteador('cursor')
    const edited = { command: 'npx', args: ['-y', 'specialist-agent', 'mcp', '--compact', '--extra'] }
    writeFileSync(mcpCursor, JSON.stringify({ mcpServers: { 'specialist-agent': edited } }))
    withOs(casa, 'win').garantirRoteador('cursor')
    expect(json(mcpCursor).mcpServers['specialist-agent']).toEqual(edited)
    withOs(casa, 'linux').garantirRoteador('codex')
    writeFileSync(toml, read(toml).replace('"--compact"', '"--compact", "--extra"'))
    const before = read(toml)
    withOs(casa, 'win').garantirRoteador('codex')
    expect(read(toml)).toBe(before)
  })

  const SECRET = 'sk-SEGREDO-123'
  const withSecret = () => {
    const c = freshHome()
    const file = join(c.casa.home, '.claude.json')
    const cfg = json(file)
    cfg.mcpServers = {
      ...cfg.mcpServers,
      remoto: { type: 'http', url: `https://user:${SECRET}@mcp.exemplo.com:8443/mcp?api_key=${SECRET}` },
      comando: { type: 'stdio', command: 'npx', args: ['-y', '@org/servidor-mcp@1.2.3', `--token=${SECRET}`], env: { CHAVE: SECRET } },
      docker: { type: 'stdio', command: 'docker', args: ['run', '-i', '-e', `KEY=${SECRET}`, 'imagem'] },
      script: { type: 'stdio', command: 'node', args: ['/home/ana/servidor.js', `--senha=${SECRET}`] },
    }
    writeFileSync(file, JSON.stringify(cfg, null, 2))
    return c
  }

  it('the connector description carries no secret: only the origin, or the executable and the package', () => {
    const { ctl } = withSecret()
    const d = (name: string) => ctl.universo('claude').find((i) => i.id === `claude:mcp:${name}`)!.descricao
    expect(d('remoto')).toBe('https://mcp.exemplo.com:8443')
    expect(d('comando')).toBe('npx @org/servidor-mcp@1.2.3')
    expect(d('docker')).toBe('docker')
    expect(d('script')).toBe('node')
    expect(d('playwright')).toBe('npx @playwright/mcp@latest')
    for (const i of ctl.universo('claude')) expect(JSON.stringify(i.descricao), i.id).not.toContain(SECRET)
  })

  it('stash puts no secret in the manifest nor in the find summary; the whole configuration goes to the library with mode 600', () => {
    const { casa, ctl } = withSecret()
    ctl.guardar(['remoto', 'comando', 'docker', 'script'], { ia: 'claude' })
    expect(read(ctl.biblioteca.arquivo)).not.toContain(SECRET)
    const found = ctl.achar('servidor remoto docker node npx', { ia: 'claude', todos: true })
    expect(found.itens.length).toBeGreaterThan(0)
    expect(JSON.stringify(found)).not.toContain(SECRET)
    const stashedEntry = json(join(casa.home, '.specialist-agent', 'biblioteca', 'claude', 'mcp', 'comando.json'))
    expect(stashedEntry.args).toContain(`--token=${SECRET}`)
    ctl.devolver(['comando'], { ia: 'claude' })
    expect(json(join(casa.home, '.claude.json')).mcpServers.comando.env.CHAVE).toBe(SECRET)
  })

  it('a description already written with the whole line is replaced on the next manifest read', () => {
    const { ctl } = withSecret()
    ctl.guardar(['comando', 'remoto'], { ia: 'claude' })
    const m = json(ctl.biblioteca.arquivo)
    m.guardados.find((g: { nome: string }) => g.nome === 'comando').descricao = `npx -y @org/servidor-mcp@1.2.3 --token=${SECRET}`
    m.guardados.find((g: { nome: string }) => g.nome === 'remoto').descricao = `https://mcp.exemplo.com/mcp?api_key=${SECRET}`
    writeFileSync(ctl.biblioteca.arquivo, JSON.stringify(m))
    const readEntries = ctl.biblioteca.ler().guardados
    expect(readEntries.find((g) => g.nome === 'comando')!.descricao).toBe('npx @org/servidor-mcp@1.2.3')
    expect(readEntries.find((g) => g.nome === 'remoto')!.descricao).toBe('https://mcp.exemplo.com')
    expect(JSON.stringify(ctl.achar('servidor', { ia: 'claude' }))).not.toContain(SECRET)
    // The next change rewrites the already cleaned manifest.
    ctl.guardar(['docker'], { ia: 'claude' })
    expect(read(ctl.biblioteca.arquivo)).not.toContain(SECRET)
  })

  it('recommendations look at the connector configuration, not at the description', () => {
    const { casa } = freshHome()
    const file = join(casa.home, '.claude.json')
    const build = (args: string[]) => {
      const cfg = json(file)
      cfg.mcpServers['specialist-agent'] = { type: 'stdio', command: 'npx', args }
      writeFileSync(file, JSON.stringify(cfg))
      const ctl = withOs(casa, 'linux')
      return ctl.recomendacoes(ctl.contexto(['claude'])).filter((r) => /--compact/.test(r.texto))
    }
    expect(build(['-y', 'specialist-agent', 'mcp'])).toHaveLength(1)
    expect(build(['-y', 'specialist-agent', 'mcp', '--compact'])).toHaveLength(0)
    // The Portuguese name, a hidden alias, is compact too: no advice to add what is already there.
    expect(build(['-y', 'specialist-agent', 'mcp', '--compacto'])).toHaveLength(0)
    // On Windows the command is cmd /c npx: the configuration is what says so.
    const cfg = json(file)
    cfg.mcpServers['specialist-agent'] = { type: 'stdio', command: 'cmd', args: ['/c', 'npx', '-y', 'specialist-agent', 'mcp'] }
    writeFileSync(file, JSON.stringify(cfg))
    const ctl = withOs(casa, 'win')
    expect(ctl.recomendacoes(ctl.contexto(['claude'])).filter((r) => /--compact/.test(r.texto))).toHaveLength(1)
  })
})
