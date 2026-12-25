// Specialist Agent MCP connector: Claude itself (or another agent) searches the catalog, views packs,
// checks the PC and builds the plan. Actually installing only with the user's confirmation: the connector sends the request
// to the local agent, which opens the manager with the plan, or returns the commands for the user to run.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { advancedItems, advancedPacksFor, advancedPacksOf, advancedText, indexCatalog, isAdvanced, isAdvancedItem, localizeCatalog, packHasAdvanced } from '@specialist-agent/core/catalog'
import { toolDesc } from '@specialist-agent/core/connector-tools'
import { blockedNote, isBlockedItem, securityLabel, type SecurityLabel } from '@specialist-agent/core/filters'
import { planTexts } from '@specialist-agent/core/guide'
import { currentOS, verdict } from '@specialist-agent/core/hardware'
import { listedToolsTokens } from '@specialist-agent/core/node/connector-tools'
import { detectHardware } from '@specialist-agent/core/node/hardware'
import { commandExists, hasPrereq } from '@specialist-agent/core/node/prereqs'
import { buildPlan } from '@specialist-agent/core/plan'
import { searchRequest } from '@specialist-agent/core/request-search'
import { PolicyError } from '@specialist-agent/core/node/policy'
import { refusalText, refusedItems, withoutRefused, type PolicySource, type RefusedItem } from '@specialist-agent/core/policy'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { resolveDeps, resolveTargets } from '@specialist-agent/core/resolve'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import type { Catalog, CatalogIndex, CatalogItem, OS, Pack, PC, VerdictKind } from '@specialist-agent/core/types'
import type { Ai } from 'specialist-context'
import { askAgent } from '../agent/open.ts'
import { agentPaths, type AgentPaths } from '../agent/paths.ts'
import { agentFromState, waitForAgent, startInBackground } from '../agent/process.ts'
import { claudeDir, defaultBase } from '../context.ts'
import { cliCatalogOrNull, openController } from '../context-controller.ts'
import { langOf, type Lang } from '../lang.ts'
import { stepText } from '../install/print.ts'
import { cliPolicy } from '../policy.ts'
import { tilde } from '../ui.ts'
import { CONTEXT_TOOLS, contextTools } from './context-tools.ts'
import { guideOfItem, guideOfPlan } from './guide.ts'
import { RECOMMEND_TOOL, recommendTool } from './recommend-tool.ts'


type Localizable = { en?: Record<string, unknown> } & Record<string, unknown>
const pick = (m: CatalogItem | Pack, f: string, lang: Lang): string => {
  const x = m as Localizable
  return String((lang === 'en' && x.en && x.en[f]) || x[f] || '')
}
type Seg = { level?: string; reviewed?: { level?: string } }

/** What the label next to the seal means (security-phase-2 R13), in the connector's language; never a promise of safety. */
export const SECURITY_LABEL_NOTES: Record<SecurityLabel, Record<Lang, string>> = {
  blocked: { pt: 'A curadoria bloqueou este item: ele não instala.', en: 'Curation blocked this item: it does not install.' },
  risk: { pt: 'A análise achou um risco: avise a pessoa e só instale se ela confirmar.', en: 'The analysis found a risk: tell the user and install only if they confirm.' },
  'not-analyzed': { pt: 'A análise não leu o código deste item: grande demais, erro ao baixar ou nada que ela leia.', en: "The analysis did not read this item's code: too large, a download error or nothing it reads." },
  pinned: { pt: 'A instalação usa uma versão fixa, que não muda sozinha: o commit analisado ou uma versão exata do pacote.', en: 'The install uses a pinned version that does not change on its own: the analyzed commit or an exact package version.' },
  analyzed: { pt: 'Foi analisado, mas a instalação pega a versão mais recente do autor, que pode ser mais nova que a analisada.', en: "It was analyzed, but the install takes the author's latest version, which may be newer than the analyzed one." },
}
/** What the agent tells the user about the blocked items of a plan or a request (security-phase-2 R13). */
const BLOCKED_MESSAGE = 'Curation blocked these items: they do not install. Tell the user and do not offer to install them.'

