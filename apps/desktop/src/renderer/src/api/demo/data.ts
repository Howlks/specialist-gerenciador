// Dados de exemplo da demonstração: o que está "instalado", status, uso de 90 dias, PC e patrocínio.
import type { CatalogItem } from '../../../../shared/catalog'
import type { Entry, Feed, Hardware, Lang, OS, Paths, Settings, StatusInfo, UsageByDays, UsageTotals } from '../../../../shared/types'
import { dayKey } from '../../lib/format'

const BR_ZONES = ['America/Sao_Paulo', 'America/Rio_Branco', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande', 'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Maceio', 'America/Bahia', 'America/Araguaina', 'America/Santarem', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Eirunepe', 'America/Noronha']
const DAY = 864e5

export function browserLang(): Lang {
  let tz = ''
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone
  } catch {
    // sem fuso: decide só pelo idioma do navegador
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

export const demoSettings = (): Settings => ({ lang: 'auto', theme: 'auto', base: '', autoCheck: true, bridge: true, notify: true, autoUpdate: true, lastCheck: new Date(Date.now() - 2 * 3600e3).toISOString() })

const ago = (d: number) => new Date(Date.now() - d * DAY).toISOString()
const NO_INV = { skills: [], commands: [], agents: [], mcp: [] }

export function demoEntries(byId: Record<string, CatalogItem>, os: OS, paths: Paths & { sep: string }): Entry[] {
  const { sep } = paths
  const P = (id: string, item: string, o: Partial<Entry>): Entry => ({
    key: 'plugin:' + id, source: 'plugin', id, itemId: item, kind: byId[item]?.kind || 'plugin', name: byId[item]?.name || id, enabled: true, scope: 'user',
    marketplace: id.split('@')[1], path: paths.claudeDir + sep + 'plugins' + sep + 'cache' + sep + id.split('@')[1], can: { toggle: true, update: true, remove: true, open: true }, inventory: NO_INV, ...o,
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
    { key: 'skill:emil-design-eng', source: 'skill', id: 'emil-design-eng', itemId: 'emil', kind: 'skill', name: byId.emil?.name || 'emil-design-eng', enabled: true, path: paths.claudeDir + sep + 'skills' + sep + 'emil-design-eng', tokens: 64, can: { toggle: true, update: false, remove: true, open: true } },
    { key: 'skill:roblox-game', source: 'skill', id: 'roblox-game', itemId: 'roblox', kind: 'skill', name: byId.roblox?.name || 'roblox-game', enabled: true, commit: '9f2c1ab', remote: 'https://github.com/brockmartin/roblox-game-skill', path: paths.claudeDir + sep + 'skills' + sep + 'roblox-game', tokens: 58, can: { toggle: true, update: true, remove: true, open: true } },
    { key: 'skill:commit-helper', source: 'skill', id: 'commit-helper', itemId: null, kind: 'skill', name: 'commit-helper', description: 'Writes commit messages in the team style.', enabled: true, path: paths.claudeDir + sep + 'skills' + sep + 'commit-helper', tokens: 41, can: { toggle: true, update: false, remove: true, open: true } },
    { key: 'mcp:playwright', source: 'mcp', id: 'playwright', itemId: 'playwright-mcp', kind: 'mcp', name: byId['playwright-mcp']?.name || 'Playwright', enabled: true, version: 'latest', transport: 'stdio', description: 'npx @playwright/mcp@latest', alwaysLatest: true, can: { toggle: true, update: false, remove: true, open: false } },
    { key: 'mcp:supabase', source: 'mcp', id: 'supabase', itemId: 'supabase-mcp', kind: 'mcp', name: byId['supabase-mcp']?.name || 'Supabase', enabled: true, transport: 'http', description: 'https://mcp.supabase.com/mcp', alwaysLatest: true, can: { toggle: true, update: false, remove: true, open: false } },
    { key: 'folder:open-webui', source: 'folder', id: 'open-webui', itemId: 'open-webui', kind: 'app', name: byId['open-webui']?.name || 'Open WebUI', enabled: null, path: paths.base + sep + 'open-webui', venv: true, can: { toggle: false, update: true, remove: true, open: true } },
    { key: 'program:ollama', source: 'program', id: 'ollama', itemId: 'ollama', kind: 'app', name: byId.ollama?.name || 'Ollama', enabled: null, path: os === 'win' ? 'C:\\Users\\voce\\AppData\\Local\\Programs\\Ollama\\ollama.exe' : '/usr/local/bin/ollama', can: { toggle: false, update: true, remove: false, open: true } },
    { key: 'program:yt-dlp', source: 'program', id: 'yt-dlp', itemId: 'yt-dlp', kind: 'cli', name: byId['yt-dlp']?.name || 'yt-dlp', enabled: null, version: '2026.10.22', can: { toggle: false, update: true, remove: false, open: false } },
  ]
  return list.filter((e) => !e.itemId || byId[e.itemId])
}

export function demoStatuses(entries: Entry[], checkedAt: string): Record<string, StatusInfo> {
  const s: Record<string, StatusInfo> = {
    'plugin:superpowers@claude-plugins-official': { status: 'atualizar', latest: '6.4.2', checkedAt },
    'plugin:claude-hud@claude-hud': { status: 'atualizar', latest: '0.14.2', checkedAt },
    'skill:roblox-game': { status: 'parado', checkedAt },
    'skill:commit-helper': { status: 'desconhecido', checkedAt },
    'folder:open-webui': { status: 'atualizar', latest: '0.7.4', checkedAt },
    'program:ollama': { status: 'desconhecido', checkedAt },
  }
  for (const e of entries) if (!s[e.key]) s[e.key] = { status: 'atualizado', checkedAt }
  return s
}

// Uso de exemplo: 90 dias gerados com números fixos para a prévia não mudar a cada abertura.
const RATE: Record<string, number> = { 'skill:superpowers:brainstorming': 0.5, 'skill:superpowers:systematic-debugging': 0.38, 'skill:superpowers:test-driven-development': 0.3, 'skill:superpowers:writing-plans': 0.27, 'skill:ui-ux-pro-max': 0.55, 'skill:frontend-design:frontend-design': 0.7, 'skill:pdf': 0.2, 'skill:docx': 0.1, 'skill:emil-design-eng': 0.14, 'skill:commit-helper': 0.42, 'mcp:playwright': 0.9, 'agent:Explore': 0.85, 'agent:general-purpose': 0.45, 'agent:Plan': 0.18, 'agent:superpowers:code-reviewer': 0.2 }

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
    for (const [d, keys] of Object.entries(events)) {
      for (const [k, n] of Object.entries(keys)) {
        if (!last[k] || d > last[k]) last[k] = d
        if (d < from) continue
        count[k] = (count[k] || 0) + n
        perDay[d] = (perDay[d] || 0) + n
      }
    }
    return { days, from, count, last, perDay, files: 38, updatedAt: new Date(now).toISOString() }
  }
  return { 7: totals(7), 30: totals(30), 90: totals(90) }
}

