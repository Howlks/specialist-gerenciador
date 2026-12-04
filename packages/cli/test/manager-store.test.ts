// A store that the manager's own copy of the controller wrote (3.2.0, before specialist-context) keeps working: the
// library reads the same files in ~/.specialist-agent, with the same formats, and puts every item back exactly as it was.
// The fixture is written by hand, byte for byte as 3.2.0 left it, in a fake home folder.
import { describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createContextController, managerRouterSkill, useManagerLanguage } from '@specialist-agent/core/node/context-controller'
import { snapshot, skill, write } from '../../core/test/fake-home.ts'
import { tempFolder } from './temp-folder.ts'

useManagerLanguage()

/** The router 3.2.0 wrote, as it is on the users' disks. */
const ROUTER_3_2_0 = `---
name: specialist-roteador
description: "Task needs a skill, agent or tool not loaded (video, web, data, games...)? Call achar_skills (specialist-agent MCP)."
---

# Specialist Agent: router

The user's skills, agents and MCP servers that are not needed every day stay in the Specialist Agent library, out of the context.

1. Before work in a new area, call the MCP tool \`achar_skills\` with the task in a few words.
2. If an item fits, call \`carregar_skill\` with its id and follow the instructions it returns.
3. If the task needs several items of one area, call \`ativar_perfil\` with the suggested profile: it changes nothing, it shows what the profile would turn on and the command the user runs in a terminal to apply it (MCP servers come back in a new session).

Skip this for simple questions.
`

const SERVER_3_2_0 = { command: 'npx', args: ['-y', 'specialist-agent', 'mcp', '--compact'] }
const CODEX_TOML = 'model = "gpt-5"\n\n[mcp_servers.blender]\ncommand = "uvx"\nargs = ["blender-mcp"]\n'

/** The user's files before anything went to the library. */
function userFiles(home: string) {
  const cache = join(home, 'plugcache')
  write(join(home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'), skill('frontend-ui', 'Build web pages with React and Tailwind.'))
  write(join(home, '.claude', 'skills', 'remotion-video', 'SKILL.md'), skill('remotion-video', 'Create videos with Remotion.'))
  write(join(home, '.claude', 'agents', 'game-designer.md'), '---\nname: game-designer\ndescription: Designs Godot game levels.\n---\n\nYou design games.\n')
  write(join(home, '.claude', 'settings.json'), { enabledPlugins: { 'vid@mkt': true }, theme: 'dark' })
  write(join(home, '.claude', 'plugins', 'installed_plugins.json'), { version: 2, plugins: { 'vid@mkt': [{ scope: 'user', installPath: join(cache, 'vid'), version: '1.0.0' }] } })
  write(join(cache, 'vid', '.claude-plugin', 'plugin.json'), { name: 'vid', description: 'Video tools' })
  write(join(cache, 'vid', 'skills', 'subtitles', 'SKILL.md'), skill('subtitles', 'Add subtitles to video files.'))
  write(join(home, '.claude.json'), { numStartups: 3, mcpServers: { playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] }, postgres: { type: 'stdio', command: 'npx', args: ['-y', 'postgres-mcp'], env: { PGPASSWORD: 'secret' } } } })
  write(join(home, '.cursor', 'mcp.json'), { mcpServers: { figma: { url: 'https://mcp.figma.com/mcp' } } })
  write(join(home, '.cursor', 'skills', 'cursor-web', 'SKILL.md'), skill('cursor-web', 'Tailwind landing pages.'))
  write(join(home, '.codex', 'config.toml'), CODEX_TOML)
}

/**
 * What 3.2.0 left after `library store frontend-ui postgres vid@mkt game-designer --ai claude`, `library store blender
 * --ai codex`, `library store figma --ai cursor` and `profile meu --ai cursor`, with a pinned skill, a profile of the
 * user's and one measured server.
 */