function itemCard(m: CatalogItem, lang: Lang, packs: readonly Pack[]) {
  const security = m.security as Seg | undefined
  return {
    id: m.id,
    name: pick(m, 'name', lang),
    kind: m.kind,
    summary: pick(m, 'sub', lang),
    stars: m.gh?.stars || 0,
    official: !!m.official,
    security: security ? security.reviewed?.level || security.level || null : null,
    securityLabel: securityLabel(m),
    worksIn: m.env,
    advancedUse: isAdvancedItem(m, packs),
    ...(isPrivate(m) ? { private: true } : {}),
  }
}

/**
 * A connector's tools as its author lists them (connector-tools.md R5), with the descriptions in the connector's
 * language and the build's estimate (computed here for a catalog built before it); null without a list.
 */
function connectorTools(m: CatalogItem, lang: Lang) {
  if (!Array.isArray(m.tools) || !m.tools.length) return null
  return {
    source: m.toolsSource || 'author',
    checkedAt: m.toolsCheckedAt || null,
    estimatedTokens: typeof m.toolsTok === 'number' ? m.toolsTok : listedToolsTokens(m.tools),
    estimateNote: "Names and descriptions only; the input schemas are left out, so the real cost is higher. The list is the author's and may differ from what the installed version sends.",
    list: m.tools.map((t) => ({ name: t.name, description: toolDesc(t, lang === 'en') })),
  }
}

/** Advanced use: the risk (and the network warning) the agent needs to show the user before installing. */
const advancedWarning = (m: CatalogItem | Pack, lang: Lang) =>
  isAdvanced(m) ? { risk: advancedText(m, 'risk', lang), network: advancedText(m, 'network', lang) || null } : null

export const TOOLS = [
  {
    name: 'search_catalog',
    short: 'Find packs and projects (plugins, skills, MCP, apps) in the Specialist Agent catalog for a request, in English or Portuguese.',
    description: 'Search the Specialist Agent catalog of GitHub projects, each with an automatic security analysis, for AI coding agents and local AI (plugins, mods, skills, MCP connectors, desktop apps), and its ready-made packs. Use it when the user wants a new capability (video, voice, games, design, reverse engineering...): pass what they want to make, in their own words, in English or Portuguese. Returns the best packs (install one with "pack:<id>") and the best projects, most relevant first, with a security level (ok, warning = review first, risk) and a securityLabel: pinned installs a pinned version (the analyzed commit or an exact package version), analyzed may install a newer version, not-analyzed means the code was not read, blocked means curation blocked it. Items with advancedUse: true carry a risk warning (see get_item) that the user must read before installing.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'What the user wants to make, or words, e.g. "an app with a database for my orders", "voice clone", "ghidra"' }, kind: { type: 'string', enum: ['plugin', 'mod', 'skill', 'agent', 'mcp', 'app', 'lib', 'cli'] }, limit: { type: 'number', minimum: 1, maximum: 30 } }, required: ['query'] },
  },
  {
    name: 'get_item',
    short: 'One catalog item, with a guide to explain it before installing and its risk warning when advancedUse.',
    description: "Full details of one catalog item: what it does, how to use it, requirements, whether it runs on this PC, its security analysis, the packs it belongs to for an MCP connector, the tools its author lists, and the guide in plain words. Before you offer to install it, explain with the guide: what the item is and how it works, what changes on the computer, one change at a time, and what the analysis read and did not read (say it when the code was not read).",
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'list_packs',
    short: 'List ready-made packs, optionally by theme.',
    description: 'List the ready-made packs (combos of items), optionally by theme: terminal, games, design, media (video/voice/image), dev, local, reverse (reverse engineering).',
    inputSchema: { type: 'object', properties: { theme: { type: 'string' } } },
  },
  {
    name: 'check_pc',
    short: 'Check which catalog apps run on this PC.',
    description: "Detect this computer's graphics card and memory and say how many catalog apps run well, at the limit, or not at all.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'install_plan',
    short: 'Install commands and guide for items, packs (pack:<id>) or an SA- code. Runs nothing; explain, show advancedUse warnings and get a yes first.',
    description: 'Show the exact install commands for items or packs (use "pack:<id>" for a pack, or an SA- share code) on this system, including dependencies, with the guide of each one. Nothing is executed. Before asking to install, explain with the guide in plain words: what each item is, what changes on the computer and what the analysis read and did not read. When advancedUse is not null, show its risk warnings to the user and get an explicit yes before installing.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 40 } }, required: ['ids'] },
  },
  {
    name: 'open_in_app',
    short: 'Send items to the Specialist Agent manager, which asks the user to confirm. Only after explaining and the user agreed.',
    description: 'Send items, packs or an SA- share code to the Specialist Agent manager (the local agent opens it in the browser), which shows the plan and asks the user to confirm before installing anything. Use only after explaining the item with its guide (get_item or install_plan) and the user agreed to install.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 40 } }, required: ['ids'] },
  },
  ...CONTEXT_TOOLS,
  RECOMMEND_TOOL,
]

