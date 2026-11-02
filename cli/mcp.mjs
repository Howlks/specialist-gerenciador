// Conector MCP do Specialist Agent: o próprio Claude (ou outro agente) busca no catálogo, vê packs,
// confere o PC e monta o plano. Instalar mesmo só com a confirmação da pessoa: o conector abre o app
// com o pedido (specialist-agent://) ou devolve os comandos para ela rodar.
// Uso: specialist-agent mcp   (fala JSON-RPC pelo stdin/stdout; mensagens de erro vão para o stderr)
import { createInterface } from 'node:readline'
import { spawn } from 'node:child_process'
import { loadCatalog, indexCatalog, matchesSearch, byStars } from './catalog.mjs'
import { buildPlan, stepText } from './install.mjs'
import { detectHardware, currentOS, verdict } from './hardware.mjs'

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05']
const BR = /^America\/(Sao_Paulo|Rio_Branco|Manaus|Cuiaba|Campo_Grande|Belem|Fortaleza|Recife|Maceio|Bahia|Araguaina|Santarem|Porto_Velho|Boa_Vista|Eirunepe|Noronha)$/

// Português no Brasil ou com o sistema em português; inglês no resto do mundo.
export function mcpLang(env = process.env) {
  if (/^pt/i.test(env.LANG || env.LC_ALL || '')) return 'pt'
  try {
    const o = Intl.DateTimeFormat().resolvedOptions()
    if (/^pt/i.test(o.locale) || BR.test(o.timeZone)) return 'pt'
  } catch {}
  return 'en'
}

const pick = (m, f, lang) => (lang === 'en' && m.en && m.en[f]) || m[f] || ''

function itemCard(m, lang) {
  return {
    id: m.id,
    name: pick(m, 'name', lang),
    kind: m.kind,
    summary: pick(m, 'sub', lang),
    stars: m.gh?.estrelas || 0,
    official: !!m.official,
    security: m.seg ? (m.seg.revisado && m.seg.revisado.nivel) || m.seg.nivel : null,
    worksIn: m.env,
  }
}

export const TOOLS = [
  {
    name: 'search_catalog',
    description: 'Search the Specialist Agent catalog of verified GitHub projects for Claude Code and local AI (plugins, mods, skills, MCP connectors, desktop apps). Use it when the user wants a new capability (video, voice, games, design, reverse engineering...). Returns the most starred matches with a security level (ok, atencao = review first, risco).',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Words to search, e.g. "roblox", "voice clone", "ghidra"' }, kind: { type: 'string', enum: ['plugin', 'mod', 'skill', 'mcp', 'app', 'lib', 'cli'] }, limit: { type: 'number', minimum: 1, maximum: 30 } }, required: ['query'] },
  },
  {
    name: 'get_item',
    description: 'Full details of one catalog item: what it does, how to use it, requirements, whether it runs on this PC, its security check and the packs it belongs to.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'list_packs',
    description: 'List the ready-made packs (combos of items), optionally by theme: terminal, jogos (games), design, midia (video/voice/image), dev, local, reversa (reverse engineering).',
    inputSchema: { type: 'object', properties: { theme: { type: 'string' } } },
  },
  {
    name: 'check_pc',
    description: "Detect this computer's graphics card and memory and say how many catalog apps run well, at the limit, or not at all.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'install_plan',
    description: 'Show the exact install commands for items or packs (use "pack:<id>" for a pack) on this system, including dependencies. Nothing is executed.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 40 } }, required: ['ids'] },
  },
  {
    name: 'open_in_app',
    description: 'Send items or packs to the Specialist Agent desktop app, which shows the plan and asks the user to confirm before installing anything. Use only after the user agreed to install.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 40 } }, required: ['ids'] },
  },
]

// "pack:canal" ou "combo:canal" viram os itens do pack. Ids desconhecidos voltam em "unknown".
export function expandIds(ids, index) {
  const out = []
  const unknown = []
  for (const raw of ids || []) {
    const id = String(raw).trim().toLowerCase()
    const pack = /^(pack|combo):(.+)$/.exec(id)
    if (pack && index.packById[pack[2]]) index.packById[pack[2]].mods.forEach((x) => out.push(x))
    else if (index.byId[id]) out.push(id)
    else if (index.packById[id]) index.packById[id].mods.forEach((x) => out.push(x))
    else unknown.push(raw)
  }
  return { ids: [...new Set(out)], unknown }
}