function store320(home: string) {
  const root = join(home, '.specialist-agent')
  const lib = join(root, 'biblioteca')
  const moveTo = (from: string, to: string) => {
    mkdirSync(dirname(to), { recursive: true })
    renameSync(from, to)
  }
  moveTo(join(home, '.claude', 'skills', 'frontend-ui'), join(lib, 'claude', 'skill', 'frontend-ui'))
  moveTo(join(home, '.claude', 'agents', 'game-designer.md'), join(lib, 'claude', 'agente', 'game-designer.md'))
  moveTo(join(home, '.cursor', 'skills', 'cursor-web'), join(lib, 'cursor', 'skill', 'cursor-web'))
  write(join(lib, 'claude', 'mcp', 'postgres.json'), JSON.stringify({ type: 'stdio', command: 'npx', args: ['-y', 'postgres-mcp'], env: { PGPASSWORD: 'secret' } }, null, 2) + '\n')
  write(join(lib, 'cursor', 'mcp', 'figma.json'), JSON.stringify({ url: 'https://mcp.figma.com/mcp' }, null, 2) + '\n')
  write(join(home, '.claude', 'settings.json'), { enabledPlugins: { 'vid@mkt': false }, theme: 'dark' })
  write(join(home, '.claude.json'), { numStartups: 3, mcpServers: { playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] }, 'specialist-agent': { type: 'stdio', ...SERVER_3_2_0 } } })
  write(join(home, '.cursor', 'mcp.json'), { mcpServers: { 'specialist-agent': SERVER_3_2_0 } })
  write(join(home, '.codex', 'config.toml'), 'model = "gpt-5"\n\n[mcp_servers.blender]\nenabled = false\ncommand = "uvx"\nargs = ["blender-mcp"]\n\n[mcp_servers.specialist-agent]\ncommand = "npx"\nargs = ["-y", "specialist-agent", "mcp", "--compact"]\n')
  const claudeRouter = join(home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md')
  const codexRouter = join(home, '.agents', 'skills', 'specialist-roteador', 'SKILL.md')
  write(claudeRouter, ROUTER_3_2_0)
  write(codexRouter, ROUTER_3_2_0)
  const at = (s: number) => `2026-11-20T12:00:0${s}.000Z`
  const manifest = {
    versao: 1,
    guardados: [
      { id: 'claude:skill:frontend-ui', ia: 'claude', tipo: 'skill', nome: 'frontend-ui', descricao: 'Build web pages with React and Tailwind.', tags: [], tokens: 14, alavanca: { modo: 'arquivo', caminho: join(home, '.claude', 'skills', 'frontend-ui') }, para: join(lib, 'claude', 'skill', 'frontend-ui'), instrucoes: join(lib, 'claude', 'skill', 'frontend-ui', 'SKILL.md'), em: at(0) },
      { id: 'claude:mcp:postgres', ia: 'claude', tipo: 'mcp', nome: 'postgres', descricao: 'npx postgres-mcp', tags: [], tokens: 80, tokensCheio: 1500, alavanca: { modo: 'json', arquivo: join(home, '.claude.json'), chave: ['mcpServers', 'postgres'] }, para: join(lib, 'claude', 'mcp', 'postgres.json'), em: at(1) },
      { id: 'claude:plugin:vid@mkt', ia: 'claude', tipo: 'plugin', nome: 'vid@mkt', descricao: 'Video tools', tags: [], tokens: 12, alavanca: { modo: 'flag', arquivo: join(home, '.claude', 'settings.json'), chave: ['enabledPlugins', 'vid@mkt'] }, para: null, anterior: true, em: at(2) },
      { id: 'claude:agente:game-designer', ia: 'claude', tipo: 'agente', nome: 'game-designer', descricao: 'Designs Godot game levels.', tags: [], tokens: 11, alavanca: { modo: 'arquivo', caminho: join(home, '.claude', 'agents', 'game-designer.md') }, para: join(lib, 'claude', 'agente', 'game-designer.md'), instrucoes: join(lib, 'claude', 'agente', 'game-designer.md'), em: at(3) },
      { id: 'codex:mcp:blender', ia: 'codex', tipo: 'mcp', nome: 'blender', descricao: 'uvx blender-mcp', tags: [], tokens: 1500, tokensCheio: 1500, alavanca: { modo: 'toml', arquivo: join(home, '.codex', 'config.toml'), tabela: ['mcp_servers', 'blender'] }, para: null, anterior: null, em: at(4) },
      { id: 'cursor:mcp:figma', ia: 'cursor', tipo: 'mcp', nome: 'figma', descricao: 'https://mcp.figma.com', tags: [], tokens: 1500, tokensCheio: 1500, alavanca: { modo: 'json', arquivo: join(home, '.cursor', 'mcp.json'), chave: ['mcpServers', 'figma'] }, para: join(lib, 'cursor', 'mcp', 'figma.json'), em: at(5) },
      { id: 'cursor:skill:cursor-web', ia: 'cursor', tipo: 'skill', nome: 'cursor-web', descricao: 'Tailwind landing pages.', tags: [], tokens: 10, alavanca: { modo: 'arquivo', caminho: join(home, '.cursor', 'skills', 'cursor-web') }, para: join(lib, 'cursor', 'skill', 'cursor-web'), instrucoes: join(lib, 'cursor', 'skill', 'cursor-web', 'SKILL.md'), em: at(7) },
    ],
    criados: [
      { ia: 'claude', alavanca: { modo: 'arquivo', caminho: claudeRouter }, valor: ROUTER_3_2_0 },
      { ia: 'claude', alavanca: { modo: 'json', arquivo: join(home, '.claude.json'), chave: ['mcpServers', 'specialist-agent'] }, valor: { type: 'stdio', ...SERVER_3_2_0 }, novo: { arquivo: false, pai: false } },
      { ia: 'codex', alavanca: { modo: 'arquivo', caminho: codexRouter }, valor: ROUTER_3_2_0 },
      { ia: 'codex', alavanca: { modo: 'toml', arquivo: join(home, '.codex', 'config.toml'), tabela: ['mcp_servers', 'specialist-agent'] }, valor: SERVER_3_2_0, novo: { arquivo: false, pai: false } },
      { ia: 'cursor', alavanca: { modo: 'json', arquivo: join(home, '.cursor', 'mcp.json'), chave: ['mcpServers', 'specialist-agent'] }, valor: SERVER_3_2_0, novo: { arquivo: false, pai: false } },
    ],
    perfis: { cursor: { ativo: 'meu', antes: ['cursor:mcp:figma'], em: at(6) } },
    ordens: { [join(home, '.claude.json') + '#mcpServers']: ['playwright', 'postgres'], [join(home, '.cursor', 'mcp.json') + '#mcpServers']: ['figma'] },
  }
  write(join(lib, 'manifesto.json'), JSON.stringify(manifest, null, 2) + '\n')
  write(join(root, 'perfis.json'), { versao: 1, fixos: ['remotion-video'], perfis: { meu: { nome: 'Meu', descricao: 'Mine', palavras: ['godot'], categorias: [], itensCatalogo: [], incluir: ['frontend-ui'], excluir: [] } }, outra: 'keep' })
  // The fingerprint of `npx @playwright/mcp@latest` (sha256 of [command, args, url], 16 characters).
  write(join(root, 'mcp-medidas.json'), { e2d840ddc8dcdfff: { ferramentas: [{ name: 'browser_click', description: 'Click', inputSchema: { type: 'object' } }], em: '2026-11-20T12:00:00.000Z' } })
}

