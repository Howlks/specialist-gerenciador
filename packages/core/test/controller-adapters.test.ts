// The adapters of each AI against a fake home folder: what they find, how much it costs and where the router lives.
import { describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { criarClaude } from '../src/node/controlador/claude.ts'
import { criarCodex } from '../src/node/controlador/codex.ts'
import { criarCursor, custoRegra } from '../src/node/controlador/cursor.ts'
import { digital, type Medidas } from '../src/node/controlador/adaptador.ts'
import { custoListagem, custoMcpCheio, custoMcpNomes, estimarTokens, MCP_SEM_MEDIDA } from '../src/controlador/tokens.ts'
import { write, createFakeHome, skill } from './fake-home.ts'

const byId = <T extends { id: string }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x]))
const ferramentas = [
  { name: 'navigate', description: 'Open a page.', inputSchema: { type: 'object', properties: { url: { type: 'string' } } } },
  { name: 'click', description: 'Click.', inputSchema: { type: 'object' } },
]

describe('Claude Code adapter', { timeout: 30000 }, () => {
  const home = createFakeHome()
  const env = { home: home.home, projeto: home.projeto, env: {}, os: 'linux' as const }
  const claude = criarClaude(env)
  const items = byId(claude.inventario({}))

  it('finds skills, agents, commands, plugins, connectors and CLAUDE.md, of the user and of the project', () => {
    expect(claude.presente()).toBe(true)
    for (const id of [
      'claude:skill:remotion-video',
      'claude:skill:frontend-ui',
      'claude:agente:game-designer',
      'claude:comando:deploy',
      'claude:plugin:vid@mkt',
      'claude:plugin:hooky@mkt',
      'claude:mcp:playwright',
      'claude:mcp:postgres',
      'claude:instrucoes:CLAUDE.md',
      'claude:projeto:skill:proj-skill',
      'claude:projeto:mcp:local1',
      'claude:projeto:mcp:compartilhado',
    ])
      expect(items[id], id).toBeTruthy()
    expect(items['claude:skill:remotion-video']!.gerenciavel).toBe(true)
    expect(items['claude:projeto:skill:proj-skill']!.gerenciavel).toBe(false)
    expect(items['claude:instrucoes:CLAUDE.md']!.gerenciavel).toBe(false)
  })

  it('cost: skill description, zero for a manual skill, the whole CLAUDE.md', () => {
    const s = items['claude:skill:frontend-ui']!
    expect(s.tokens).toBe(custoListagem('frontend-ui', 'Build web pages and UI components with React and Tailwind.'))
    expect(items['claude:skill:manual-only']!.tokens).toBe(0)
    expect(items['claude:instrucoes:CLAUDE.md']!.tokens).toBe(estimarTokens('# Regras\n\nResponda em português.\n'))
  })

  it('a plugin adds up its parts and flags hooks; disabling goes through enabledPlugins', () => {
    const vid = items['claude:plugin:vid@mkt']!
    expect(vid.partes!.map((p) => p.id)).toEqual(['claude:skill:vid:subtitles', 'claude:agente:vid:editor'])
    expect(vid.tokens).toBe(custoListagem('vid:subtitles', 'Add subtitles and captions to video files with ffmpeg.') + custoListagem('vid:editor', 'Edits video timelines.'))
    expect(vid.temHooks).toBe(false)
    expect(items['claude:plugin:hooky@mkt']!.temHooks).toBe(true)
    expect(vid.alavanca).toEqual({ modo: 'flag', arquivo: join(home.home, '.claude', 'settings.json'), chave: ['enabledPlugins', 'vid@mkt'] })
  })

  it('plugin connectors: .mcp.json without the mcpServers key and plugin.json mcpServers as a path or a list count in the cost', () => {
    const c5 = createFakeHome()
    const root = join(c5.cache, 'vid')
    const one = MCP_SEM_MEDIDA.ferramentas * MCP_SEM_MEDIDA.porNome
    const cost = () => byId(criarClaude({ home: c5.home, projeto: null, env: {}, os: 'linux' }).inventario({}))['claude:plugin:vid@mkt']!.tokens
    const base = cost()
    write(join(root, '.mcp.json'), { github: { type: 'http', url: 'https://api.example/mcp' }, nota: 'não é conector' })
    expect(cost()).toBe(base + one)
    write(join(root, '.claude-plugin', 'plugin.json'), { name: 'vid', mcpServers: ['./conf/mcp.json', { inline: { command: 'x' } }, '../fora.json', '/abs.json'] })
    write(join(root, 'conf', 'mcp.json'), { mcpServers: { a: { command: 'a' } } })
    write(join(c5.cache, 'fora.json'), { fora: { command: 'x' } })
    expect(cost()).toBe(base + 3 * one)
    write(join(root, '.claude-plugin', 'plugin.json'), { name: 'vid', mcpServers: '${CLAUDE_PLUGIN_ROOT}/conf/mcp.json' })
    expect(cost()).toBe(base + 2 * one)
  })

  it('MCP: with tool search (the default) only the names; measured uses the real tools', () => {
    const pw = items['claude:mcp:playwright']!
    expect(pw.estimado).toBe(true)
    expect(pw.tokens).toBe(MCP_SEM_MEDIDA.ferramentas * MCP_SEM_MEDIDA.porNome)
    expect(pw.tokensCheio).toBe(MCP_SEM_MEDIDA.ferramentas * MCP_SEM_MEDIDA.porFerramenta)
    const measures: Medidas = { [digital({ command: 'npx', args: ['@playwright/mcp@latest'] })]: { ferramentas, em: '2026-11-09' } }
    const measured = byId(claude.inventario(measures))['claude:mcp:playwright']!
    expect(measured.estimado).toBe(false)
    expect(measured.tokens).toBe(custoMcpNomes('playwright', ferramentas))
    expect(measured.tokensCheio).toBe(custoMcpCheio(ferramentas))
    expect(measured.ferramentas).toEqual(['navigate', 'click'])
    const noToolSearch = byId(criarClaude({ ...env, env: { ENABLE_TOOL_SEARCH: 'false' } }).inventario(measures))['claude:mcp:playwright']!
    expect(noToolSearch.tokens).toBe(custoMcpCheio(ferramentas))
  })

  it('skillOverrides and disabledMcpServers count as disabled', () => {
    const c2 = createFakeHome()
    write(join(c2.home, '.claude', 'settings.json'), { skillOverrides: { 'frontend-ui': 'off', 'sql-helper': 'name-only' } })
    const json = { mcpServers: { a: { command: 'x' } }, projects: { [c2.projeto.replace(/\\/g, '/')]: { disabledMcpServers: ['a'] } } }
    write(join(c2.home, '.claude.json'), json)
    const i = byId(criarClaude({ home: c2.home, projeto: c2.projeto, env: {}, os: 'linux' }).inventario({}))
    expect(i['claude:skill:frontend-ui']!.ligado).toBe(false)
    expect(i['claude:skill:frontend-ui']!.tokens).toBe(0)
    expect(i['claude:skill:sql-helper']!.tokens).toBe(estimarTokens('- sql-helper'))
    expect(i['claude:mcp:a']!.ligado).toBe(false)
  })

  it('CLAUDE_CONFIG_DIR changes the folder', () => {
    const c3 = createFakeHome()
    const other = join(c3.raiz, 'outra')
    write(join(other, 'skills', 'so-aqui', 'SKILL.md'), skill('so-aqui', 'Only here.'))
    const i = byId(criarClaude({ home: c3.home, projeto: null, env: { CLAUDE_CONFIG_DIR: other }, os: 'linux' }).inventario({}))
    expect(i['claude:skill:so-aqui']).toBeTruthy()
    expect(i['claude:skill:remotion-video']).toBeUndefined()
  })

  it('router: skill in ~/.claude/skills and the connector in ~/.claude.json (cmd /c on Windows)', () => {
    const r = claude.roteador()
    expect(r.arquivo).toBe(join(home.home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md'))
    expect(r.jaVisivel).toBe(false)
    expect(r.conector!.alavanca).toEqual({ modo: 'json', arquivo: join(home.home, '.claude.json'), chave: ['mcpServers', 'specialist-agent'] })
    expect(r.conector!.valor.args).toContain('--compacto')
    expect(criarClaude({ ...env, os: 'win' }).roteador().conector!.valor.command).toBe('cmd')
  })

  it('with the Specialist Agent plugin enabled, does not register the connector again', () => {
    const c4 = createFakeHome()
    write(join(c4.home, '.claude', 'plugins', 'installed_plugins.json'), { plugins: { 'specialist-agent@specialist-agent': [{ scope: 'user', installPath: join(c4.cache, 'sa') }] } })
    expect(criarClaude({ home: c4.home, projeto: null, env: {}, os: 'linux' }).roteador().conector).toBeNull()
  })
})

describe('Cursor adapter', { timeout: 30000 }, () => {
  const home = createFakeHome()
  const cursor = criarCursor({ home: home.home, projeto: home.projeto, env: {}, os: 'linux' })
  const items = byId(cursor.inventario({}))

  it('reads its own skills and the Claude Code and Codex ones (without touching them)', () => {
    expect(items['cursor:skill:cursor-web']!.gerenciavel).toBe(true)
    expect(items['cursor:skill:remotion-video']!.gerenciavel).toBe(false)
    expect(items['cursor:skill:remotion-video']!.motivo).toMatch(/Claude Code/)
    // ~/.agents/skills belongs to Codex when it is on the computer.
    expect(items['cursor:skill:codex-data']!.gerenciavel).toBe(false)
  })

  it('rules: always applied costs the text, applied by the AI costs the description, per file costs nothing', () => {
    expect(items['cursor:projeto:regra:sempre']!.tokens).toBeGreaterThan(100)
    expect(items['cursor:projeto:regra:pela-ia']!.tokens).toBe(custoListagem('pela-ia', 'Regras de banco de dados'))
    expect(items['cursor:projeto:regra:por-arquivo']!.tokens).toBe(0)
    expect(custoRegra('x', '', {}, 'corpo')).toBe(0)
  })

  it('a remote connector (figma) stays in the estimate; the project one is not manageable', () => {
    expect(items['cursor:mcp:figma']!.estimado).toBe(true)
    expect(items['cursor:mcp:figma']!.tokens).toBe(MCP_SEM_MEDIDA.ferramentas * MCP_SEM_MEDIDA.porFerramenta)
    expect(items['cursor:instrucoes:AGENTS.md']).toBeUndefined()
    expect(items['cursor:projeto:instrucoes:AGENTS.md']!.tokens).toBeGreaterThan(0)
  })

  it('router: user skill, or a project .mdc rule with --projeto', () => {
    const r = cursor.roteador()
    expect(r.arquivo).toBe(join(home.home, '.cursor', 'skills', 'specialist-roteador', 'SKILL.md'))
    expect(r.conector!.alavanca).toEqual({ modo: 'json', arquivo: join(home.home, '.cursor', 'mcp.json'), chave: ['mcpServers', 'specialist-agent'] })
    const rule = cursor.roteador({ projeto: true })
    expect(rule.arquivo).toBe(join(home.projeto, '.cursor', 'rules', 'specialist-roteador.mdc'))
    expect(rule.texto).toMatch(/alwaysApply: false/)
  })

  it('does not create another router when it already sees the Claude Code one', () => {
    write(join(home.home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md'), skill('specialist-roteador', 'x'))
    expect(cursor.roteador().jaVisivel).toBe(true)
  })
})

describe('Codex adapter', { timeout: 30000 }, () => {
  const home = createFakeHome()
  const codex = criarCodex({ home: home.home, projeto: home.projeto, env: {}, os: 'linux' })
  const items = byId(codex.inventario({}))

  it('skills from ~/.agents/skills with the path in the cost; skills.config disables', () => {
    const s = items['codex:skill:codex-data']!
    expect(s.gerenciavel).toBe(true)
    expect(s.tokens).toBe(custoListagem('codex-data', 'Pandas and CSV data analysis.', { extra: join(home.home, '.agents', 'skills', 'codex-data', 'SKILL.md') }))
    expect(items['codex:skill:skill-desligada']!.ligado).toBe(false)
    expect(items['codex:skill:skill-desligada']!.tokens).toBe(0)
  })

  it('connectors from config.toml, with enabled = false and the toml toggle', () => {
    expect(items['codex:mcp:blender']!.ligado).toBe(true)
    expect(items['codex:mcp:blender']!.alavanca).toEqual({ modo: 'toml', arquivo: join(home.home, '.codex', 'config.toml'), tabela: ['mcp_servers', 'blender'] })
    expect(items['codex:mcp:parado']!.ligado).toBe(false)
    expect(items['codex:mcp:parado']!.tokens).toBe(0)
    expect(codex.conectores().map((c) => c.nome)).toEqual(['blender', 'parado'])
  })

  it('AGENTS.md from CODEX_HOME (the override wins) and from the project', () => {
    expect(items['codex:instrucoes:AGENTS.md']!.tokens).toBe(estimarTokens('# Codex\n\nSempre rode os testes.\n'))
    expect(items['codex:projeto:instrucoes:AGENTS.md']).toBeTruthy()
    write(join(home.home, '.codex', 'AGENTS.override.md'), 'override')
    expect(byId(codex.inventario({}))['codex:instrucoes:AGENTS.override.md']!.tokens).toBe(estimarTokens('override'))
  })

  it('CODEX_HOME changes the folder; router in ~/.agents/skills and a table in config.toml', () => {
    const other = join(home.raiz, 'codex-home')
    write(join(other, 'config.toml'), '[mcp_servers.so-aqui]\ncommand = "x"\n')
    const c2 = criarCodex({ home: home.home, projeto: null, env: { CODEX_HOME: other }, os: 'linux' })
    expect(c2.conectores().map((c) => c.nome)).toEqual(['so-aqui'])
    const r = codex.roteador()
    expect(r.arquivo).toBe(join(home.home, '.agents', 'skills', 'specialist-roteador', 'SKILL.md'))
    expect(r.conector!.alavanca).toEqual({ modo: 'toml', arquivo: join(home.home, '.codex', 'config.toml'), tabela: ['mcp_servers', 'specialist-agent'] })
  })

  it('without the AI\'s folder, the AI is not present', () => {
    const empty = createFakeHome()
    const env = { home: join(empty.raiz, 'ninguem'), projeto: null, env: {}, os: 'linux' as const }
    expect(criarCodex(env).presente()).toBe(false)
    expect(criarCursor(env).presente()).toBe(false)
    expect(criarClaude(env).presente()).toBe(false)
    expect(criarClaude(env).inventario({})).toEqual([])
  })
})

describe('Specialist Agent connector on Windows: cmd /c npx (R14)', () => {
  const ARGS = ['-y', 'specialist-agent', 'mcp', '--compacto']

  it('Cursor and Codex with os: win register cmd /c npx, like Claude Code; outside Windows it stays npx', () => {
    const home = createFakeHome()
    const env = (os: 'win' | 'linux' | 'mac') => ({ home: home.home, projeto: home.projeto, env: {}, os })
    for (const create of [criarClaude, criarCursor, criarCodex]) {
      expect(create(env('win')).roteador().conector!.valor, create.name).toEqual({ ...(create === criarClaude ? { type: 'stdio' } : {}), command: 'cmd', args: ['/c', 'npx', ...ARGS] })
      for (const os of ['linux', 'mac'] as const) expect(create(env(os)).roteador().conector!.valor.command, `${create.name} ${os}`).toBe('npx')
    }
    expect(criarCursor(env('linux')).roteador().conector!.valor).toEqual({ command: 'npx', args: ARGS })
  })
})
