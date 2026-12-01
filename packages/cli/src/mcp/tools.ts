// Specialist Agent MCP connector: Claude itself (or another agent) searches the catalog, views packs,
// checks the PC and builds the plan. Actually installing only with the user's confirmation: the connector sends the request
// to the local agent, which opens the manager with the plan, or returns the commands for the user to run.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { advancedItems, advancedPacksFor, advancedPacksOf, advancedText, byStars, indexCatalog, isAdvanced, isAdvancedItem, matchesSearch, packHasAdvanced } from '@specialist-agent/core/catalog'
import { currentOS, verdict } from '@specialist-agent/core/hardware'
import { detectHardware } from '@specialist-agent/core/node/hardware'
import { buildPlan } from '@specialist-agent/core/plan'
import { resolveTargets } from '@specialist-agent/core/resolve'
import type { IA } from '@specialist-agent/core/controlador/tipos'
import type { Controlador } from '@specialist-agent/core/node/controlador/controlador'
import type { Catalog, CatalogIndex, CatalogItem, OS, Pack, PC, VerdictKind } from '@specialist-agent/core/types'
import { pedirAoAgente } from '../agente/abrir.ts'
import { caminhos } from '../agente/caminhos.ts'
import { esperarAgente, ligarEmSegundoPlano } from '../agente/processo.ts'
import { defaultBase } from '../context.ts'
import { abrirControlador } from '../controlador.ts'
import { stepText } from '../install/print.ts'
import { TOOLS_CONTROLADOR, ferramentasDoControlador } from './controlador.ts'

const BR = /^America\/(Sao_Paulo|Rio_Branco|Manaus|Cuiaba|Campo_Grande|Belem|Fortaleza|Recife|Maceio|Bahia|Araguaina|Santarem|Porto_Velho|Boa_Vista|Eirunepe|Noronha)$/