export function demoHardware(os: OS): Hardware {
  const prereqs = { git: true, uv: true, node: true, ffmpeg: false, espeak: false, docker: false, claude: true }
  if (os === 'mac') return { pc: { os, brand: 'apple', vram: null, ram: 16, name: 'Apple M2', source: 'system_profiler' }, prereqs }
  return { pc: { os, brand: 'nvidia', vram: 8, ram: 32, name: 'NVIDIA GeForce RTX 4060', source: 'nvidia-smi' }, prereqs }
}

export const demoFeed = (lang: Lang): Feed => ({
  versao: 1,
  patrocinios: [{ nome: lang === 'en' ? 'Your brand here' : 'Sua marca aqui', url: 'https://specialistagent.com.br', texto: 'Exemplo de anúncio. Este espaço é vendido por mês.', textoEn: 'Sample ad. This space is sold monthly.' }],
  afiliados: { aviso: 'Link de afiliado: o Specialist Agent pode ganhar uma comissão, sem custo extra para você.', avisoEn: 'Affiliate link: Specialist Agent may earn a commission at no extra cost to you.', nuvem: { nome: 'RunPod', url: 'https://www.runpod.io' } },
  pro: { nome: 'Specialist Agent Pro', proUrl: 'https://specialistagent.com.br', proPreco: '' },
  apoio: {},
})

