// A store that 3.2.0 (and every version before english-names R26) left in ~/.specialist-agent is not read: its files and
// folders have Portuguese names (`biblioteca/manifesto.json`, `perfis.json`, `mcp-medidas.json`) and the router is
// `specialist-roteador`. No migration (english-names R14): the library starts empty, never changes the old files and
// writes the English ones. The fixture is written by hand, as 3.2.0 left it, in a fake home folder.
import { describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { MANAGER_ROUTER_NAME, createContextController, managerRouterSkill, useManagerLanguage } from '@specialist-agent/core/node/context-controller'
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

/** What 3.2.0 left after `library store frontend-ui --ai claude`, with a pinned skill, a user profile and a measured server. */
function store320() {
  const home = join(tempFolder('sa-store-320-'), 'home')
  const root = join(home, '.specialist-agent')
  const lib = join(root, 'biblioteca')
  write(join(home, '.claude', 'skills', 'frontend-ui', 'SKILL.md'), skill('frontend-ui', 'Build web pages with React and Tailwind.'))
  write(join(home, '.claude', 'skills', 'remotion-video', 'SKILL.md'), skill('remotion-video', 'Create videos with Remotion.'))
  mkdirSync(join(lib, 'claude', 'skill'), { recursive: true })
  renameSync(join(home, '.claude', 'skills', 'frontend-ui'), join(lib, 'claude', 'skill', 'frontend-ui'))
  write(join(home, '.claude.json'), { mcpServers: { playwright: { type: 'stdio', command: 'npx', args: ['@playwright/mcp@latest'] }, 'specialist-agent': { type: 'stdio', ...SERVER_3_2_0 } } })
  const router = join(home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md')
  write(router, ROUTER_3_2_0)
  const manifest = {
    versao: 1,
    guardados: [{ id: 'claude:skill:frontend-ui', ia: 'claude', tipo: 'skill', nome: 'frontend-ui', tokens: 14, alavanca: { modo: 'arquivo', caminho: join(home, '.claude', 'skills', 'frontend-ui') }, para: join(lib, 'claude', 'skill', 'frontend-ui'), em: '2026-11-20T12:00:00.000Z' }],
    criados: [{ ia: 'claude', alavanca: { modo: 'arquivo', caminho: router }, valor: ROUTER_3_2_0 }],
    perfis: { claude: { ativo: 'meu', antes: [], em: '2026-11-20T12:00:01.000Z' } },
  }
  write(join(lib, 'manifesto.json'), JSON.stringify(manifest, null, 2) + '\n')
  write(join(root, 'perfis.json'), { versao: 1, fixos: ['remotion-video'], perfis: { meu: { nome: 'Meu', descricao: 'Mine', palavras: ['godot'], incluir: ['frontend-ui'] } } })
  // The fingerprint of `npx @playwright/mcp@latest` (sha256 of [command, args, url], 16 characters).
  write(join(root, 'mcp-medidas.json'), { e2d840ddc8dcdfff: { ferramentas: [{ name: 'browser_click', description: 'Click', inputSchema: { type: 'object' } }], em: '2026-11-20T12:00:00.000Z' } })
  const ctl = createContextController({ home, project: null, env: {}, os: 'linux', catalog: null })
  return { home, root, ctl }
}

describe('a library store written by 3.2.0 (english-names R26)', () => {
  it('is not read: nothing in the library, no active profile, no pin, no user profile and no measurement', () => {
    const { ctl } = store320()
    const [claude] = ctl.context(['claude'])
    expect(claude!.items.filter((i) => i.inLibrary)).toEqual([])
    expect(claude!.profile ?? null).toBeNull()
    expect(claude!.items.find((i) => i.name === 'playwright')).toMatchObject({ estimated: true })
    // The manager's connector keeps its name and stays the manager's.
    expect(claude!.items.find((i) => i.name === 'specialist-agent')).toMatchObject({ enabled: true, manageable: false })
    expect(ctl.profilesConfig().pinned).toEqual([])
    expect(ctl.profiles().find((p) => p.id === 'meu')).toBeUndefined()
    expect(ctl.library.read().stored).toEqual([])
  })

  it('never changes the old files; storing writes the English ones and the router under its English name', () => {
    const { home, root, ctl } = store320()
    const old = snapshot(root)
    const oldRouter = readFileSync(join(home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md'), 'utf8')
    const results = ctl.store(['remotion-video'], { ai: 'claude' })
    expect(results.flatMap((r) => r.errors)).toEqual([])
    const now = snapshot(root)
    for (const [file, text] of Object.entries(old)) expect(now[file], file).toBe(text)
    expect(readFileSync(join(home, '.claude', 'skills', 'specialist-roteador', 'SKILL.md'), 'utf8')).toBe(oldRouter)
    expect(JSON.parse(readFileSync(join(root, 'library', 'manifest.json'), 'utf8'))).toMatchObject({ version: 1, stored: [{ id: 'claude:skill:remotion-video', ai: 'claude' }] })
    expect(readFileSync(join(home, '.claude', 'skills', MANAGER_ROUTER_NAME, 'SKILL.md'), 'utf8')).toBe(managerRouterSkill())
    expect(existsSync(join(root, 'biblioteca', 'claude', 'skill', 'remotion-video'))).toBe(false)
  })

  it('the router the manager writes now is the 3.2.0 one with the English names, plus recommend', () => {
    expect(MANAGER_ROUTER_NAME).toBe('specialist-router')
    const english = ROUTER_3_2_0.replace('specialist-roteador', 'specialist-router').replaceAll('achar_skills', 'find_skills').replaceAll('carregar_skill', 'load_skill').replaceAll('ativar_perfil', 'activate_profile')
    const now = managerRouterSkill()
    expect(now).toMatch(/^description: .*\brecommend\b/m)
    expect(now).toMatch(/^4\. .*`recommend`.*ask the user first\.$/m)
    expect(now.replace(', or recommend for what to turn on or install', '').replace(/^4\. .*\n/m, '')).toBe(english)
  })
})
