// Specialist Agent MCP connector: Claude itself (or another agent) searches the catalog, views packs,
// checks the PC and builds the plan. Actually installing only with the user's confirmation: the connector sends the request
// to the local agent, which opens the manager with the plan, or returns the commands for the user to run.
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { advancedItems, advancedPacksFor, indexCatalog, isAdvanced } from '@specialist-agent/core/catalog'
import { withNewer } from '@specialist-agent/core/newer-types'
import { blockedNote, isBlockedItem } from '@specialist-agent/core/filters'
import { planTexts } from '@specialist-agent/core/guide'
import { currentOS, verdict } from '@specialist-agent/core/hardware'
import { advancedWarning, CATALOG_TOOLS, catalogTools } from '@specialist-agent/core/mcp-catalog'
import { guideOfItem, guideOfPlan, type GuidePlace } from '@specialist-agent/core/mcp-guide'
import { listedToolsTokens } from '@specialist-agent/core/node/connector-tools'
import { detectHardware } from '@specialist-agent/core/node/hardware'
import { commandExists, hasPrereq } from '@specialist-agent/core/node/prereqs'
import { buildPlan, ruleCommand } from '@specialist-agent/core/plan'
import { PolicyError } from '@specialist-agent/core/node/policy'
import { refusalText, refusedItems, withoutRefused, type PolicySource, type RefusedItem } from '@specialist-agent/core/policy'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import { resolveDeps, resolveTargets } from '@specialist-agent/core/resolve'
import type { ContextController } from '@specialist-agent/core/node/context-controller'
import type { Catalog, CatalogIndex, OS, PC, VerdictKind } from '@specialist-agent/core/types'
import { AI_NAME, type Ai } from 'specialist-context'
import { askAgent } from '../agent/open.ts'
import { agentPaths, type AgentPaths } from '../agent/paths.ts'
import { agentFromState, waitForAgent, startInBackground } from '../agent/process.ts'
import { claudeDir, defaultBase } from '../context.ts'
import { cliCatalogOrNull, openController } from '../context-controller.ts'
import { langOf, type Lang } from '../lang.ts'
import { stepText } from '../install/print.ts'
import { cliPolicy } from '../policy.ts'
import { tilde } from '../ui.ts'
import { BUDGET_TOOLS, budgetTools } from './budget-tools.ts'
import { CONTEXT_TOOLS, contextTools } from './context-tools.ts'
import { RECOMMEND_TOOL, recommendTool } from './recommend-tool.ts'

/** What the agent tells the user about the blocked items of a plan or a request (security-phase-2 R13). */
const BLOCKED_MESSAGE = 'Curation blocked these items: they do not install. Tell the user and do not offer to install them.'

export const TOOLS = [
  ...CATALOG_TOOLS,
  {
    name: 'check_pc',
    short: 'Which catalog apps run on this PC.',
    description: "Read this computer's graphics card and memory and say how many catalog apps run well, at the limit, or not at all.",
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'install_plan',
    short: 'Install commands and guide for items, pack:<id> or an SA- code. Runs nothing. Explain, show advancedUse warnings, get a yes first.',
    description: 'Show the exact install commands for items, packs ("pack:<id>") or an SA- share code on this system, with dependencies and the guide of each one. Runs nothing. Before asking to install, explain with the guide in plain words: what each item is, what changes on the computer and what the analysis read and did not read. When advancedUse is not null, show its risk warnings and get an explicit yes first.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 40 } }, required: ['ids'] },
  },
  {
    name: 'open_in_app',
    short: 'Send items to the manager, where the user confirms. Explain and get a yes first.',
    description: 'Send items, packs or an SA- share code to the Specialist Agent manager, which shows the plan and asks the user to confirm before installing. Use only after explaining the item with its guide (get_item or install_plan) and the user agreed.',
    inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 40 } }, required: ['ids'] },
  },
  ...CONTEXT_TOOLS,
  RECOMMEND_TOOL,
  ...BUDGET_TOOLS,
]

type Schema = Record<string, unknown>
// Without the parameter descriptions and limits (they only inform; the server clamps what it limits): the short schema of compact mode.
const OUT_OF_SHORT = new Set(['minimum', 'maximum', 'minItems', 'maxItems'])
const shortSchema = (e: unknown): unknown => {
  if (Array.isArray(e)) return e.map(shortSchema)
  if (!e || typeof e !== 'object') return e
  return Object.fromEntries(Object.entries(e as Schema).filter(([k, v]) => !(k === 'description' && typeof v === 'string') && !(OUT_OF_SHORT.has(k) && typeof v === 'number')).map(([k, v]) => [k, shortSchema(v)]))
}