function openDeepLink(url, os) {
  try {
    const p = os === 'win' ? spawn('cmd', ['/d', '/c', 'start', '""', url], { detached: true, stdio: 'ignore', windowsHide: true }) : spawn(os === 'mac' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' })
    p.on('error', () => {})
    p.unref()
    return true
  } catch {
    return false
  }
}

// Cada ferramenta devolve um objeto; o servidor transforma em texto JSON para o agente.
export function createTools({ catalog, os = currentOS(), lang = mcpLang(), detect = () => detectHardware({ os }), open = openDeepLink } = {}) {
  const index = indexCatalog(catalog)
  let pc = null
  const getPC = () => (pc = pc || detect())
  return {
    search_catalog({ query, kind, limit = 10 }) {
      const words = String(query || '').split(/\s+/).filter(Boolean)
      const list = catalog.itens
        .filter((m) => (!kind || m.kind === kind) && (matchesSearch(m, words, catalog) || (m.en && words.every((w) => [m.en.name, m.en.sub, m.en.what].join(' ').toLowerCase().includes(w.toLowerCase())))))
        .sort(byStars)
        .slice(0, Math.min(30, Math.max(1, Number(limit) || 10)))
      return { total: list.length, items: list.map((m) => itemCard(m, lang)), tip: 'Use get_item for details or install_plan to see the commands.' }
    },
    get_item({ id }) {
      const m = index.byId[String(id || '').toLowerCase()]
      if (!m) return { error: `Unknown id "${id}". Use search_catalog first.` }
      const v = verdict(m, getPC(), index.byId)
      return {
        ...itemCard(m, lang),
        repo: `https://github.com/${m.repo}`,
        whatItDoes: pick(m, 'what', lang),
        howToUse: pick(m, 'run', lang),
        note: pick(m, 'note', lang) || null,
        level: m.lvl,
        runsOnThisPC: { verdict: v.k, detail: v.t },
        license: m.gh?.licenca || null,
        lastChange: m.gh?.push || null,
        securityCheck: m.seg || null,
        packs: catalog.pacotes.filter((p) => p.mods.includes(m.id)).map((p) => ({ id: p.id, name: pick(p, 'name', lang) })),
      }
    },
    list_packs({ theme } = {}) {
      const list = catalog.pacotes.filter((p) => !theme || p.tema === theme)
      return { themes: catalog.temas || {}, packs: list.map((p) => ({ id: p.id, theme: p.tema || null, name: pick(p, 'name', lang), pitch: pick(p, 'pitch', lang), goal: pick(p, 'goal', lang), items: p.mods })) }
    },
    check_pc() {
      const h = getPC()
      const apps = catalog.itens.filter((m) => m.env.includes('app') && (m.req?.v || m.req?.r))
      const count = { ok: 0, slow: 0, no: 0, none: 0 }
      for (const m of apps) count[verdict(m, h, index.byId).k] = (count[verdict(m, h, index.byId).k] || 0) + 1
      return { system: h.os, graphicsCard: h.name || h.brand || null, graphicsMemoryGB: h.vram, ramGB: h.ram, appsThatUseGPU: apps.length, runsWell: count.ok, atTheLimit: count.slow, wontRun: count.no, unknown: count.none }
    },
    install_plan({ ids }) {
      const { ids: list, unknown } = expandIds(ids, index)
      if (!list.length) return { error: 'No known ids. Use search_catalog or list_packs.', unknown }
      const plan = buildPlan(list, catalog, index, { os, pc: getPC() })
      return {
        system: os,
        folder: plan.base,
        unknown,
        prerequisites: plan.prereqs.map((p) => ({ id: p.id, found: p.found })),
        items: plan.items.map((it) => ({ id: it.m.id, status: it.status, reason: it.reason || null, comesWith: it.why ? it.why.id : null, steps: it.steps.map(stepText) })),
        howToInstall: `Open the Specialist Agent app with open_in_app, or run in a terminal: npx specialist-agent instalar ${list.join(' ')}`,
      }
    },
    open_in_app({ ids }) {
      const { ids: list, unknown } = expandIds(ids, index)
      if (!list.length) return { error: 'No known ids.', unknown }
      const url = `specialist-agent://install?ids=${list.join(',')}`
      const opened = open(url, os)
      return { opened, link: url, unknown, message: opened ? 'The app will show the plan. The user confirms there before anything is installed.' : 'Could not open the app. Ask the user to install the Specialist Agent app or to click the link.' }
    },
  }
}

// Responde uma mensagem JSON-RPC. Devolve null para notificações.
export function handleMessage(msg, tools, version) {
  const reply = (result) => (msg.id === undefined ? null : { jsonrpc: '2.0', id: msg.id, result })
  const error = (code, message) => (msg.id === undefined ? null : { jsonrpc: '2.0', id: msg.id, error: { code, message } })
  switch (msg.method) {
    case 'initialize': {
      const asked = msg.params?.protocolVersion
      return reply({ protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0], capabilities: { tools: {} }, serverInfo: { name: 'specialist-agent', version } })
    }
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return null
    case 'ping':
      return reply({})
    case 'tools/list':
      return reply({ tools: TOOLS })
    case 'tools/call': {
      const name = msg.params?.name
      const fn = tools[name]
      if (!fn) return error(-32602, `Unknown tool: ${name}`)
      try {
        const out = fn(msg.params?.arguments || {})
        return reply({ content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], isError: !!(out && out.error) })
      } catch (e) {
        return reply({ content: [{ type: 'text', text: 'Error: ' + (e.message || e) }], isError: true })
      }
    }
    default:
      return error(-32601, `Method not found: ${msg.method}`)
  }
}

export async function runMcp(version) {
  const { catalog } = loadCatalog()
  const tools = createTools({ catalog })
  const rl = createInterface({ input: process.stdin })
  rl.on('line', (line) => {
    if (!line.trim()) return
    let msg
    try {
      msg = JSON.parse(line)
    } catch {
      process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n')
      return
    }
    const out = handleMessage(msg, tools, version)
    if (out) process.stdout.write(JSON.stringify(out) + '\n')
  })
  await new Promise((resolve) => rl.on('close', resolve))
  return 0
}
