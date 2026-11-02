// Conector MCP do Specialist Agent: o próprio Claude (ou outro agente) busca no catálogo, vê packs,
// confere o PC e monta o plano. Instalar mesmo só com a confirmação da pessoa: o conector abre o app
// com o pedido (specialist-agent://) ou devolve os comandos para ela rodar.
import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { byStars, indexCatalog, matchesSearch } from '@specialist-agent/core/catalog'
import { currentOS, verdict } from '@specialist-agent/core/hardware'
import { detectHardware } from '@specialist-agent/core/node/hardware'
import { buildPlan } from '@specialist-agent/core/plan'
import type { Catalog, CatalogIndex, CatalogItem, OS, Pack, PC, VerdictKind } from '@specialist-agent/core/types'
import { defaultBase } from '../context.ts'
import { stepText } from '../install/print.ts'

const BR = /^America\/(Sao_Paulo|Rio_Branco|Manaus|Cuiaba|Campo_Grande|Belem|Fortaleza|Recife|Maceio|Bahia|Araguaina|Santarem|Porto_Velho|Boa_Vista|Eirunepe|Noronha)$/

// Português no Brasil ou com o sistema em português; inglês no resto do mundo.
export function mcpLang(env: Record<string, string | undefined> = process.env): 'pt' | 'en' {
  if (/^pt/i.test(env.LANG || env.LC_ALL || '')) return 'pt'
  try {
    const o = Intl.DateTimeFormat().resolvedOptions()
    if (/^pt/i.test(o.locale) || BR.test(o.timeZone)) return 'pt'
  } catch {
    // sem Intl completo: inglês
  }
  return 'en'
}

type Lang = 'pt' | 'en'
type Localizable = { en?: Record<string, unknown> } & Record<string, unknown>
const pick = (m: CatalogItem | Pack, f: string, lang: Lang): string => {
  const x = m as Localizable
  return String((lang === 'en' && x.en && x.en[f]) || x[f] || '')
}
type Seg = { nivel?: string; revisado?: { nivel?: string } }

/** Busca também nos textos em inglês do item. */
function matchesEnglish(m: CatalogItem, words: string[]): boolean {
  const en = (m as Localizable).en
  if (!en) return false
  const hay = [en.name, en.sub, en.what].join(' ').toLowerCase()
  return words.every((w) => hay.includes(w.toLowerCase()))
}

function itemCard(m: CatalogItem, lang: Lang) {
  const seg = m.seg as Seg | undefined
  return {
    id: m.id,
    name: pick(m, 'name', lang),
    kind: m.kind,
    summary: pick(m, 'sub', lang),
    stars: m.gh?.estrelas || 0,
    official: !!m.official,
    security: seg ? seg.revisado?.nivel || seg.nivel || null : null,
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
export function expandIds(ids: readonly unknown[] | undefined, index: CatalogIndex): { ids: string[]; unknown: unknown[] } {
  const out: string[] = []
  const unknown: unknown[] = []
  for (const raw of ids || []) {
    const id = String(raw).trim().toLowerCase()
    const pack = /^(pack|combo):(.+)$/.exec(id)
    const doPack = pack ? index.packById[pack[2]!] : undefined
    if (doPack) doPack.mods.forEach((x) => out.push(x))
    else if (index.byId[id]) out.push(id)
    else if (index.packById[id]) index.packById[id].mods.forEach((x) => out.push(x))
    else unknown.push(raw)
  }
  return { ids: [...new Set(out)], unknown }
}

function openDeepLink(url: string, os: OS): boolean {
  try {
    const p = os === 'win' ? spawn('cmd', ['/d', '/c', 'start', '""', url], { detached: true, stdio: 'ignore', windowsHide: true }) : spawn(os === 'mac' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' })
    p.on('error', () => undefined)
    p.unref()
    return true
  } catch {
    return false
  }
}

export interface ToolOptions {
  catalog: Catalog
  os?: OS
  lang?: Lang
  detect?: () => PC
  open?: (url: string, os: OS) => boolean
}

type Args = Record<string, unknown>
export type Tools = Record<string, (args: Args) => Record<string, unknown>>

/** Cada ferramenta devolve um objeto; o servidor transforma em texto JSON para o agente. */
export function createTools({ catalog, os = currentOS(process.platform), lang = mcpLang(), detect = () => detectHardware({ os }), open = openDeepLink }: ToolOptions): Tools {
  const index = indexCatalog(catalog)
  let pc: PC | null = null
  const getPC = () => (pc = pc || detect())
  return {
    search_catalog({ query, kind, limit = 10 }) {
      const words = String(query || '').split(/\s+/).filter(Boolean)
      const list = catalog.itens
        .filter((m) => (!kind || m.kind === kind) && (matchesSearch(m, words, catalog) || matchesEnglish(m, words)))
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
      const count: Record<VerdictKind, number> = { ok: 0, slow: 0, no: 0, none: 0, addon: 0 }
      for (const m of apps) count[verdict(m, h, index.byId).k]++
      return { system: h.os, graphicsCard: h.name || h.brand || null, graphicsMemoryGB: h.vram, ramGB: h.ram, appsThatUseGPU: apps.length, runsWell: count.ok, atTheLimit: count.slow, wontRun: count.no, unknown: count.none }
    },
    install_plan({ ids }) {
      const { ids: list, unknown } = expandIds(ids as unknown[] | undefined, index)
      if (!list.length) return { error: 'No known ids. Use search_catalog or list_packs.', unknown }
      const plan = buildPlan(list, catalog, index, { os, pc: getPC(), base: defaultBase(), home: homedir(), join })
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
      const { ids: list, unknown } = expandIds(ids as unknown[] | undefined, index)
      if (!list.length) return { error: 'No known ids.', unknown }
      const url = `specialist-agent://install?ids=${list.join(',')}`
      const opened = open(url, os)
      return { opened, link: url, unknown, message: opened ? 'The app will show the plan. The user confirms there before anything is installed.' : 'Could not open the app. Ask the user to install the Specialist Agent app or to click the link.' }
    },
  }
}
