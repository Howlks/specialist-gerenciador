// The item guide: in plain data, what installing an item changes on the computer and what the security analysis read.
// It builds on the install plan's own steps (`itemSteps`), so the guide and the plan never disagree. It does not read the
// disk, does not use the network and does not run anything: the site, the connector and the terminal only show it, with
// the sentences of `guide-texts.ts`.
import { mcpName } from 'specialist-context/browser'
import type { InstallAi } from './ai-recipe.ts'
import { securityLevel } from './catalog.ts'
import { isBlockedItem, securityLabel, type SecurityLabel } from './filters.ts'
import { OS_NAMES } from './hardware.ts'
import { pinnedCommit } from './pinning.ts'
import { itemSteps, type ItemPlan, type ItemStatus, type JoinPath, type PlanTexts } from './plan.ts'
import { neededPrereqs } from './prereqs.ts'
import { securityLayers, type SecurityLayer } from './security-layers.ts'
import type { CatalogItem, OS, Step } from './types.ts'

export type ProgramTool = 'npm' | 'uv' | 'brew' | 'winget'

/** One change on the computer, per plan step. */
export type Effect =
  /** `mkdir`, or a `git clone` into `path` (then `from` is the address). */
  | { kind: 'folder'; path: string; from?: string }
  | { kind: 'plugin'; name: string }
  | { kind: 'marketplace'; name: string }
  /** `skills add <owner/repo>`: ready-made instructions copied to the AI's skills folder. */
  | { kind: 'skill'; from: string; cmd: string }
  /** Agent files copied to Claude Code's agents folder; `tools` null when the agent can use every tool. */
  | { kind: 'agents'; agents: { name: string; tools: string[] | null }[] }
  /** `claude mcp add` (or the MCP entry of the other AIs): `launch` is what runs, the command or the URL. */
  | { kind: 'connector'; name: string | null; launch: string; remote: boolean }
  /** A package installed by npm, uv, Homebrew or winget; `inFolder` when it stays inside the program's own folder. */
  | { kind: 'program'; tool: ProgramTool; inFolder: boolean; cmd: string }
  /** A line that downloads the project's installer and runs it. */
  | { kind: 'installer'; cmd: string }
  | { kind: 'page'; url: string }
  /** A step the user does, only when the item is installed by hand. */
  | { kind: 'manual'; text: string }
  /** Any other command, as the step has it. */
  | { kind: 'command'; cmd: string }

export type EffectKind = Effect['kind']

/** The layers of `security-layers.ts`, with the names the guide shows an AI (the ids there are a data contract). */
export type GuideLayer = 'install' | 'instructions' | 'code' | 'packages' | 'reputation'
const LAYER_NAME: Record<SecurityLayer, GuideLayer> = {
  instalacao: 'install',
  instrucoes: 'instructions',
  codigo: 'code',
  pacotes: 'packages',
  reputacao: 'reputation',
}

/** Why part of the files was left out of the analysis (`security.reading`, `operations/catalog-security.md` R26). */
export const NOT_READ_REASONS = ['large', 'overLimit', 'binaries', 'otherSource'] as const
export type NotReadReason = (typeof NOT_READ_REASONS)[number]

/**
 * Which version the install takes: the analyzed `commit`, an `exact` package version written in the command, or the
 * author's `latest`, which may be newer than the analyzed one. Null when the data does not say.
 */
export type InstalledVersion = 'commit' | 'exact' | 'latest' | null

export interface GuideRead {
  layers: { layer: GuideLayer; read: boolean }[]
  /** How many files the analysis read, or null when it was not recorded. */
  files: number | null
  /** Files left out, by reason; only the reasons with at least one. */
  skipped: Partial<Record<NotReadReason, number>>
  /** `ok`, `warning` or `risk`; curation's review wins. */
  level: string | null
  label: SecurityLabel | null
  /** How many alerts the analysis raised. */
  findings: number
  date: string | null
  commit: string | null
  version: InstalledVersion
}

export const GUIDE_ACCESS = ['account', 'key', 'paid'] as const
export type GuideAccess = (typeof GUIDE_ACCESS)[number]

export interface ItemGuide {
  kind: string
  os: OS
  /** The AI the item goes into; null for the kinds that install the same way in any AI. */
  ai: InstallAi | null
  status: ItemStatus
  /** Why a `skip` item does not install: curation blocked it, no version for the system, no command or recipe. */
  skipped: 'blocked' | 'os' | 'command' | null
  effects: Effect[]
  /** Programs that need to be on the computer first (`git`, `node`...), as ids of `prerequisites`. */
  needs: string[]
  /** Free disk space the item asks for, in GB, or null when the catalog does not say. */
  disk: number | null
  access: GuideAccess | null
  /** It downloads AI models of several GB on first use. */
  models: boolean
  /** Null without a security analysis. */
  read: GuideRead | null
}