/** What search_catalog returns by default: few and good. */
const SEARCH_ITEMS = 6
const SEARCH_PACKS = 3
/** An honest answer when nothing fits: the AI must not make a project up. */
const NOTHING_FOUND = 'Nothing in the catalog fits this request. Tell the user so; do not make up a project. You can try other words, or list_packs to see everything there is.'
const REFUSED_FOUND = 'The team policy refuses what the catalog has for this request. Tell the user so; do not look for another way to install it. Run specialist-agent policy to see which file decides.'

type Schema = Record<string, unknown>
// Without the parameter descriptions: the short schema of compact mode.
const noDescriptions = (e: unknown): unknown => {
  if (Array.isArray(e)) return e.map(noDescriptions)
  if (!e || typeof e !== 'object') return e
  return Object.fromEntries(Object.entries(e as Schema).filter(([k, v]) => !(k === 'description' && typeof v === 'string')).map(([k, v]) => [k, noDescriptions(v)]))
}

/**
 * The list that goes in tools/list. In compact mode, short descriptions and none for the parameters (fewer tokens in every
 * conversation).
 */
export const toolList = (compact = false) => TOOLS.map((t) => ({ name: t.name, description: compact ? t.short : t.description, inputSchema: compact ? noDescriptions(t.inputSchema) : t.inputSchema }))

/** Short response: without empty fields, nulls, tips and the detailed security check. */
export function prune(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(prune)
  if (!v || typeof v !== 'object') return v
  const out: Record<string, unknown> = {}
  for (const [k, x] of Object.entries(v)) {
    if (k === 'tip' || k === 'securityCheck') continue
    const y = prune(x)
    if (y === null || y === undefined || y === '' || (Array.isArray(y) && !y.length) || (typeof y === 'object' && !Array.isArray(y) && !Object.keys(y as object).length)) continue
    out[k] = y
  }
  return out
}

/** The agent sometimes sends a single id, as text, instead of the list. */
const idList = (ids: unknown): unknown[] => (Array.isArray(ids) ? ids : typeof ids === 'string' ? [ids] : [])

// The same parsing as the terminal (resolveTargets from the core): "pack:", "combo:" and "pacote:" become the pack items,
// an SA- code becomes its items, an empty target is skipped and what does not exist comes back in "unknown" with the type.
export const expandIds = (ids: unknown, index: CatalogIndex) => resolveTargets(idList(ids), index)

/** The most ids the agent takes in one request (`/api/request` in `apps/manager/src/agent/server.ts`). */
export const MAX_REQUEST_IDS = 200

/** sent: the manager shows the plan · not-installed: no agent on this computer · not-started: installed, but it did not start · refused: the agent answered with an error. */
export type AskResult = 'sent' | 'not-installed' | 'not-started' | 'refused'

/** How askManager reaches the local agent. In the test, fakes. */
export interface AgentProbes {
  paths: (os: OS) => AgentPaths
  /** The agent answering from its state file, or null. */
  running: (stateFile: string) => Promise<unknown>
  /** Delivers the ids; false when the agent answered with an error. */
  ask: (c: AgentPaths, ids: string[]) => Promise<boolean>
  installed: (loader: string) => boolean
  start: (c: AgentPaths) => void
  /** Waits for the started agent; null when it did not come up. */
  wait: (stateFile: string) => Promise<unknown>
}

const AGENT: AgentProbes = {
  paths: (os) => agentPaths(os),
  running: (stateFile) => agentFromState(stateFile),
  ask: askAgent,
  installed: existsSync,
  start: (c) => startInBackground(c.launcher, process.env, c.home),
  wait: (stateFile) => waitForAgent(stateFile),
}

