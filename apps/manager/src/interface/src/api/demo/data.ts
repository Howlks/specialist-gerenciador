// Demo sample data: what is "installed", status, 90 days of usage, PC and sponsorship.
import type { CatalogItem } from '../../../../shared/catalog'
import type { CommunityFeed, Entry, Feed, Hardware, Lang, OS, Paths, Settings, StatusInfo, UsageByDays, UsageTotals } from '../../../../shared/types'
import { dayKey } from '../../lib/format'
import { DEMO_IN_USE, DEMO_RELEASED } from './versions'

const BR_ZONES = ['America/Sao_Paulo', 'America/Rio_Branco', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Maceio', 'America/Bahia', 'America/Araguaina', 'America/Santarem', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Eirunepe', 'America/Noronha']
const DAY = 864e5

export function browserLang(): Lang {
  let tz = ''
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    // no time zone: decides only by the browser language
  }
  return (navigator.languages || [navigator.language]).some((l) => /^pt\b/i.test(l)) || BR_ZONES.includes(tz) ? 'pt' : 'en'
}

export function browserOS(): OS {
  const p = navigator.platform || navigator.userAgent
  return /Mac/.test(p) ? 'mac' : /Win/.test(p) ? 'win' : 'linux'
}

export function demoPaths(os: OS): Paths & { sep: string } {
  const home = os === 'win' ? 'C:\\Users\\voce' : os === 'mac' ? '/Users/voce' : '/home/voce'
  const sep = os === 'win' ? '\\' : '/'
  return { base: home + sep + 'SpecialistAgent', claudeDir: home + sep + '.claude', home, sep }
}

export const demoSettings = (): Settings => ({ lang: 'auto', theme: 'auto', base: '', autoCheck: true, notify: true, autoUpdate: false, lastCheck: new Date(Date.now() - 2 * 3600e3).toISOString() })

const ago = (d: number) => new Date(Date.now() - d * DAY).toISOString()
const NO_INV = { skills: [], commands: [], agents: [], mcp: [] }

/** What a sample plugin weighs: the same number in the list, the drawer and the tips. */
export const demoPluginTokens = (skills = 0) => (skills ? 180 + skills * 95 : 0)