export interface GuideOptions {
  os: OS
  /** Folder where the programs live (e.g.: ~/SpecialistAgent). */
  base: string
  home: string
  join?: JoinPath
  /** The AI the `skill`, `mcp`, `plugin` and `mod` items go into (default `claude`). */
  ai?: InstallAi
  /** Language of the messages the catalog writes for the user (default `pt`). */
  lang?: 'pt' | 'en'
  /** The plan already built for this item: its status and steps are used, and nothing is computed again. */
  plan?: ItemPlan
}

const MARKETPLACE_RE = /^claude plugin marketplace add\s+(\S+)/
const PLUGIN_RE = /^claude plugin install\s+(\S+)/
const MCP_RE = /^claude mcp add\b/
const SKILLS_RE = /(?:^|\s)skills(?:@[\w.-]+)?\s+add\s+(\S+)/
const DOWNLOAD_AND_RUN_RE = /(\|\s*(sudo\s+)?(ba|z)?sh\b|\|\s*(iex|Invoke-Expression)\b)/i
const URL_RE = /(?:^|\s)(https?:\/\/\S+)/
const LOCAL_URL_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i

/** Package managers, in the order they are tested. `inFolder`: the package stays in the folder of the program. */
const PROGRAMS: readonly [RegExp, ProgramTool, boolean][] = [
  [/^npm\s+(install|i)\b.*\s(-g|--global)(\s|$)/, 'npm', false],
  [/^npm\s+(install|i|ci)\b/, 'npm', true],
  [/^uv tool install\s/, 'uv', false],
  [/^uv (pip install|sync)\b/, 'uv', true],
  [/^brew install\s/, 'brew', false],
  [/^winget install\s/, 'winget', false],
]

function commandEffect(cmd: string): Effect {
  const marketplace = MARKETPLACE_RE.exec(cmd)
  if (marketplace) return { kind: 'marketplace', name: marketplace[1]! }
  const plugin = PLUGIN_RE.exec(cmd)
  if (plugin) return { kind: 'plugin', name: plugin[1]! }
  if (MCP_RE.test(cmd)) {
    const dashes = cmd.indexOf(' -- ')
    const url = URL_RE.exec(cmd)
    const launch = dashes >= 0 ? cmd.slice(dashes + 4).trim() : url ? url[1]! : cmd
    return { kind: 'connector', name: mcpName(cmd), launch, remote: dashes < 0 && !!url && !LOCAL_URL_RE.test(url[1]!) }
  }
  const skills = SKILLS_RE.exec(cmd)
  if (skills) return { kind: 'skill', from: skills[1]!, cmd }
  // Before the package managers: "curl ... | bash" is an installer whatever it installs.
  if (DOWNLOAD_AND_RUN_RE.test(cmd)) return { kind: 'installer', cmd }
  for (const [re, tool, inFolder] of PROGRAMS) if (re.test(cmd)) return { kind: 'program', tool, inFolder, cmd }
  return { kind: 'command', cmd }
}

function execEffect(step: Extract<Step, { type: 'exec' }>): Effect | null {
  const { file, args } = step
  // The fetch and checkout of the analyzed commit happen inside the folder the clone just made.
  if (step.afterClone) return null
  if (file === 'git' && args[0] === 'clone' && step.unlessExists) return { kind: 'folder', path: step.unlessExists, ...(step.cloneOf ? { from: step.cloneOf } : {}) }
  // The separate Python environment belongs to the packages that come right after it.
  if (file === 'uv' && args[0] === 'venv') return null
  // The catalog's one-line install: the shell is only the wrapper, the last argument is what runs.
  if ((file === 'powershell' || file === 'bash') && args.length) return commandEffect(args[args.length - 1]!)
  return commandEffect([file, ...args].join(' '))
}

/** The effect of one plan step; null for a step that changes nothing the user needs to know (a venv, a note). */
export function stepEffect(step: Step, manual = false): Effect | null {
  switch (step.type) {
    case 'mkdir':
      return { kind: 'folder', path: step.path }
    case 'exec':
      return execEffect(step)
    case 'shell':
      return commandEffect(step.cmd)
    case 'open':
      return { kind: 'page', url: step.url }
    case 'msg':
      return manual && step.text.trim() ? { kind: 'manual', text: step.text.trim() } : null
    case 'agents':
      return { kind: 'agents', agents: step.agents.map((a) => ({ name: a.name, tools: a.tools ?? null })) }
    case 'mcp': {
      const url = 'url' in step.config ? step.config.url : null
      const launch = 'url' in step.config ? step.config.url : [step.config.command, ...step.config.args].join(' ')
      return { kind: 'connector', name: step.name, launch, remote: !!url && !LOCAL_URL_RE.test(url) }
    }
    default:
      // A step no case knows is shown as a command: it never disappears.
      return { kind: 'command', cmd: JSON.stringify(step) }
  }
}

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