/**
 * The list that goes in tools/list. In compact mode, short descriptions and none for the parameters (fewer tokens in every
 * conversation).
 */
export const toolList = (compact = false) => TOOLS.map((t) => ({ name: t.name, description: compact ? t.short : t.description, inputSchema: compact ? shortSchema(t.inputSchema) : t.inputSchema }))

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

/**
 * The command the user runs. The manager window is Claude Code's by default, so another AI gets the terminal line first. The
 * rules install from the terminal, one by one: each shows its whole text (rules-in-catalog R2).
 */
function howToInstall(ids: readonly string[], ai: Ai, isRule: (id: string) => boolean, skipped: ReadonlySet<string> = new Set()): string {
  const rules = ids.filter(isRule)
  const items = ids.filter((id) => !isRule(id) && (ai === 'claude' || !skipped.has(id)))
  if (!items.length && !rules.length) return `Nothing to install in ${AI_NAME[ai]}: see the "reason" of each item.`
  const list = items.join(' ')
  return [
    ...(items.length ? [ai === 'claude' ? `Send it to the Specialist Agent manager with open_in_app, or run in a terminal: npx specialist-agent install ${list}` : `To install in ${AI_NAME[ai]}, ask the user to run in a terminal: npx specialist-agent install ${list} --ai ${ai}`] : []),
    ...(rules.length ? [`A rule installs only from a terminal, where it shows its whole text and asks. Ask the user to run: ${rules.map((id) => ruleCommand(id, ai)).join(' ; ')}`] : []),
  ].join(' ')
}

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
  policyItems = () => indexCatalog(withNewer(cliCatalogOrNull() ?? catalog)).byId,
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
  const allowed = () => {
    const rules = readRules()
    return 'error' in rules ? rules : withoutRefused(catalog, rules.byId, rules.sources)
  }
  const context: Tools = contextTools(getCtl, ai, readRules)
  const place: GuidePlace = { os, base: defaultBase(), home: homedir(), claudeDir: claudeDir(), join }
  /** Where an install asked for in this conversation goes: the AI that called, or Claude Code while it is unknown. */
  const target = () => ai() ?? 'claude'
  const isRule = (id: string) => index.byId[id]?.i.t === 'rulefile'
  return {
    ...context,
    ...budgetTools(getCtl, ai, readRules),
    ...recommendTool(getCtl, ai, { catalog, os, lang }, readRules),
    ...catalogTools({ catalog, lang, allowed, runs: (m) => verdict(m, getPC(), index.byId, lang), guide: (m) => guideOfItem(m, index, place, lang, target()), tokens: listedToolsTokens, tip: 'Use install_plan with a pack target or item ids to see the commands, or get_item for details.' }),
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
      const into = target()
      const policies = readPolicies(policy, lang)
      if ('error' in policies) return { ...policies, items: [] }
      const plan = buildPlan(list, catalog, index, { ...place, ai: into, policy: policies.sources, pc: getPC(), lang, has, hasPrereq: prereqFound, tx: planTexts(lang) })
      if (plan.refused.length) return { system: os, refused: refusedOutput(plan.refused, lang), refusedMessage: REFUSED_MESSAGE, items: [], unknown }
      const { items: guides, ...guideForAll } = guideOfPlan(plan.items, place, lang)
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
        ai: into,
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
          ? howToInstall(installable, into, isRule, new Set(plan.items.filter((it) => it.status === 'skip').map((it) => it.m.id)))
          : 'Nothing to install: curation blocked every item asked for.',
      }
    },
    async open_in_app({ ids }) {
      const { ids: known, unknown } = expandIds(ids, index)
      if (!known.length) return { error: 'No known ids.', unknown }
      // A rule installs only from the terminal (rules-in-catalog R2): alone it is never sent.
      const all = known.filter((id) => !isRule(id))
      const installableRules = known.filter((id) => isRule(id) && !isBlockedItem(index.byId[id]))
      if (!all.length) return { sent: false, message: installableRules.length ? howToInstall(installableRules, target(), isRule) : 'Nothing to install: curation blocked every item asked for.' }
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