// Portuguese in Brazil or with the system in Portuguese; English in the rest of the world.
function mcpLang(env: Record<string, string | undefined> = process.env): 'pt' | 'en' {
  if (/^pt/i.test(env.LANG || env.LC_ALL || '')) return 'pt'
  try {
    const o = Intl.DateTimeFormat().resolvedOptions()
    if (/^pt/i.test(o.locale) || BR.test(o.timeZone)) return 'pt'
  } catch {
    // no full Intl: English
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

/** Also searches the item's English texts. */
function matchesEnglish(m: CatalogItem, words: string[]): boolean {
  const en = (m as Localizable).en
  if (!en) return false
  const hay = [en.name, en.sub, en.what].join(' ').toLowerCase()
  return words.every((w) => hay.includes(w.toLowerCase()))
}

function itemCard(m: CatalogItem, lang: Lang, packs: readonly Pack[]) {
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
    advancedUse: isAdvancedItem(m, packs),
  }
}

/** Advanced use: the risk (and the network warning) the agent needs to show the user before installing. */
const advancedWarning = (m: CatalogItem | Pack, lang: Lang) =>
  isAdvanced(m) ? { risk: advancedText(m, 'risco', lang), network: advancedText(m, 'rede', lang) || null } : null

export const TOOLS = [
  {
    name: 'search_catalog',
    curta: 'Search the Specialist Agent catalog (plugins, skills, MCP, apps) by words.',
    description: 'Search the Specialist Agent catalog of GitHub projects, each with an automatic security analysis, for Claude Code and local AI (plugins, mods, skills, MCP connectors, desktop apps). Use it when the user wants a new capability (video, voice, games, design, reverse engineering...). Returns the most starred matches with a security level (ok, atencao = review first, risco). Items with advancedUse: true carry a risk warning (see get_item) that the user must read before installing.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'Words to search, e.g. "roblox", "voice clone", "ghidra"' }, kind: { type: 'string', enum: ['plugin', 'mod', 'skill', 'mcp', 'app', 'lib', 'cli'] }, limit: { type: 'number', minimum: 1, maximum: 30 } }, required: ['query'] },
  },
  {
    name: 'get_item',
    curta: 'Details of one catalog item, with its risk warning when advancedUse.',
    description: 'Full details of one catalog item: what it does, how to use it, requirements, whether it runs on this PC, its security analysis and the packs it belongs to.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'list_packs',
    curta: 'List ready-made packs, optionally by theme.',
    description: 'List the ready-made packs (combos of items), optionally by theme: terminal, jogos (games), design, midia (video/voice/image), dev, local, reversa (reverse engineering).',
    inputSchema: { type: 'object', properties: { theme: { type: 'string' } } },
  },
  {
    name: 'check_pc',
    curta: 'Check which catalog apps run on this PC.',
    description: "Detect this computer's graphics card and memory and say how many catalog apps run well, at the limit, or not at all.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'install_plan',
    curta: 'Install commands for items, packs (pack:<id>) or an SA- code. Runs nothing; show advancedUse warnings and get a yes first.',
    description: 'Show the exact install commands for items or packs (use "pack:<id>" for a pack, or an SA- share code) on this system, including dependencies. Nothing is executed. When advancedUse is not null, show its risk warnings to the user and get an explicit yes before installing.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 40 } }, required: ['ids'] },
  },
  {
    name: 'open_in_app',
    curta: 'Send items to the Specialist Agent manager, which asks the user to confirm. Only after the user agreed.',
    description: 'Send items, packs or an SA- share code to the Specialist Agent manager (the local agent opens it in the browser), which shows the plan and asks the user to confirm before installing anything. Use only after the user agreed to install.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 40 } }, required: ['ids'] },
  },
  ...TOOLS_CONTROLADOR,
]

type Esquema = Record<string, unknown>
// Without the parameter descriptions: the short schema of compact mode.
const semDescricoes = (e: unknown): unknown => {
  if (Array.isArray(e)) return e.map(semDescricoes)
  if (!e || typeof e !== 'object') return e
  return Object.fromEntries(Object.entries(e as Esquema).filter(([k, v]) => !(k === 'description' && typeof v === 'string')).map(([k, v]) => [k, semDescricoes(v)]))
}

/** The list that goes in tools/list. In compact mode, short descriptions and none for the parameters (fewer tokens in every conversation). */
export const listaDeFerramentas = (compacto = false) =>
  TOOLS.map((t) => ({ name: t.name, description: compacto ? t.curta : t.description, inputSchema: compacto ? semDescricoes(t.inputSchema) : t.inputSchema }))

/** Short response: without empty fields, nulls, tips and the detailed security check. */
export function podar(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(podar)
  if (!v || typeof v !== 'object') return v
  const out: Record<string, unknown> = {}
  for (const [k, x] of Object.entries(v)) {
    if (k === 'tip' || k === 'dica' || k === 'securityCheck') continue
    const y = podar(x)
    if (y === null || y === undefined || y === '' || (Array.isArray(y) && !y.length) || (typeof y === 'object' && !Array.isArray(y) && !Object.keys(y as object).length)) continue
    out[k] = y
  }
  return out
}

/** The agent sometimes sends a single id, as text, instead of the list. */
const listaDeIds = (ids: unknown): unknown[] => (Array.isArray(ids) ? ids : typeof ids === 'string' ? [ids] : [])

// The same parsing as the terminal (resolveTargets from the core): "pack:", "combo:" and "pacote:" become the pack items,
// an SA- code becomes its items, an empty target is skipped and what does not exist comes back in "unknown" with the type.
export const expandIds = (ids: unknown, index: CatalogIndex) => resolveTargets(listaDeIds(ids), index)

/** Sends the request to the local agent (starts the installed agent if it is stopped). It opens the manager with the plan. */
async function pedirAoGerenciador(ids: string[], os: OS): Promise<boolean> {
  const c = caminhos(os)
  if (await pedirAoAgente(c, ids)) return true
  if (!existsSync(c.carregador)) return false
  ligarEmSegundoPlano(c.carregador, process.env, c.home)
  return !!(await esperarAgente(c.estado)) && pedirAoAgente(c, ids)
}

export interface ToolOptions {
  catalog: Catalog
  os?: OS
  lang?: Lang
  detect?: () => PC
  /** Delivers the request to the manager (in the test, a fake function). */
  pedir?: (ids: string[], os: OS) => Promise<boolean>
  /** The context controller (in the test, one with the fake folder). Created only on first use. */
  controlador?: () => Controlador
  /** The AI that called (from the MCP initialize); null while the client is unknown. */
  ia?: () => IA | null
}

type Args = Record<string, unknown>
type Saida = Record<string, unknown>
export type Tools = Record<string, (args: Args) => Saida | Promise<Saida>>

/** Each tool returns an object; the server turns it into JSON text for the agent. */
export function createTools({ catalog, os = currentOS(process.platform), lang = mcpLang(), detect = () => detectHardware({ os }), pedir = pedirAoGerenciador, controlador = abrirControlador, ia = () => null }: ToolOptions): Tools {
  const index = indexCatalog(catalog)
  let pc: PC | null = null
  const getPC = () => (pc = pc || detect())
  let ctl: Controlador | null = null
  const getCtl = () => (ctl = ctl || controlador())
  return {
    ...ferramentasDoControlador(getCtl, ia),
    search_catalog({ query, kind, limit = 10 }) {
      const words = String(query || '').split(/\s+/).filter(Boolean)
      const list = catalog.itens
        .filter((m) => (!kind || m.kind === kind) && (matchesSearch(m, words, catalog) || matchesEnglish(m, words)))
        .sort(byStars)
        .slice(0, Math.min(30, Math.max(1, Number(limit) || 10)))
      return { total: list.length, items: list.map((m) => itemCard(m, lang, catalog.pacotes)), tip: 'Use get_item for details or install_plan to see the commands.' }
    },
    get_item({ id }) {
      const m = index.byId[String(id || '').toLowerCase()]
      if (!m) return { error: `Unknown id "${id}". Use search_catalog first.` }
      const v = verdict(m, getPC(), index.byId)
      return {
        ...itemCard(m, lang, catalog.pacotes),
        repo: `https://github.com/${m.repo}`,
        whatItDoes: pick(m, 'what', lang),
        howToUse: pick(m, 'run', lang),
        note: pick(m, 'note', lang) || null,
        advancedWarning: advancedWarning(m, lang),
        advancedPacks: advancedPacksOf(m.id, catalog.pacotes).map((p) => ({ id: p.id, ...advancedWarning(p, lang) })),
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
      return { themes: catalog.temas || {}, packs: list.map((p) => ({ id: p.id, theme: p.tema || null, name: pick(p, 'name', lang), pitch: pick(p, 'pitch', lang), goal: pick(p, 'goal', lang), items: p.mods, advancedUse: packHasAdvanced(p, index.byId), advancedWarning: advancedWarning(p, lang), advancedItems: p.mods.filter((id) => isAdvanced(index.byId[id])) })) }
    },
    check_pc() {
      const h = getPC()
      const apps = catalog.itens.filter((m) => m.env.includes('app') && (m.req?.v || m.req?.r))
      const count: Record<VerdictKind, number> = { ok: 0, slow: 0, no: 0, none: 0, addon: 0 }
      for (const m of apps) count[verdict(m, h, index.byId).k]++
      return { system: h.os, graphicsCard: h.name || h.brand || null, graphicsMemoryGB: h.vram, ramGB: h.ram, appsThatUseGPU: apps.length, runsWell: count.ok, atTheLimit: count.slow, wontRun: count.no, unknown: count.none }
    },
    install_plan({ ids }) {
      const { ids: list, unknown, used } = expandIds(ids, index)
      if (!list.length) return { error: 'No known ids. Use search_catalog or list_packs.', unknown }
      const plan = buildPlan(list, catalog, index, { os, pc: getPC(), base: defaultBase(), home: homedir(), join })
      const ativos = plan.items.filter((it) => it.status !== 'skip').map((it) => it.m.id)
      const pedidos = new Set(used.flatMap((u) => (u.kind === 'combo' && isAdvanced(u.pack) ? [u.pack.id] : [])))
      for (const p of advancedPacksFor(ativos, catalog.pacotes)) pedidos.add(p.id)
      const packs = catalog.pacotes.filter((p) => pedidos.has(p.id))
      const advanced = advancedItems(ativos, index.byId)
      return {
        system: os,
        advancedUse: advanced.length || packs.length
          ? {
              mustShowUser: 'Show these warnings to the user and get an explicit yes before installing.',
              packs: packs.map((p) => ({ id: p.id, ...advancedWarning(p, lang) })),
              items: advanced.map((m) => ({ id: m.id, ...advancedWarning(m, lang) })),
            }
          : null,
        folder: plan.base,
        unknown,
        prerequisites: plan.prereqs.map((p) => ({ id: p.id, found: p.found })),
        items: plan.items.map((it) => ({ id: it.m.id, status: it.status, reason: it.reason || null, comesWith: it.why ? it.why.id : null, steps: it.steps.map(stepText) })),
        howToInstall: `Send it to the Specialist Agent manager with open_in_app, or run in a terminal: npx specialist-agent instalar ${list.join(' ')}`,
      }
    },
    async open_in_app({ ids }) {
      const { ids: list, unknown } = expandIds(ids, index)
      if (!list.length) return { error: 'No known ids.', unknown }
      const sent = await pedir(list, os)
      return {
        sent,
        ids: list,
        unknown,
        message: sent
          ? 'The Specialist Agent manager is showing the plan. The user confirms there before anything is installed.'
          : `The Specialist Agent manager is not installed on this computer. Ask the user to install it from https://specialistagent.com.br (one command), or to run: npx specialist-agent abrir ${list.join(' ')}`,
      }
    },
  }
}