/** Sends the request to the local agent (starts the installed agent if it is stopped). It opens the manager with the plan. */
export async function askManager(ids: string[], os: OS, agent: AgentProbes = AGENT): Promise<AskResult> {
  const c = agent.paths(os)
  // A running agent that refuses is not started again.
  if (await agent.running(c.state)) return (await agent.ask(c, ids)) ? 'sent' : 'refused'
  if (!agent.installed(c.launcher)) return 'not-installed'
  agent.start(c)
  if (!(await agent.wait(c.state))) return 'not-started'
  return (await agent.ask(c, ids)) ? 'sent' : 'refused'
}

export interface ToolOptions {
  catalog: Catalog
  os?: OS
  lang?: Lang
  detect?: () => PC
  /** Delivers the request to the manager (in the test, a fake function). `true` counts as `sent` and `false` as `not-installed`. */
  request?: (ids: string[], os: OS) => Promise<boolean | AskResult>
  /** Whether a command exists on this computer (in the test, a fake function). */
  has?: (cmd: string) => boolean
  /** Whether a prerequisite is installed: true, false or null (cannot check). In the test, a fake function. */
  hasPrereq?: (id: string) => boolean | null
  /** The policies that apply, read on every call; throws `PolicyError` when one is not valid (core/team-policy.md R10). */
  policy?: () => readonly PolicySource[]
  /** The items the policies judge by: every one this computer knows, also those the connector does not show. */
  policyItems?: () => CatalogIndex['byId']
  /** The context controller (in the test, one with the fake folder). Created only on first use. */
  controller?: () => ContextController
  /** The AI that called (from the MCP initialize); null while the client is unknown. */
  ai?: () => Ai | null
}

/** What the agent tells the user about an item the policy refuses. */
const REFUSED_MESSAGE = 'The team policy refuses these items, so nothing of this request installs. Tell the user which file decided; do not look for another way to install them.'
const refusedOutput = (list: readonly RefusedItem[], lang: Lang) => list.map((r) => ({ id: r.id, reason: r.reason, detail: refusalText(r)[lang], file: tilde(r.file), via: r.via }))

/** The policies, or the error the tool answers with when a policy file is not valid. */
function readPolicies(read: () => readonly PolicySource[], lang: Lang): { sources: readonly PolicySource[] } | { error: string; problems: string[] } {
  try {
    return { sources: read() }
  } catch (err) {
    if (!(err instanceof PolicyError)) throw err
    return { error: 'The team policy file is not valid, so nothing installs until it is fixed. Run: specialist-agent policy', problems: err.files.flatMap((f) => f.problems.map((p) => `${tilde(f.file)}: ${p[lang]}`)) }
  }
}

type Args = Record<string, unknown>
type Output = Record<string, unknown>
export type Tools = Record<string, (args: Args) => Output | Promise<Output>>