/** What the security analysis read, per layer; null without `security`. */
export function guideRead(m: CatalogItem): GuideRead | null {
  const layers = securityLayers(m)
  if (!layers) return null
  const s = m.security as { files?: unknown; checkedAt?: unknown; commit?: unknown; reading?: Record<string, unknown> | null }
  const label = securityLabel(m)
  const skipped: GuideRead['skipped'] = {}
  for (const reason of NOT_READ_REASONS) {
    const n = count(s.reading?.[reason])
    if (n) skipped[reason] = n
  }
  return {
    layers: layers.map((l) => ({ layer: LAYER_NAME[l.id], read: l.read })),
    files: count(s.files),
    skipped,
    level: securityLevel(m),
    label,
    findings: layers.reduce((n, l) => n + l.findings.length, 0),
    date: text(s.checkedAt),
    commit: text(s.commit),
    version: pinnedCommit(m) ? 'commit' : label === 'pinned' ? 'exact' : label === 'analyzed' ? 'latest' : null,
  }
}

const PLAN_TEXTS_EN: Partial<PlanTexts> = {
  blocked: 'blocked by curation',
  noOs: (os) => `no version for ${OS_NAMES[os]}`,
  noCmd: (os) => `no install command for ${OS_NAMES[os]}`,
  linuxBrew: (name, line) => `On Linux, install ${name} with your distribution's package manager. On a Mac the command is: ${line}`,
  openHint: 'Download and install from there.',
  agents: (list) =>
    `Copy to ~/.claude/agents: ${list.map((a) => `${a.name} (${a.tools ? a.tools.join(', ') : 'every tool, the terminal included'}${a.model ? `; model ${a.model}` : ''})`).join('; ')}`,
  noRecipe: (ai) => `No recipe for ${ai}`,
  claudeOnly: (ai) => `No recipe for ${ai}: only in Claude Code`,
  sharedSkills: (folder) => `The skill goes to ${folder}, the skills folder Cursor and Codex read: it works in whichever of the two is on this computer.`,
}

/**
 * The plan's texts for a plan shown before installing, in one language. The plan's own sentence for a manual step says "I
 * opened the page", true only while installing.
 */
export const planTexts = (lang: 'pt' | 'en'): Partial<PlanTexts> => ({ ...(lang === 'en' ? PLAN_TEXTS_EN : {}), opened: () => '' })

/** The item with the messages of its install in English, when the catalog has them. */
export function inEnglish(m: CatalogItem): CatalogItem {
  const en = m.en as Record<string, unknown> | undefined
  if (!en) return m
  const i = { ...m.i }
  for (const key of ['msg', 'msgWin', 'msgMac'] as const) {
    const translated = text(en[key])
    if (i[key] && translated) i[key] = translated
  }
  return { ...m, i }
}

/** The guide of an item for one system: what its plan changes, what it asks for and what the analysis read. */
export function itemGuide(m: CatalogItem, opts: GuideOptions): ItemGuide {
  const en = opts.lang === 'en'
  // {TORCH} stays as it is: the plan is what chooses the PyTorch version.
  const plan =
    opts.plan ??
    itemSteps(en ? inEnglish(m) : m, { os: opts.os, base: opts.base, home: opts.home, torch: '{TORCH}', seen: new Set(), join: opts.join, ai: opts.ai, tx: { ...planTexts(en ? 'en' : 'pt'), openHint: '' } })
  const skip = plan.status === 'skip'
  return {
    kind: m.kind,
    os: opts.os,
    ai: plan.ai,
    status: plan.status,
    skipped: !skip ? null : isBlockedItem(m) ? 'blocked' : !m.os[opts.os] ? 'os' : 'command',
    effects: skip ? [] : plan.steps.flatMap((s) => stepEffect(s, plan.status === 'manual') ?? []),
    // Another AI's recipe does not need Claude Code, as in `buildPlan`.
    needs: skip ? [] : neededPrereqs([m], opts.os).filter((id) => id !== 'claude' || !plan.ai || plan.ai === 'claude'),
    disk: typeof m.disk === 'number' && m.disk > 0 ? m.disk : null,
    access: GUIDE_ACCESS.includes(m.access as GuideAccess) ? (m.access as GuideAccess) : null,
    models: !!m.models,
    read: guideRead(m),
  }
}