export function demoEntries(byId: Record<string, CatalogItem>, os: OS, paths: Paths & { sep: string }): Entry[] {
  const { sep, home } = paths
  const P = (id: string, item: string, o: Partial<Entry>): Entry => ({
    key: 'plugin:' + id, source: 'plugin', id, ai: 'claude', itemId: item, kind: byId[item]?.kind || 'plugin', name: byId[item]?.name || id, enabled: true, scope: 'user',
    marketplace: id.split('@')[1], path: paths.claudeDir + sep + 'plugins' + sep + 'cache' + sep + id.split('@')[1], can: { toggle: true, update: true, remove: true, open: true }, inventory: NO_INV, tokens: demoPluginTokens(o.inventory?.skills.length), ...o,
  })
  const anth = byId['anthropic-skills']?.name || 'Anthropic'
  const list: Entry[] = [
    P('superpowers@claude-plugins-official', 'superpowers', { version: '6.3.1', installedAt: ago(41), updatedAt: ago(41), inventory: { skills: ['brainstorming', 'test-driven-development', 'systematic-debugging', 'writing-plans', 'executing-plans'], commands: ['brainstorm', 'write-plan'], agents: ['code-reviewer'], mcp: [] } }),
    P('ui-ux-pro-max@ui-ux-pro-max-skill', 'ui-ux-pro-max', { version: '2.5.0', installedAt: ago(20), inventory: { skills: ['ui-ux-pro-max'], commands: [], agents: [], mcp: [] } }),
    P('frontend-design@claude-plugins-official', 'frontend-design', { version: '1.1.1', installedAt: ago(60), inventory: { skills: ['frontend-design'], commands: [], agents: [], mcp: [] } }),
    P('document-skills@anthropic-agent-skills', 'anthropic-skills', { name: anth + ' · document-skills', version: '1.0.0', installedAt: ago(75), inventory: { skills: ['pdf', 'docx', 'xlsx', 'pptx'], commands: [], agents: [], mcp: [] } }),
    P('example-skills@anthropic-agent-skills', 'anthropic-skills', { name: anth + ' · example-skills', version: '1.0.0', installedAt: ago(75), inventory: { skills: ['algorithmic-art', 'canvas-design', 'slack-gif-creator', 'theme-factory', 'web-artifacts-builder'], commands: [], agents: [], mcp: [] } }),
    P('claude-hud@claude-hud', 'claude-hud', { version: '0.13.0', installedAt: ago(33) }),
    P('savvy-progress@claude-kit', 'savvy-progress', { version: '1.2.0', enabled: false, installedAt: ago(12) }),
    P('skins@hellosverre-mods', 'claude-skins', { version: '0.4.1', installedAt: ago(9) }),
    { key: 'skill:emil-design-eng', source: 'skill', id: 'emil-design-eng', ai: 'claude', itemId: 'emil', kind: 'skill', name: byId.emil?.name || 'emil-design-eng', enabled: true, path: paths.claudeDir + sep + 'skills' + sep + 'emil-design-eng', tokens: 64, can: { toggle: true, update: false, remove: true, open: true } },
    { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', ai: 'claude', itemId: 'roblox', kind: 'skill', name: byId.roblox?.name || 'roblox-game', enabled: true, commit: DEMO_IN_USE, remote: 'https://github.com/brockmartin/roblox-game-skill', path: paths.claudeDir + sep + 'skills' + sep + 'roblox-game', tokens: 58, can: { toggle: true, update: true, remove: true, open: true } },
    { key: 'skill:commit-helper', source: 'skill', id: 'commit-helper', ai: 'claude', itemId: null, kind: 'skill', name: 'commit-helper', description: 'Writes commit messages in the team style.', enabled: true, path: paths.claudeDir + sep + 'skills' + sep + 'commit-helper', tokens: 41, can: { toggle: true, update: false, remove: true, open: true } },
    // Agents (core/agents-in-catalog.md): one of the user's, used, and a catalog item never called.
    { key: 'agent:db-migrator', source: 'agent', id: 'db-migrator', ai: 'claude', itemId: null, kind: 'agent', name: 'db-migrator', description: 'Plans and checks database migrations.', enabled: true, scope: 'user', path: paths.claudeDir + sep + 'agents' + sep + 'db-migrator.md', tokens: 38, can: { toggle: true, update: false, remove: true, open: false } },
    { key: 'folder:agency-code-agents', source: 'folder', id: 'agency-code-agents', ai: 'claude', itemId: 'agency-code-agents', kind: 'agent', name: byId['agency-code-agents']?.name || 'agency-code-agents', enabled: true, installedAt: ago(30), remote: 'https://github.com/msitarzewski/agency-agents', path: paths.base + sep + 'agency-code-agents', inventory: { ...NO_INV, agents: (byId['agency-code-agents']?.i.agents || []).map((a) => a.name) }, tokens: 170, can: { toggle: true, update: true, remove: true, open: true } },
    { key: 'mcp:playwright', source: 'mcp', id: 'playwright', ai: 'claude', itemId: 'playwright-mcp', kind: 'mcp', name: byId['playwright-mcp']?.name || 'Playwright', enabled: true, version: 'latest', transport: 'stdio', description: 'npx @playwright/mcp@latest', alwaysLatest: true, tokens: 9000, tokensEstimated: true, can: { toggle: true, update: false, remove: true, open: false } },
    { key: 'mcp:supabase', source: 'mcp', id: 'supabase', ai: 'claude', itemId: 'supabase-mcp', kind: 'mcp', name: byId['supabase-mcp']?.name || 'Supabase', enabled: true, transport: 'http', description: 'https://mcp.supabase.com/mcp', alwaysLatest: true, tokens: 9000, tokensEstimated: true, can: { toggle: true, update: false, remove: true, open: false } },
    // The other AIs (manage-cursor-and-codex.md): the skill of ~/.agents/skills counts in each one that reads the folder.
    { key: 'cursor:skill:threejs-game', source: 'skill', id: 'threejs-game', ai: 'cursor', itemId: 'threejs-game', kind: 'skill', name: byId['threejs-game']?.name || 'threejs-game', enabled: true, commit: '4b8e2d1', remote: 'https://github.com/majidmanzarpour/threejs-game-skills', path: home + sep + '.cursor' + sep + 'skills' + sep + 'threejs-game', scope: 'user', tokens: 52, can: { toggle: true, update: true, remove: true, open: true } },
    { key: 'cursor:mcp:chrome-devtools', source: 'mcp', id: 'chrome-devtools', ai: 'cursor', itemId: 'chrome-devtools', kind: 'mcp', name: byId['chrome-devtools']?.name || 'Chrome DevTools', enabled: true, version: 'latest', transport: 'stdio', description: 'npx chrome-devtools-mcp@latest', alwaysLatest: true, scope: 'user', tokens: 9000, tokensEstimated: true, can: { toggle: true, update: false, remove: true, open: false } },
    { key: 'codex:skill:ctf-skills', source: 'skill', id: 'ctf-skills', ai: 'codex', itemId: 'ctf-skills', kind: 'skill', name: byId['ctf-skills']?.name || 'ctf-skills', enabled: true, path: home + sep + '.agents' + sep + 'skills' + sep + 'ctf-skills', scope: 'user', tokens: 47, alsoIn: ['cursor', 'antigravity', 'vscode', 'gemini-cli', 'windsurf', 'opencode'], can: { toggle: true, update: false, remove: true, open: true } },
    { key: 'antigravity:skill:emil-design-eng', source: 'skill', id: 'emil-design-eng', ai: 'antigravity', itemId: 'emil', kind: 'skill', name: byId.emil?.name || 'emil-design-eng', enabled: true, path: [home, '.gemini', 'config', 'skills', 'emil-design-eng'].join(sep), scope: 'user', tokens: 74, can: { toggle: true, update: false, remove: true, open: true } },
    { key: 'vscode:mcp:comfyui', source: 'mcp', id: 'comfyui', ai: 'vscode', itemId: 'comfyui-mcp', kind: 'mcp', name: byId['comfyui-mcp']?.name || 'comfyui', enabled: true, transport: 'stdio', description: 'npx -y comfyui-mcp', scope: 'user', tokens: 9000, tokensEstimated: true, can: { toggle: true, update: false, remove: true, open: false } },
    { key: 'gemini-cli:mcp:blender', source: 'mcp', id: 'blender', ai: 'gemini-cli', itemId: 'blender-mcp', kind: 'mcp', name: byId['blender-mcp']?.name || 'blender', enabled: true, transport: 'stdio', description: 'uvx mcp-for-blender', scope: 'user', tokens: 9000, tokensEstimated: true, can: { toggle: true, update: false, remove: true, open: false } },
    { key: 'windsurf:mcp:task-master-ai', source: 'mcp', id: 'task-master-ai', ai: 'windsurf', itemId: 'task-master', kind: 'mcp', name: byId['task-master']?.name || 'task-master-ai', enabled: true, transport: 'stdio', description: 'npx -y task-master-ai', scope: 'user', tokens: 9000, tokensEstimated: true, can: { toggle: true, update: false, remove: true, open: false } },
    { key: 'opencode:mcp:godot', source: 'mcp', id: 'godot', ai: 'opencode', itemId: 'godot-mcp', kind: 'mcp', name: byId['godot-mcp']?.name || 'godot', enabled: false, stored: true, transport: 'stdio', description: 'npx -y @coding-solo/godot-mcp', scope: 'user', tokens: 9000, tokensEstimated: true, can: { toggle: true, update: false, remove: false, open: false } },
    { key: 'folder:open-webui', source: 'folder', id: 'open-webui', itemId: 'open-webui', kind: 'app', name: byId['open-webui']?.name || 'Open WebUI', enabled: null, path: paths.base + sep + 'open-webui', venv: true, can: { toggle: false, update: true, remove: true, open: true } },
    { key: 'program:ollama', source: 'program', id: 'ollama', itemId: 'ollama', kind: 'app', name: byId.ollama?.name || 'Ollama', enabled: null, path: os === 'win' ? 'C:\\Users\\voce\\AppData\\Local\\Programs\\Ollama\\ollama.exe' : '/usr/local/bin/ollama', can: { toggle: false, update: true, remove: false, open: true } },
    { key: 'program:yt-dlp', source: 'program', id: 'yt-dlp', itemId: 'yt-dlp', kind: 'cli', name: byId['yt-dlp']?.name || 'yt-dlp', enabled: null, version: '2026.10.22', can: { toggle: false, update: true, remove: false, open: false } },
  ]
  return list.filter((e) => !e.itemId || byId[e.itemId])
}

export function demoStatuses(entries: Entry[], checkedAt: string): Record<string, StatusInfo> {
  const s: Record<string, StatusInfo> = {
    'plugin:superpowers@claude-plugins-official': { status: 'update', latest: '6.4.2', checkedAt },
    'plugin:claude-hud@claude-hud': { status: 'update', latest: '0.14.2', checkedAt },
    'skill:roblox-game': { status: 'update', latest: DEMO_RELEASED.slice(0, 7), checkedAt },
    'skill:commit-helper': { status: 'unknown', checkedAt },
    'agent:db-migrator': { status: 'unknown', checkedAt },
    'folder:open-webui': { status: 'update', latest: '0.7.4', checkedAt },
    'program:ollama': { status: 'unknown', checkedAt },
  }
  for (const e of entries) if (!s[e.key]) s[e.key] = { status: 'current', checkedAt }
  return s
}

// Sample usage: 90 days generated with fixed numbers so the preview does not change on every open.
const RATE: Record<string, number> = { 'skill:superpowers:brainstorming': 0.5, 'skill:superpowers:systematic-debugging': 0.38, 'skill:superpowers:test-driven-development': 0.3, 'skill:superpowers:writing-plans': 0.27, 'skill:ui-ux-pro-max': 0.55, 'skill:frontend-design:frontend-design': 0.7, 'skill:pdf': 0.2, 'skill:docx': 0.1, 'skill:emil-design-eng': 0.14, 'skill:commit-helper': 0.42, 'mcp:playwright': 0.9, 'agent:Explore': 0.85, 'agent:general-purpose': 0.45, 'agent:Plan': 0.18, 'agent:superpowers:code-reviewer': 0.2, 'agent:db-migrator': 0.16, 'agent:release-notes': 0.12, 'agent:old-helper': 0.06 }

/** The agent files of the sample: one of the user, one of a project (usage.md R19). */
export function demoAgentFiles(paths: Paths & { sep: string }): Record<string, { kind: 'user' | 'project'; path: string; project?: string }> {
  const { sep } = paths
  const project = paths.home + sep + 'projetos' + sep + 'loja'
  return {
    'db-migrator': { kind: 'user', path: paths.claudeDir + sep + 'agents' + sep + 'db-migrator.md' },
    'release-notes': { kind: 'project', path: project + sep + '.claude' + sep + 'agents' + sep + 'release-notes.md', project },
  }
}

export function demoUsage(now = Date.now()): UsageByDays {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const day = (n: number) => dayKey(new Date(now - n * DAY))
  const events: Record<string, Record<string, number>> = {}
  for (let n = 0; n < 90; n++) {
    const wk = new Date(now - n * DAY).getDay()
    const busy = wk === 0 || wk === 6 ? 0.35 : 1
    for (const [k, r] of Object.entries(RATE)) {
      const c = Math.floor(rnd() * 3 * r * busy + (rnd() < r * busy ? 1 : 0))
      if (c) (events[day(n)] ||= {})[k] = c
    }
  }
  const totals = (days: number): UsageTotals => {
    const from = day(days - 1)
    const count: Record<string, number> = {}
    const last: Record<string, string> = {}
    const perDay: Record<string, number> = {}
    const perFolder: Record<string, Record<string, number>> = {}
    for (const [d, keys] of Object.entries(events)) {
      for (const [k, n] of Object.entries(keys)) {
        if (!last[k] || d > last[k]) last[k] = d
        if (d < from) continue
        count[k] = (count[k] || 0) + n
        perDay[d] = (perDay[d] || 0) + n
        // One plugin is only used in one project, for the scope tip (system-tips.md R7).
        const folder = k === 'skill:ui-ux-pro-max' ? 'loja' : (['loja', 'blog', 'api'] as const)[d.charCodeAt(9) % 3]!
        const by = (perFolder[k] ||= {})
        by[folder] = (by[folder] || 0) + n
      }
    }
    return { days, from, count, last, perDay, files: 38, folders: 3, perFolder, updatedAt: new Date(now).toISOString() }
  }
  return { 7: totals(7), 30: totals(30), 90: totals(90) }
}

export function demoHardware(os: OS): Hardware {
  const prereqs = { git: true, uv: true, node: true, ffmpeg: false, espeak: false, docker: false, claude: true }
  if (os === 'mac') return { pc: { os, brand: 'apple', vram: null, ram: 16, name: 'Apple M2', source: 'system_profiler' }, prereqs, freeDisk: 180 }
  return { pc: { os, brand: 'nvidia', vram: 8, ram: 32, name: 'NVIDIA GeForce RTX 4060', source: 'nvidia-smi' }, prereqs, freeDisk: 85 }
}

/** Sample weekly star gains (the catalog's `trending`), so "Em alta esta semana" shows in the demo (community.md R13). */
export const DEMO_TRENDING: Readonly<Record<string, number>> = { 'ui-ux-pro-max': 1840, comfyui: 1210, 'open-design': 960, voicebox: 610, 'frontend-design': 420, agents: 380, wan22: 150 }

/** Sample community packs (community.md R13): one partly installed, one for advanced use, one with an item to review. */
export const demoCommunity = (): CommunityFeed => ({
  version: 1,
  generatedAt: '2026-12-01T08:23:00.000Z',
  packs: [
    { number: 31, title: 'Design de interface caprichado', author: { login: 'ana-dev', avatar: '' }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/31', createdAt: '2026-11-28', items: ['frontend-design', 'ui-ux-pro-max', 'emil', 'open-design'] },
    { number: 27, title: 'Engenharia reversa de apps Android', author: { login: 'rafa-sec', avatar: '' }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/27', createdAt: '2026-11-20', items: ['apktool', 'android-re', 'frida'] },
    { number: 22, title: 'Dublagem em casa', author: { login: '', avatar: '' }, url: 'https://github.com/Howlks/specialist-gerenciador/issues/22', createdAt: '2026-11-12', items: ['voice-pro', 'open-dubbing', 'kokoro'] },
  ],
})

export const demoFeed = (lang: Lang): Feed => ({
  version: 1,
  affiliates: { notice: 'Link de afiliado: o Specialist Agent pode ganhar uma comissão, sem custo extra para você.', noticeEn: 'Affiliate link: Specialist Agent may earn a commission at no extra cost to you.', cloud: { name: 'RunPod', url: 'https://www.runpod.io' } },
  funding: {},
  // Sample counts for the sidebar's GitHub link (community.md R11).
  github: { repo: 'Howlks/specialist-gerenciador', stars: 1234, forks: 56 },
})