/** Each tool returns an object; the server turns it into JSON text for the agent. */
export function createTools({
  catalog,
  os = currentOS(process.platform),
  lang = langOf(),
  detect = () => detectHardware({ os }),
  request = askManager,
  has = (cmd) => commandExists(cmd, os),
  hasPrereq: prereqFound = (id) => hasPrereq(id, os),
  policy = cliPolicy,
  policyItems = () => indexCatalog(cliCatalogOrNull() ?? catalog).byId,
  // The controller sees only what the connector shows: a hidden private item gives it no name, category or theme.
  controller = () => openController(catalog),
  ai = () => null,
}: ToolOptions): Tools {
  const index = indexCatalog(catalog)
  let pc: PC | null = null
  const getPC = () => (pc = pc || detect())
  let ctl: ContextController | null = null
  const getCtl = () => (ctl = ctl || controller())
  const readRules = () => {
    const r = readPolicies(policy, lang)
    return 'error' in r ? r : { sources: r.sources, byId: r.sources.length ? policyItems() : {} }
  }
  const context: Tools = contextTools(getCtl, ai, readRules)
  return {
    ...context,
    ...recommendTool(getCtl, ai, { catalog, os, lang }, readRules),
    search_catalog({ query, kind, limit = SEARCH_ITEMS }) {
      const rules = readRules()
      if ('error' in rules) return { ...rules, items: [] }
      const search = (part: Catalog) => searchRequest(String(query ?? ''), catalog, { kind: kind ? String(kind) : undefined, allowed: part })
      const allowed = withoutRefused(catalog, rules.byId, rules.sources)
      const { packs, items } = search(allowed)
      // Only a count: the AI does not offer what an install would refuse, and does not say the catalog has nothing either.
      const whole = search(catalog)
      const hidden = whole.items.filter((m) => !allowed.items.includes(m)).length + whole.packs.filter((p) => !allowed.packs.includes(p)).length
      const { unmatched } = whole
      const byPolicy = hidden ? { hiddenByPolicy: hidden } : {}
      if (!packs.length && !items.length) return { total: 0, packs: [], items: [], ...byPolicy, message: hidden ? REFUSED_FOUND : NOTHING_FOUND }
      const list = items.slice(0, Math.min(30, Math.max(1, Number(limit) || SEARCH_ITEMS)))
      return {
        total: items.length,
        packs: packs.slice(0, SEARCH_PACKS).map((p) => ({ id: p.id, target: `pack:${p.id}`, name: pick(p, 'name', lang), goal: pick(p, 'goal', lang), items: p.mods, advancedUse: packHasAdvanced(p, index.byId) })),
        items: list.map((m) => itemCard(m, lang, catalog.packs)),
        // Said out loud, so the AI does not present a partial answer as a full one.
        notInCatalog: unmatched.length ? unmatched : null,
        ...byPolicy,
        tip: 'Use install_plan with a pack target or item ids to see the commands, or get_item for details. notInCatalog: words of the request that no project mentions; say so if they matter.',
      }
    },
    get_item({ id }) {
      const m = index.byId[String(id || '').toLowerCase()]
      if (!m) return { error: `Unknown id "${id}". Use search_catalog first.` }
      const v = verdict(m, getPC(), index.byId, lang)
      return {
        ...itemCard(m, lang, catalog.packs),
        guide: guideOfItem(m, index, os, lang),
        securityLabelNote: (() => {
          const label = securityLabel(m)
          return label ? SECURITY_LABEL_NOTES[label][lang] : null
        })(),
        repo: `https://github.com/${m.repo}`,
        whatItDoes: pick(m, 'what', lang),
        howToUse: pick(m, 'run', lang),
        note: pick(m, 'note', lang) || null,
        advancedWarning: advancedWarning(m, lang),
        advancedPacks: advancedPacksOf(m.id, catalog.packs).map((p) => ({ id: p.id, ...advancedWarning(p, lang) })),
        level: m.lvl,
        runsOnThisPC: { verdict: v.k, detail: v.t },
        license: m.gh?.license || null,
        lastChange: m.gh?.push || null,
        securityCheck: m.security || null,
        packs: catalog.packs.filter((p) => p.mods.includes(m.id)).map((p) => ({ id: p.id, name: pick(p, 'name', lang) })),
        tools: connectorTools(m, lang),
      }
    },
    list_packs({ theme } = {}) {
      const list = catalog.packs.filter((p) => !theme || p.theme === theme)
      return { themes: localizeCatalog(catalog, lang).themes || {}, packs: list.map((p) => ({ id: p.id, theme: p.theme || null, name: pick(p, 'name', lang), pitch: pick(p, 'pitch', lang), goal: pick(p, 'goal', lang), items: p.mods, advancedUse: packHasAdvanced(p, index.byId), advancedWarning: advancedWarning(p, lang), advancedItems: p.mods.filter((id) => isAdvanced(index.byId[id])), ...(isPrivate(p) ? { private: true } : {}) })) }
    },
    check_pc() {
      const h = getPC()
      const apps = catalog.items.filter((m) => m.env.includes('app') && (m.req?.v || m.req?.r))
      const count: Record<VerdictKind, number> = { ok: 0, slow: 0, no: 0, none: 0, addon: 0 }
      for (const m of apps) count[verdict(m, h, index.byId).k]++
      return { system: h.os, graphicsCard: h.name || h.brand || null, graphicsMemoryGB: h.vram, ramGB: h.ram, appsThatUseGPU: apps.length, runsWell: count.ok, atTheLimit: count.slow, wontRun: count.no, unknown: count.none }
    },
    install_plan({ ids }) {
      const { ids: list, unknown, used } = expandIds(ids, index)
      if (!list.length) return { error: 'No known ids. Use search_catalog or list_packs.', unknown }
      const policies = readPolicies(policy, lang)
      if ('error' in policies) return { ...policies, items: [] }
      const plan = buildPlan(list, catalog, index, { policy: policies.sources, os, pc: getPC(), base: defaultBase(), home: homedir(), claudeDir: claudeDir(), join, lang, has, hasPrereq: prereqFound, tx: planTexts(lang) })
      if (plan.refused.length) return { system: os, refused: refusedOutput(plan.refused, lang), refusedMessage: REFUSED_MESSAGE, items: [], unknown }
      const { items: guides, ...guideForAll } = guideOfPlan(plan.items, os, lang)
      const enabled = plan.items.filter((it) => it.status !== 'skip').map((it) => it.m.id)
      const requests = new Set(used.flatMap((u) => (u.kind === 'combo' && isAdvanced(u.pack) ? [u.pack.id] : [])))
      for (const p of advancedPacksFor(enabled, catalog.packs)) requests.add(p.id)
      const packs = catalog.packs.filter((p) => requests.has(p.id))
      const advanced = advancedItems(enabled, index.byId)
      // Curation blocked them (security-phase-2 R13): the plan skips them and the connector never offers to install them.
      const blocked = plan.items.filter((it) => isBlockedItem(it.m)).map((it) => it.m.id)
      const installable = list.filter((id) => !blocked.includes(id))
      return {
        system: os,
        blocked: blocked.length
          ? { mustShowUser: BLOCKED_MESSAGE, items: blocked.map((id) => ({ id, note: blockedNote(index.byId[id], lang) || null })) }
          : null,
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
        items: plan.items.map((it, n) => ({ id: it.m.id, status: it.status, reason: it.reason || null, comesWith: it.why ? it.why.id : null, steps: it.steps.map((s) => stepText(s, lang)), guide: guides[n]! })),
        ...guideForAll,
        howToInstall: installable.length
          ? `Send it to the Specialist Agent manager with open_in_app, or run in a terminal: npx specialist-agent install ${installable.join(' ')}`
          : 'Nothing to install: curation blocked every item asked for.',
      }
    },
    async open_in_app({ ids }) {
      const { ids: all, unknown } = expandIds(ids, index)
      if (!all.length) return { error: 'No known ids.', unknown }
      // A blocked item is never sent to the manager (security-phase-2 R13), which would skip it anyway.
      const blocked = all.filter((id) => isBlockedItem(index.byId[id]))
      const list = all.filter((id) => !blocked.includes(id))
      if (!list.length) return { error: 'Curation blocked every item asked for: they do not install.', blocked, unknown }
      if (list.length > MAX_REQUEST_IDS) return { error: `Too many items: ${list.length} after expanding the packs, and the manager takes at most ${MAX_REQUEST_IDS} per request. Send fewer ids.`, unknown }
      const policies = readPolicies(policy, lang)
      if ('error' in policies) return { sent: false, ...policies }
      const resolved = resolveDeps(list, index.byId)
      const refused = refusedItems(resolved.ids, index.byId, policies.sources, resolved.why)
      if (refused.length) return { sent: false, refused: refusedOutput(refused, lang), refusedMessage: REFUSED_MESSAGE, unknown }
      // A request from outside never reaches a private item (core/private-catalog.md R16, R18): the person installs it.
      const own = resolved.ids.filter((id) => isPrivate(index.byId[id]))
      if (own.length) return { sent: false, private: own, message: `A private catalog item does not go in a request to the manager. Ask the user to install it in Discover, in the manager window, or to run: specialist-agent install ${list.join(' ')}` }
      const answer = await request(list, os)
      const reason: AskResult = answer === true ? 'sent' : answer === false ? 'not-installed' : answer
      const run = `npx specialist-agent open ${list.join(' ')}`
      const messages: Record<AskResult, string> = {
        sent: 'The Specialist Agent manager is showing the plan. The user confirms there before anything is installed.',
        'not-installed': `The Specialist Agent manager is not installed on this computer. Ask the user to install it from https://specialistagent.com.br (one command), or to run: ${run}`,
        'not-started': `The Specialist Agent manager is installed, but it did not start. Ask the user to run: ${run} (and, if it still does not open: npx specialist-agent agent status).`,
        refused: `The Specialist Agent manager is running, but it refused the request. Ask the user to run: ${run}`,
      }
      return { sent: reason === 'sent', reason, ids: list, unknown, ...(blocked.length ? { blocked, blockedMessage: BLOCKED_MESSAGE } : {}), message: messages[reason] }
    },
  }
}