function setup() {
  const home = join(tempFolder('sa-store-320-'), 'home')
  userFiles(home)
  const original = snapshot(home)
  store320(home)
  const ctl = createContextController({ home, project: null, env: {}, os: 'linux', catalog: null })
  return { home, original, ctl, lib: join(home, '.specialist-agent', 'biblioteca') }
}

describe('a library store written by 3.2.0', () => {
  it('reads the stored items, the active profile, the pinned list, the user profile and the measured server', () => {
    const { ctl } = setup()
    const byAi = Object.fromEntries(ctl.context(['claude', 'cursor', 'codex']).map((s) => [s.ai, s]))
    const stored = (ai: string) => byAi[ai]!.items.filter((i) => i.inLibrary).map((i) => i.id).sort()
    expect(stored('claude')).toEqual(['claude:agente:game-designer', 'claude:mcp:postgres', 'claude:plugin:vid@mkt', 'claude:skill:frontend-ui'])
    expect(stored('cursor')).toEqual(['cursor:mcp:figma', 'cursor:skill:cursor-web'])
    expect(stored('codex')).toEqual(['codex:mcp:blender'])
    expect(byAi.cursor!.profile).toBe('meu')
    expect(byAi.claude!.items.find((i) => i.id === 'claude:mcp:postgres')).toMatchObject({ kind: 'mcp', cost: 80, fullTokens: 1500, lever: { mode: 'json', key: ['mcpServers', 'postgres'] } })
    expect(byAi.claude!.items.find((i) => i.id === 'claude:agente:game-designer')).toMatchObject({ kind: 'agent', name: 'game-designer' })
    // The measured server costs its tool names, not the average estimate.
    expect(byAi.claude!.items.find((i) => i.name === 'playwright')).toMatchObject({ estimated: false, tools: ['browser_click'] })
    // The router and the connector 3.2.0 created stay the manager's: on, and never offered to the library.
    expect(byAi.claude!.items.find((i) => i.name === 'specialist-agent')).toMatchObject({ enabled: true, manageable: false })
    expect(ctl.profilesConfig().pinned).toEqual(['remotion-video'])
    expect(ctl.profiles().find((p) => p.id === 'meu')).toMatchObject({ name: 'Meu', keywords: ['godot'], include: ['frontend-ui'] })
    const m = ctl.library.read()
    expect(m.stored).toHaveLength(7)
    expect(m.created).toHaveLength(5)
    expect(m.profiles.cursor).toEqual({ active: 'meu', before: ['cursor:mcp:figma'], at: '2026-11-20T12:00:06.000Z' })
    // Nothing is rewritten just by reading.
    expect(ctl.ensureRouter('claude')).toEqual([])
  })

  it('pinning keeps the user profile and the keys it does not know in perfis.json', () => {
    const { home, ctl } = setup()
    expect(ctl.pin(['caveman'])).toEqual(['remotion-video', 'caveman'])
    expect(JSON.parse(readFileSync(join(home, '.specialist-agent', 'perfis.json'), 'utf8'))).toEqual({
      versao: 1,
      fixos: ['remotion-video', 'caveman'],
      perfis: { meu: { nome: 'Meu', descricao: 'Mine', palavras: ['godot'], categorias: [], itensCatalogo: [], incluir: ['frontend-ui'], excluir: [] } },
      outra: 'keep',
    })
  })

  it('profile --restore and library return --all put every file back as it was and take out what 3.2.0 created', () => {
    const { home, original, ctl, lib } = setup()
    const restored = ctl.restore('cursor')!
    expect(restored.errors).toEqual([])
    expect(restored.enable.map((i) => i.id)).toEqual(['cursor:skill:cursor-web'])
    // figma was in the library before the profile: it stays there.
    expect(ctl.library.read().stored.map((g) => g.id)).toContain('cursor:mcp:figma')
    expect(ctl.library.read().profiles).toEqual({})

    const results = ctl.unstore([], { all: true })
    expect(results.flatMap((r) => r.errors)).toEqual([])
    expect(snapshot(home, (rel) => rel.startsWith('.specialist-agent') || rel.endsWith('.sa-bak'))).toEqual(original)
    expect(existsSync(join(home, '.claude', 'skills', 'specialist-roteador'))).toBe(false)
    expect(existsSync(join(home, '.agents', 'skills', 'specialist-roteador'))).toBe(false)
    const m = JSON.parse(readFileSync(join(lib, 'manifesto.json'), 'utf8'))
    expect(m).toMatchObject({ versao: 1, guardados: [], criados: [], perfis: {} })
    expect(JSON.parse(readFileSync(join(home, '.specialist-agent', 'perfis.json'), 'utf8')).outra).toBe('keep')
  })

  it("the agent's uninstall takes out the router and the connector 3.2.0 created, in every AI", () => {
    const { home, ctl } = setup()
    for (const ai of ['claude', 'cursor', 'codex'] as const) ctl.library.checkCreated(ai)
    expect(ctl.library.removeCreated('claude')).toEqual({ removed: [join(home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md'), join(home, '.claude.json') + ' (mcpServers.specialist-agent)'], kept: [] })
    expect(ctl.library.removeCreated('codex').kept).toEqual([])
    expect(ctl.library.removeCreated('cursor').kept).toEqual([])
    expect(JSON.parse(readFileSync(join(home, '.claude.json'), 'utf8')).mcpServers['specialist-agent']).toBeUndefined()
    expect(JSON.parse(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8')).mcpServers?.['specialist-agent']).toBeUndefined()
    expect(readFileSync(join(home, '.codex', 'config.toml'), 'utf8')).not.toContain('specialist-agent')
    expect(existsSync(join(home, '.agents', 'skills', 'specialist-roteador'))).toBe(false)
  })

  it('the router the manager writes now is the 3.2.0 one with the English tool names, and the 3.2.0 one is never rewritten', () => {
    const english = ROUTER_3_2_0.replaceAll('achar_skills', 'find_skills').replaceAll('carregar_skill', 'load_skill').replaceAll('ativar_perfil', 'activate_profile')
    expect(managerRouterSkill()).toBe(english)
    // While items are stored, the old router stays byte for byte (the library takes it out only as it was created);
    // the connector answers its tool names (legacy-tools.test.ts).
    const { home, ctl } = setup()
    expect(ctl.ensureRouter('claude')).toEqual([])
    ctl.store(['remotion-video'], { ai: 'claude' })
    expect(readFileSync(join(home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md'), 'utf8')).toBe(ROUTER_3_2_0)
  })
})
