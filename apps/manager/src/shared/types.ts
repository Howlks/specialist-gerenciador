// Data that passes between the local agent and the manager window.
import type { InstallAi } from '@specialist-agent/core/ai-recipe'
import type { CommunityFeed } from '@specialist-agent/core/community'
import type { TipsFile } from '@specialist-agent/core/community-tips'
import type { MeasuredConnector } from '@specialist-agent/core/connector-tools'
import type { OverlapGroup } from '@specialist-agent/core/overlap'
import type { PlanNoticeKind } from '@specialist-agent/core/plan'
import type { AccessKind, AccessReason, ReleaseChanges } from '@specialist-agent/core/release-changes'
import type { PC as CorePC } from '@specialist-agent/core/types'
import type { Ai } from 'specialist-context/browser'
import type { Catalog, OS } from './catalog.ts'
import type { PlanLimits } from './limits.ts'

export type { CommunityFeed, InstallAi, TipsFile }

export type { OS }
export type Lang = 'pt' | 'en'
export type Theme = 'auto' | 'light' | 'dark'

export interface Settings {
  lang: 'auto' | Lang
  theme: Theme
  base: string
  autoCheck: boolean
  /** Browser notifications when a job finishes with the window in the background. */
  notify: boolean
  /** Downloads and installs the new agent versions automatically. */
  autoUpdate: boolean
  lastCheck: string | null
  /** The GPU the user entered in My PC, on top of the detected one (like the terminal's --gpu and --vram). */
  reportedGpu?: ReportedGpu | null
  /** The context window picked on the Usage screen (200000 or 1000000); null follows the model (usage.md R27). */
  contextWindow?: number | null
  /** The "sign in with Google" line on the Installed screen was closed (google-account.md R20). */
  accountHintClosed?: boolean
  /** The tips the user dismissed, by id (system-tips.md R16). */
  dismissedTips?: string[]
}

/** Brand (nvidia, amd, intel, apple or none) and GPU memory in GB; whatever is missing follows the detected one. */
export interface ReportedGpu {
  gpu?: string
  vram?: number
}

export type Source = 'plugin' | 'skill' | 'agent' | 'mcp' | 'folder' | 'program' | 'manual'

/** The AI an entry belongs to: the context controller's adapter ids (`claude` is Claude Code). */
export type { Ai }

export interface Inventory {
  skills: string[]
  commands: string[]
  agents: string[]
  mcp: string[]
}

/** An installed thing on the computer, as the scanner sees it. */
export interface Entry {
  key: string
  source: Source
  id: string
  name: string
  itemId: string | null
  /** The other catalog items a connector is by what it runs, whatever its name: the policy judges them too (core/team-policy.md R21). */
  runs?: string[]
  kind: string
  enabled: boolean | null
  can: { toggle: boolean; update: boolean; remove: boolean; open: boolean }
  /** The AI that owns it: Claude Code plugins, skills, agents (an agent item's folder too) and connectors are `claude`; other folders, programs and "já tenho" have none. */
  ai?: Ai
  version?: string | null
  commit?: string | null
  path?: string | null
  scope?: string
  marketplace?: string | null
  remote?: string | null
  installedAt?: string | null
  updatedAt?: string | null
  description?: string | null
  inventory?: Inventory
  tokens?: number
  /** A connector (or a plugin's) that was not measured yet: `tokens` is, or counts, the average (manage-cursor-and-codex.md R18). */
  tokensEstimated?: boolean
  /** Off because it is stashed in the context controller's library: enabling brings it back (manage-cursor-and-codex.md R1). */
  stored?: boolean
  /** The file a connector of another AI is in, or goes back to: two of the same name may be in two files (manage-cursor-and-codex.md R1). */
  file?: string
  /** Where the item is now, the library included: what tells two of the same name apart when one is switched or removed. */
  place?: string
  /** A connector or skill itself, on or off, among others of the same name: the open details follow it, and an action on another one is refused. */
  mark?: string
  /** The other AIs that read the same skill folder: what happens to it happens in them too. */
  alsoIn?: Ai[]
  /** A connector measured by `context --measure` (mcp-measurements.json): its tools and cost (connector-tools.md R7). */
  measured?: MeasuredConnector
  transport?: string
  alwaysLatest?: boolean
  venv?: boolean
  npm?: string
  command?: string
  marked?: boolean
  /** Its catalog item needs a newer app: it stays here to be turned off and removed, never updated (core/catalog-validate-download.md R26). */
  newer?: { nameEn?: string; level: string | null }
}

/**
 * An entry of an AI other than Claude Code (manager-across-ais.md): no usage, and not "installed" for what the manager
 * does in Claude Code ("já tenho", the site's choices, the profile and "Na web").
 */
export const isOtherAi = (e: { ai?: Ai | undefined }) => !!e.ai && e.ai !== 'claude'

/** Claude Code agents: a file of the user, or the folder of a catalog item that copied them (core/agents-in-catalog.md R5, R12). */
export const isAgentEntry = (e: { source: Source; kind: string }) => e.source === 'agent' || (e.source === 'folder' && e.kind === 'agent')

export type ItemStatus = 'current' | 'update' | 'discontinued' | 'stale' | 'unknown'

export interface StatusInfo {
  status: ItemStatus
  latest?: string
  /** The whole commit `latest` is the start of, for a skill or folder that follows the remote: the update goes to it. */
  commit?: string
  /** For a plugin: what its marketplace offered at the check, as one hash. The update stops when it is another one. */
  mark?: string
  /** For a plugin: the catalog items the offered version runs, for the policy and our review. `null`: it cannot be read before it is installed. */
  runs?: string[] | null
  reason?: string
  since?: string
  checkedAt?: string
  /** The user chose to skip this version: the warning comes back when another one comes out. */
  ignored?: string
}

/** The version in use stored before an update, for "Voltar versão". */
export interface PreviousVersion {
  key: string
  itemId: string | null
  name: string
  source: Source
  version: string | null
  commit: string | null
  npm: string | null
  /** pip versions of the item's packages. */
  pip?: Record<string, string>
  /** GitHub repository (owner/name), for the notes and the versions page. */
  repo: string | null
  at: string
  /** SA- code of the update plan in which it was stored. */
  code: string
}

/** How it goes back: git reset --keep, npm install -g package@version, pip with the stored versions or the version page. */
export type RollbackHow = 'git' | 'npm' | 'pip' | 'page'

export interface PreviousInfo extends PreviousVersion {
  how: RollbackHow
}

/** One side of a changed instruction file: its text, cut at 8,000 characters (`cut`), or null when the file is over 300 KB. */
export interface InstructionSide {
  text: string | null
  cut: boolean
}

/** An instruction file that differs between the commit in use and the released one (rollback-skip-whats-new.md R28). */
export interface InstructionChange {
  path: string
  status: 'added' | 'removed' | 'changed'
  before: InstructionSide | null
  after: InstructionSide | null
}

/**
 * Why there is no instruction text: no commit in use, no git, no network allowed, the fetch failed (R29, R31) or the file list
 * of a commit is over what the agent reads from git (R28).
 */
export type InstructionWhy = 'no-commit' | 'no-git' | 'no-net' | 'fetch-failed' | 'too-many-files'

/** What a released commit changes, shown before updating (rollback-skip-whats-new.md R25 to R31). */
export interface ReleaseView {
  /** The released commit the update takes (40 hex). */
  commit: string
  /** The commit it is compared with (the R13 `de`), or null when unknown. */
  from: string | null
  /** The catalog's summary of the last move of the released commit, or null. */
  summary: ReleaseChanges | null
  /** The summary starts at another commit than `from` (or `from` is unknown): it covers only the last released version. */
  partial: boolean
  /** What the new version starts to ask for, by plain category, with what triggered it. */
  asks: Record<AccessKind, AccessReason[]>
  /** The changed instruction files with their text, or why there is none. */
  text: { files: InstructionChange[]; more: number } | { why: InstructionWhy }
}

/** What's new of an update: version notes on GitHub or the compare link of the commits. */
export interface Changelog {
  /** For an item that updates to its released commit: the summary, what it starts to ask for and the instruction text. */
  release?: ReleaseView | null
  repo: string
  from: string | null
  to: string | null
  title: string | null
  /** Plain text, short. */
  notes: string | null
  url: string | null
  compare: string | null
  lang: Lang
}

/**
 * The oldest Claude Code the manager needs: the highest requirement among the `claude` calls it makes
 * (`plugin update --accept-command`, claude-code-version.md R1).
 */
export const CLAUDE_CODE_MIN = '2.1.271'
/** `--json` on `plugin enable|disable|uninstall|update`. */
export const CLAUDE_JSON_MIN = '2.1.268'
/** `--accept-command` on `plugin update`. */
export const CLAUDE_ACCEPT_MIN = '2.1.271'

/** Why `claude update` left Claude Code below the minimum (claude-code-version.md R11, R12). */
export type ClaudeUpdateFailure = 'package-manager' | 'permission' | 'busy' | 'blocked' | 'other' | 'admin-refused' | 'admin-still-old'

/** The last Update Claude result. */
export interface ClaudeUpdateResult {
  kind: 'updated' | ClaudeUpdateFailure
  /** The version read after the job (null: not readable). */
  version: string | null
  /** The last lines of the output, for `other`. */
  tail?: string[]
  at: string
}

/** The Claude Code the agent runs (claude-code-version.md R3). */
export interface ClaudeCodeState {
  /** null: no `claude`, or a version that could not be read. */
  version: string | null
  /** Installed and below CLAUDE_CODE_MIN. */
  outdated: boolean
  /** The folder of the `claude` the agent runs. */
  dir: string | null
  result: ClaudeUpdateResult | null
}

export interface ScanState {
  entries: Entry[]
  statuses: Record<string, StatusInfo>
  scannedAt: string | null
  claudeCli: boolean | null
  checking: boolean
  lastCheck: string | null
  /** Previous version of each thing that can be rolled back. */
  previous?: Record<string, PreviousInfo>
  /** The Claude Code version and the last Update Claude result (absent in an older agent). */
  claudeCode?: ClaudeCodeState | null
  /** The default model in Claude Code's settings.json and its context window (usage.md R25, R26). */
  context?: ContextInfo
  /** The private catalog of this computer (core/private-catalog.md R17); null without one, absent in an older agent. */
  privateCatalog?: PrivateCatalogInfo | null
  /** The team policy of this computer (core/team-policy.md R14); null without one, absent in an older agent. */
  policy?: PolicyInfo | null
  /** The entries the policy or our review keeps from updating, by key, with the reason (absent in an older agent). */
  noUpdate?: Record<string, { pt: string; en: string }>
}

/** The machine's policy over what is installed. With `problems` it is invalid: nothing installs or changes. */
export interface PolicyInfo {
  /** The file, with `~`. */
  file: string
  problems: { pt: string; en: string }[]
  /** Installed and refused: the reason, by catalog id. */
  refused: Record<string, { pt: string; en: string }>
  /** What it requires, by catalog id. */
  required: string[]
  /** Required and not in Claude Code. */
  missing: string[]
  /** Required and switched off. */
  off: string[]
  /** It has a list of allowed items: everything else is refused. */
  onlyAllowed: boolean
}

/** Where the private catalog comes from, how much of it joined, and why it was left out (up to 5 problems). `url` null: its configuration cannot be read. */
export interface PrivateCatalogInfo {
  url: string | null
  items: number
  packs: number
  problems: { pt: string; en: string }[]
}

export interface ContextInfo {
  model: string | null
  window: number
  reason: 'model' | 'suffix' | 'older' | 'disabled' | 'unknown' | 'none'
}

export type StepKind = 'header' | 'mkdir' | 'exec' | 'shell' | 'copy' | 'open' | 'note' | 'fn'
export type StepState = 'queued' | 'running' | 'ok' | 'error' | 'manual' | 'skipped' | 'canceled'

/** A job step, without the function that runs (that one stays in the main process). */
export interface JobStep {
  k: StepKind
  label?: string
  itemId?: string
  key?: string
  file?: string
  args?: string[]
  cmd?: string
  cwd?: string
  url?: string
  text?: string
  path?: string
  auto?: boolean
  lenient?: boolean
  unlessExists?: string
  /** With `unlessExists`: the folder is only reused if it is a clone of this address. */
  cloneOf?: string
  /** Runs only when the `unlessExists` step of this folder ran in the same job; otherwise it is skipped (`core/install-plan.md` R26). */
  afterClone?: string
  /** Limit of the exec or shell step, in ms. Replaces the usual limits (15 min without output and 2 h in total). */
  timeout?: number
  refreshPath?: boolean
  skipped?: boolean
  state?: StepState
}

export type JobKind = 'install' | 'update' | 'enable' | 'disable' | 'remove' | 'rollback' | 'claude-update' | 'profile' | 'restore'
export type JobState = 'queued' | 'running' | 'waiting' | 'done' | 'manual' | 'error' | 'canceled'
export type JobResult = 'ok' | 'manual' | 'error'

export interface Approval {
  command: string
  sha256: string
  text?: string
}

export interface Job {
  id: string
  kind: JobKind
  title: string
  targets: string[]
  state: JobState
  createdAt: string
  startedAt?: string | null
  endedAt?: string | null
  steps: JobStep[]
  log: string[]
  approval: Approval | null
  results: Record<string, JobResult>
}

/** One item of an AI in the "Perfis" screen (manager/profiles-screen.md R2): never its path, instructions or a connector's command. */
export interface ContextItemView {
  id: string
  name: string
  kind: string
  /** What it puts in every conversation while enabled. */
  tokens: number
  /** A connector nobody measured: the number is an average. */
  estimated?: boolean
  enabled: boolean
  /** Stashed in the library. */
  stored?: boolean
  manageable: boolean
  /** Why a profile cannot change it. */
  reason?: string
  /** "Sempre ligado", in every profile. */
  pinned?: boolean
  /** A plugin with hooks: every profile keeps it on. */
  hooks?: boolean
  /** The tools of a measured connector, where the AI has a filter. `on`: the person's own files do not turn it off. */
  tools?: { name: string; tokens: number; on: boolean }[]
  /** The AI loads only the names of the tools, so each one weighs little. */
  namesOnly?: boolean
}

export interface AiContextView {
  ai: Ai
  /** Tokens in every conversation now. */
  total: number
  /** The limit the user set, in tokens. */
  budget: number | null
  library: { items: number; tokens: number }
  /** The active profile. */
  profile: string | null
  advice: { text: string; command?: string; savings: number }[]
  items: ContextItemView[]
  /** A file of this AI can turn off one tool of a connector (core/per-tool-profile.md R7). */
  toolFilter: boolean
}

/** What the editor writes of a profile. */
export interface ProfileDraft {
  id: string
  name: string
  description: string
  keywords: string[]
  categories: string[]
  include: string[]
  exclude: string[]
  /** Connector name to the tools that stay on (core/per-tool-profile.md R1). Missing: what the profile has stays; empty: none. */
  tools?: Record<string, string[]>
}

export interface ProfileView extends ProfileDraft {
  origin: 'default' | 'changed' | 'yours'
  activeIn: Ai[]
  /** Per AI on this computer: the items that end up enabled and the tokens saved. */
  by: Partial<Record<Ai, { on: number; savings: number }>>
}

export interface ProfilesView {
  ais: AiContextView[]
  profiles: ProfileView[]
  pinned: string[]
  /** The profiles.json that cannot be read: nothing is saved over it. */
  error: string | null
}

export interface ChangeItem {
  id: string
  name: string
  kind: string
  tokens: number
}

/** Why a connector with chosen tools stays whole (core/per-tool-profile.md R3 to R7). */
export type WholeReason = 'pinned' | 'not-manageable' | 'not-measured' | 'off' | 'no-known-tools' | 'no-filter-in-ai' | 'multiline-value' | 'ambiguous-name' | 'no-filter-in-file' | 'own-permissions'

/** What applying a profile, or going back, does; read before the confirmation. */
export interface ProfileChange {
  enable: ChangeItem[]
  store: ChangeItem[]
  pinned: ChangeItem[]
  /** Connectors that keep only some tools (`on` of `total`); a `total` of 0: the connector gets back the ones a profile turned off. */
  tools?: { connector: string; on: number; total: number; off: string[] }[]
  /** Connectors with chosen tools that stay whole, and why. */
  whole?: { connector: string; reason: WholeReason }[]
  /** Chosen tools the connector does not have. */
  unknown?: { connector: string; tools: string[] }[]
  savings: number
  /** Tokens in every conversation afterwards. */
  total: number
  budget: number | null
  /** Connectors, plugins or subagents change: they count in a new session. */
  restart: boolean
  /** The files and folders it touches, with `~`. */
  files: string[]
  /** The seals of what it enables; null without a catalog. */
  security: { counts: Record<string, number>; flagged: { id: string; name: string; seal: 'warning' | 'risk' }[] } | null
  /** Why the team policy does not let it happen (core/team-policy.md R15): it cannot be confirmed. */
  stops?: { pt: string; en: string }[]
}

/** What the window showed in the confirmation, the connector tools included: the job changes only that. */
export interface ChangeIds {
  enable: string[]
  store: string[]
  tools?: ProfileChange['tools']
}

/** An instruction or rule file an AI reads, for "Regras e sobreposição" (manager/rules-and-overlap.md R2). Paths come with `~`. */
export interface RuleView {
  id: string
  kind: 'instructions' | 'rule'
  name: string
  path: string
  state: 'on' | 'always' | 'project' | 'onDemand' | 'library' | 'off' | 'unreadable'
  tokens: number
  /** What it would add if it were on. */
  cost: number
  /** It can go to the library from this window, or come back when `state` is `library`. */
  movable: boolean
  reason?: string
  imports: { path: string; state: 'ok' | 'missing' | 'unreadable'; tokens: number }[]
  truncated?: true
}
export interface AiRules {
  ai: Ai
  name: string
  /** The tokens of everything here that loads in every conversation. */
  total: number
  files: RuleView[]
}
/** A project with an AGENTS.md. The window sends back only the id. */
export interface RulesProject {
  id: string
  path: string
}
export interface RulesView {
  ais: AiRules[]
  /** Files of other tools, which none of the AIs above reads. */
  others: { path: string; tokens: number; unreadable?: true }[]
  projects: RulesProject[]
  /** The project whose files are in the view; null: only the ones of every conversation. */
  project: string | null
  /** Whether CLAUDE.md of that project reads its AGENTS.md; null: no project, or it has no AGENTS.md. */
  unify: { status: 'create' | 'uses' | 'exists' | 'unreadable'; file: string; text: string } | null
  /** The rules installed by this program: in every conversation, or in the project of the view. */
  installed: { name: string; ais: Ai[]; project: string | null }[]
}

/** A rule to install, from a text of the person's or from the catalog, or to take out (manager/rules-and-overlap.md R12). */
export type RuleRequest = { ais: Ai[]; project: string | null } & ({ do: 'install'; from: { name: string; text: string } | { id: string } } | { do: 'remove'; name: string })

/** What one file goes through. `file` has `~`. */
export interface RuleTargetView {
  ais: Ai[]
  file: string
  action: 'create' | 'add' | 'update' | 'same' | 'remove' | 'deleteFile'
  over?: number
  hides?: string
  shared: boolean
}
export interface RulePlanView {
  name: string
  /** The whole text that goes, and what it weighs; missing when it is a removal. */
  text?: string
  tokens?: number
  targets: RuleTargetView[]
  problems: { ai: Ai; problem: 'noUserFile' | 'noProject' | 'link' | 'unreadable' | 'taken' | 'edited' | 'damaged' | 'absent'; file: string }[]
  /** The team policy refuses it: why. */
  stops?: { pt: string; en: string }[]
  /** Advanced use, or the risk seal: the person marks that the warning was read. */
  warn?: boolean
  /** What was shown: the change runs only while the plan is still this one. */
  mark: string
}
export type RuleErrorCode =
  | 'unreadable' | 'tooBig' | 'empty' | 'name' | 'reserved' | 'scoped' | 'marks' | 'secret'
  | 'blocked' | 'notAnalyzed' | 'noAnswer' | 'network' | 'status' | 'text' | 'changed'
  | 'stored' | 'unknown' | 'planChanged'
export type RulePlanResult = { ok: true; plan: RulePlanView } | { ok: false; error: RuleErrorCode; detail: string }
export type RuleApplyResult =
  /** `unrecorded`: the removal could not be noted, so `remove --undo` will not bring it back. */
  | { ok: true; unrecorded?: true; done: { ais: Ai[]; file: string; copy?: string }[]; failed: { ais: Ai[]; file: string; why: string | null }[] }
  | { ok: false; error: RuleErrorCode; detail: string }
export type UnifyResult = { ok: true; file: string } | { ok: false; error: 'noAgents' | 'unreadable' | 'exists' | 'write'; detail: string }

/** What is repeated between the global folder of each AI and the projects (core/cross-project-overlap.md). Paths come with `~`. */
export interface OverlapView {
  ais: { ai: Ai; name: string; groups: OverlapGroup[] }[]
  /** How many projects were read. */
  projects: number
  overLimit: number
  /** Policy files that cannot be used: what they require is not known. */
  invalidPolicies: string[]
}

export type ProfileSaved = { ok: true; view: ProfilesView } | { ok: false; code: 'unreadable' | 'exists' | 'active' | 'default' | 'failed'; detail: string }

/** The Claude Code sessions whose prompt cache is still warm (manager/cache-cost-warning.md R5). */
export interface OpenSessions {
  /** How many. */
  count: number
  /** The size of the last prompt of all of them, in tokens. */
  tokens: number
  /** The largest ones, at most 5. */
  sessions: { project: string | null; tokens: number; expires: string }[]
}

export interface PlanItem {
  id: string
  name: string
  status: 'install' | 'manual' | 'skip'
  reason: string | null
  why: string | null
  /** The AI it goes into; null for what installs the same way in any AI (manage-cursor-and-codex.md R10). */
  ai?: InstallAi | null
}

/** A plan warning, built by the core (planNotices); the window writes the text in its own language. */
export interface PlanWarning {
  k: PlanNoticeKind
  ids: string[]
}

export interface Plan {
  steps: JobStep[]
  items: PlanItem[]
  prereqs: { id: string; label: string; found: boolean | null }[]
  warnings: PlanWarning[]
  torch: string
  base: string
  /** Fingerprint of what the plan runs (steps and items): `install` refuses a plan that changed since it was shown. */
  fingerprint?: string
  /** Where the skills and connectors go, and the AIs on this computer they could go to (manage-cursor-and-codex.md R15). */
  ai?: InstallAi
  destinations?: InstallAi[]
  /** What the team policy refuses (core/team-policy.md R8, R14): with any, the plan has no items and does not install. */
  refused?: PlanRefusal[]
  /** The policy is invalid: its file and its problems. Nothing installs until it is fixed. */
  policyProblem?: { file: string; problems: { pt: string; en: string }[] }
  /** With a connector in the plan: the limits it can have here (install-plan-and-advanced-use.md R24). */
  sandbox?: PlanLimits
  /** With a rule in the plan: its text and what happens to its file (install-plan-and-advanced-use.md R25). */
  rules?: PlanRule[]
}

/** A catalog rule of an install plan: what `rulePlan` answers for the AI the plan goes to, in every conversation. */
export interface PlanRule {
  id: string
  plan?: RulePlanView
  /** Why there is no plan. */
  error?: RuleErrorCode
  detail?: string
}

/** `via`: the item that brought it in. */
export interface PlanRefusal {
  id: string
  name: string
  why: { pt: string; en: string }
  via: string | null
}

/** The computer as the core detection returns it. */
export interface PC extends CorePC {
  os: OS
  name: string
  source: string
}

export interface Hardware {
  pc: PC | null
  prereqs: Record<string, boolean | null>
  /** Free GB on the disk of the base folder (null = could not read). */
  freeDisk?: number | null
  /** The last detection did not respond: the reason. The rest is from the last read that worked (or empty). */
  error?: HwError
}

/**
 * Why the detection did not respond: `reason` is the message of what the thread threw; `code`, the code with which the thread
 * exited silently; `call`, only in the window, the agent call that failed (no agent, no session or agent error). Without
 * any of the three, the agent did not send the result. The window builds the text in its own language.
 */
export interface HwError {
  reason?: string
  code?: number
  call?: 'no-agent' | 'no-session' | 'error'
}

export interface UsageTotals {
  days: number
  from: string
  count: Record<string, number>
  last: Record<string, string>
  perDay: Record<string, number>
  updatedAt: string | null
  files: number
  /** How many project folders had some use in the period (system-tips.md R10). */
  folders?: number
  /** Uses of each key by project folder, the encoded name Claude Code gives it. */
  perFolder?: Record<string, Record<string, number>>
  /** The last part of the real path of a folder, when the history says it. */
  folderNames?: Record<string, string>
}

/** Usage totals per window of days (7, 30 and 90). */
export type UsageByDays = Record<number, UsageTotals>

/** Where an agent of the usage log comes from (usage.md R19): an installed plugin, a file of the user or of a project, Claude Code itself, or nothing installed. */
export type AgentSourceKind = 'plugin' | 'user' | 'project' | 'builtin' | 'missing'

/** What the window gets about an agent: names, the kind and paths to show, never the content of a file. */
export interface AgentSource {
  /** As the usage log has it (`agent:<name>`), with the `<plugin>:` prefix when there is one. */
  name: string
  kind: AgentSourceKind
  /** plugin: the key of the installed plugin. */
  key?: string
  /** user and project: the agent's `.md` file. */
  path?: string
  /** project: the project folder where it was found. */
  project?: string
  /** user and project: the id of the file's line, a short hash of its path, which `removeAgent` takes (usage.md R21). */
  id?: string
  /** project: the files with the same name in other projects, in the order found, each with its line id (usage.md R19, R21). */
  also?: { path: string; project: string; id: string }[]
}

/** `removeAgent`: whether the file left, and where it was kept, in the app's trash. */
export interface AgentRemoval {
  ok: boolean
  kept: string | null
}

/** The security report, as the library builds it: no secret value, no home folder spelled out (security-report.md R5). */
export type { SecurityReport, ReportItem, ReportSignal, ReportHook, ReportPermission } from 'specialist-context/browser'

/** The Claude Code hooks and permission rules, with secrets masked and paths with `~` (hooks-and-permissions.md R2). */
export type { HooksView, HookView, HookRun, PermissionView, ModeView, StashedView, HookOwner } from '@specialist-agent/core/hooks-view'

/** `saveSecurityReport`: the file written, or `ok: false` when the person closed the folder dialog. */
export type SecurityReportSave = { ok: true; path: string } | { ok: false }

/** The answers of the "Criar" screen, the same as `skill create`'s (core/create-skill.md R1, manager/create-skill-screen.md R1). */
export interface SkillAnswers {
  name: string
  description: string
  steps: string[]
  examples?: string[]
  manual?: boolean
}

/**
 * Where the skill goes: AI names only, never a path (R3). `project`: the id the agent gave to the folder picked in its own
 * dialog (`skillProject`, R6); without it, each AI's user skills folder.
 */
export interface SkillTo {
  ais: Ai[]
  project?: string
}

/** `skillProject` (R6): the id of the folder picked in the agent's dialog and the folder as shown, with `~`. */
export interface SkillProject {
  id: string
  shown: string
}

/** `skillPreview` (R2): the draft of `prepareSkill`, the AIs present and the files the save would write, with `~`. */
export interface SkillPreview {
  text: string | null
  answerErrors: { field: 'name' | 'description' | 'steps' | 'examples'; id: string }[]
  format: { errors: { id: string }[]; warnings: { id: string }[] }
  security: { level: 'ok' | 'warning' | 'risk'; findings: { id: string; level: 'info' | 'warning' | 'risk'; line: number | null; excerpt: string }[] }
  tokens: number
  blocked: boolean
  present: Ai[]
  files: string[]
  /** With `to.project`: the folder as shown, or null when the agent no longer knows that id (pick it again). */
  project: string | null
}

export type SkillCreateError = 'answers' | 'blocked' | 'exists' | 'no-folder' | 'write-failed' | 'no-target' | 'absent' | 'no-project'
/** `skillCreate` (R4): the new files, or why nothing was written, with the paths in question. */
export type SkillCreateResult = { ok: true; files: string[] } | { ok: false; error: SkillCreateError; paths: string[] }

export interface Feed {
  version?: number
  generatedAt?: string
  /** `videoThumbnails`: the owner's switch for the YouTube thumbnails in the window (drawer-and-media.md R27); only `true` counts. */
  app?: { version?: string; downloads?: Partial<Record<OS, string>>; videoThumbnails?: boolean }
  affiliates?: { notice?: string; noticeEn?: string; cloud?: { name?: string; url?: string } }
  funding?: { githubSponsors?: string; hasPix?: boolean }
  courses?: boolean
  /** The product repository and its counts from the data build (community.md R11); a count of `null` is unknown. */
  github?: { repo: string; stars: number | null; forks: number | null }
}

/** The app's own trash: removed folders kept by the app and orphan .zip files of the web screen (files-on-disk.md R15). */
export interface OwnTrashInfo {
  /** How many removed folders and orphan .zip files. */
  items: number
  bytes: number
}

export interface Registry {
  version: number
  items: Record<string, { at: string; via: string }>
}

/** A skill taken to the web: `new` not marked as uploaded yet, `sent` uploaded and unchanged, `changed` changed since the upload. */
export type WebFileState = 'new' | 'sent' | 'changed'

export interface WebFile {
  name: string
  file: string
  size: number
  /** Content hash of the skill folder the .zip was built from (on-the-web.md R18). Missing in a record from before it. */
  hash?: string
  /** The top folder inside the .zip: the SKILL.md `name` when valid, else the folder (on-the-web.md R3). Missing: the folder. */
  root?: string
  /** "Já enviei": when the user said the .zip went to Claude.ai, and the content hash that went (R19). */
  sentAt?: string
  sentHash?: string
  /** Only in `webList`: the skill compared with what is installed now (R20). */
  state?: WebFileState
}

export interface WebRecord {
  key: string
  name: string
  itemId: string | null
  files: WebFile[]
  at: string
}

export type WebExportResult =
  | { ok: true; files: WebFile[]; folder: string }
  | { ok: false; code: 'no-item' | 'no-skill' | 'too-large'; name?: string }

export interface Paths {
  base: string
  claudeDir: string
  home: string
}

export type RequestOrigin = 'site' | 'link' | 'app'

/** What the request wants: install (the plan) or, with the window confirmation, remove, disable, enable, update or roll back. */
export type RequestAction = 'install' | 'remove' | 'disable' | 'enable' | 'update' | 'rollback'

export interface PlanRequest {
  ids: string[]
  from: RequestOrigin
  /** Without an action, it is install. */
  action?: RequestAction
}

/** The terminal asks the window to apply a profile or to go back (core/profile-requests.md): only the id and the AI, the plan comes from `profilePreview` or `restorePreview`. */
export type ProfileRequest = { profile: { id: string; ai: Ai } } | { restore: { ai: Ai } }

export interface Progress {
  kind: 'check' | 'usage'
  done: number
  total: number
  label?: string
  /** The usage read ended without a result: the window releases the button and shows the error. */
  error?: boolean
}

/**
 * Agent self-update: downloads the new version from the GitHub Releases, checks the sha256 and restarts.
 * Running from outside the install (through npx or from source), it only warns and shows how to update.
 */
export interface AppUpdateState {
  /** latest = checked and there is no new version. */
  status: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error'
  version: string | null
  percent: number | null
  /** Without automatic update: the user updates through the install command. */
  manual: boolean
  /**
   * Why it did not proceed: the check or the download failed, the server did not answer in any of the tries, the package signature is wrong or could not be checked now, or
   * there is a job in the queue and the switch was refused.
   */
  failure?: 'check' | 'download' | 'no-answer' | 'signature' | 'signature-unchecked' | 'queue' | 'bad' | null
}

/** `disco`: signing out could not delete the vault, so the user stays signed in. */
export type AccountErrorCode = 'signed-out' | 'canceled' | 'timeout' | 'denied' | 'network' | 'google' | 'config' | 'disk'

export interface AccountUser {
  name: string
  email: string
  picture?: string
}

/** Google account and sync with Drive. The tokens never reach the window. */
export interface AccountState {
  /** Without a client ID or secret in the build, the account stays hidden. */
  configured: boolean
  user: AccountUser | null
  busy: 'login' | 'sync' | 'erase' | 'logout' | null
  lastSync: string | null
  error: AccountErrorCode | null
  /** Items chosen on the site that are not yet on this computer. */
  chosen: string[]
  /** Signed out by Google, not by "Sair": the local profile still has this computer (google-account.md R19). */
  ended: boolean
}

/**
 * The library backup in Drive (drive-backup-and-export.md): an account error, or `library` (the library manifest
 * cannot be read, nothing changed), `too-big` (above 20 MB), `too-many` (over 3,000 items), `invalid` (a copy that is not one of ours), `missing` (the
 * copy is gone), `busy` (another backup or restore is running), `jobs` (an install or removal job is running), `files`
 * (a file on this computer could not be read or written), `partial` (the restore stopped after items went in),
 * `private` (the private catalog of this computer has a problem, so what is private is not known; nothing was sent) and
 * `policy` (the team policy of this computer is invalid; nothing was restored).
 */
export type BackupErrorCode = AccountErrorCode | 'library' | 'too-big' | 'too-many' | 'invalid' | 'missing' | 'busy' | 'jobs' | 'files' | 'partial' | 'private' | 'policy'

/** A copy in Drive: the computer it came from, the date and the size. `here`: made by this computer. */
export interface BackupCopy {
  id: string
  computer: string
  at: string
  size: number
  here: boolean
}

/** An item that stayed out of a copy and why (`profiles.json` comes with `ai: ""`). */
export interface BackupLeftOutItem {
  id: string
  ai: string
  reason: 'inPlace' | 'outsideHome' | 'missing' | 'secretFile' | 'secretText' | 'link' | 'unreadable' | 'private' | 'unknown'
}

/** A connector whose secret values stayed out: the field names to fill in again, never the values. */
export interface BackupStripped {
  id: string
  ai: string
  fields: string[]
}

export type BackupList = { ok: true; copies: BackupCopy[] } | { ok: false; error: BackupErrorCode }

export type BackupResult =
  | { ok: true; copy: BackupCopy; items: number; leftOut: BackupLeftOutItem[]; profilesPrivate: number; stripped: BackupStripped[]; pruned: number }
  | { ok: false; error: BackupErrorCode; message?: string }

/**
 * Why the Git backup stopped (manager/git-backup-screen.md R8). The core's codes (core/git-backup.md), and `busy` (another
 * send or pull is running), `jobs` (an install or removal job is running) and `policy` (the team policy is invalid).
 */
export type GitBackupErrorCode =
  | 'noGit' | 'noIdentity' | 'noUrl' | 'url' | 'otherUrl' | 'config' | 'public' | 'notOurs' | 'behind' | 'empty' | 'library' | 'invalid' | 'too-big' | 'too-many' | 'files' | 'partial' | 'private' | 'git'
  | 'busy' | 'jobs' | 'policy'

/** `detail`: git's message, a file or an address, with secrets masked by the core; plain text. */
export interface GitBackupFailure {
  ok: false
  error: GitBackupErrorCode
  detail: string
}

export interface GitCommitView {
  hash: string
  at: string
  subject: string
  /** `+ id`, `- id` and `~ id`. */
  lines: string[]
}

/** `remote` null: no send or pull yet. */
export type GitBackupInfo = { ok: true; remote: string | null; commits: GitCommitView[] } | GitBackupFailure

export interface GitItem {
  id: string
  ai: string
}

/** The plan the person saw: the time it was made and its digest. */
export interface GitSent {
  at: string
  mark: string
}

export interface GitPushView {
  remote: string
  branch: string
  privacy: 'private' | 'unknown'
  added: GitItem[]
  removed: GitItem[]
  changed: GitItem[]
  leftOut: BackupLeftOutItem[]
  /** Stays in the repository as it is, with why. */
  kept: (GitItem & { reason: 'leftOut' | 'inAi' | 'policy' | 'blocked' | 'notHere'; why?: BackupLeftOutItem['reason'] })[]
  profilesPrivate: number
  stripped: BackupStripped[]
  files: { path: string; size: number }[]
  sent: GitSent
}

/** `changed`: something changed since the plan shown, so nothing was sent and this is the new one. */
export type GitPushResult =
  | { ok: true; state: 'plan'; plan: GitPushView; changed?: boolean }
  | { ok: true; state: 'same'; plan: GitPushView }
  | { ok: true; state: 'sent'; commit: string; items: number; profiles: number }
  | GitBackupFailure

/** A connector that comes in from a copy, in Git or in Drive. `name`: its name in the AI, when the id says another one. */
export type ConnectorIn = GitItem & { name?: string; runs: string; fill: string[] }

export interface GitPullView {
  remote: string
  branch: string
  items: (GitItem & { status: RestoreItem['status']; error?: string })[]
  profiles: 'written' | 'kept' | 'invalid' | 'none' | 'failed'
  refused: (GitItem & { by: 'policy' | 'curation'; why: { pt: string; en: string } })[]
  /** Catalog ids of what comes in and the security analysis found risk in. */
  risk: string[]
  /** What each connector that comes in runs, the fields to fill in, and its name in the AI when the id says another one. */
  connectors: ConnectorIn[]
  /** The person asked for the other version of what is here too. */
  different: boolean
  /** Something new comes in. */
  changes: boolean
  mark: string
}

export type GitPullResult =
  | { ok: true; state: 'plan'; plan: GitPullView; changed?: boolean }
  | { ok: true; state: 'nothing'; plan: GitPullView }
  | { ok: true; state: 'done'; plan: GitPullView; problem?: string }
  | GitBackupFailure

/**
 * What the drawer analyzes on this computer (manager/analyze-in-the-window.md R3): an installed thing with no catalog item
 * and with something to read. A program installed by its own installer has no folder of its own to read.
 */
export const canAnalyze = (e: Pick<Entry, 'itemId' | 'source'>) => !e.itemId && ['plugin', 'skill', 'agent', 'mcp', 'folder'].includes(e.source)

/** Why there is no result. `no-files`: nothing to read there (a connector by address, a folder that is gone). */
export type AnalysisErrorCode = 'busy' | 'no-files' | 'address' | 'needs-network' | 'offline' | 'unreadable' | 'stopped'

/** What `install` would answer here for the repository: the team policy and the items curation blocked. */
export interface AnalysisInstall {
  policyInvalid: boolean
  refused: { name: string; why: { pt: string; en: string }; file: string }[]
  blocked: { name: string; note: { pt: string; en: string } }[]
}

/** The result of an analysis, for the window: texts from outside, with control characters already replaced. */
export interface AnalysisView {
  /** YYYY-MM-DD. */
  date: string
  repo: string | null
  commit: string | null
  /** Paths read (up to 50, `more` counts the rest), the ones read as agents, and how many stayed out and why. */
  reading: { files: string[]; more: number; agents: string[]; large: number; overLimit: number; binaries: number; otherSource: number; skipped: number; links: number; partial: boolean }
  level: 'ok' | 'warning' | 'risk'
  label: 'risk' | 'not-analyzed' | 'analyzed'
  layers: { id: string; read: boolean; findings: number }[]
  checks: { id: string; ok: boolean | null }[]
  findings: { id: string; level: 'info' | 'warning' | 'risk'; file?: string; line?: number; excerpt?: string; package?: string; advisories?: string[] }[]
  /** Packages the registries were not asked about, or did not answer. */
  unchecked: { eco: string; name: string; version: string | null }[]
  /** The public facts of the repository; null: a folder, or GitHub did not answer. */
  facts: { stars?: number; license?: string; push?: string; archived?: boolean } | null
  /** Only for a repository. */
  install?: AnalysisInstall
}

export type AnalysisResult = { ok: true; analysis: AnalysisView } | { ok: false; error: AnalysisErrorCode }

/** One item of a restore: goes in, already here, another version of what is here, AI missing, refused or failed; `fields` to fill in again. */
export interface RestoreItem {
  id: string
  ai: string
  status: 'imported' | 'exists' | 'different' | 'aiMissing' | 'refused' | 'failed'
  error?: string
  fields: string[]
}

/**
 * The plan (`done: false`, nothing changed) or the result (`done: true`) of restoring a copy. `mark` says which plan it is;
 * `changed`: a restore was asked for another one, so nothing was done. `risk`: the catalog ids of what
 * comes in and the security analysis found risk in.
 */
export type RestoreResult =
  | { ok: true; done: boolean; changed?: boolean; mark: string; different: boolean; copy: BackupCopy; items: RestoreItem[]; risk: string[]; connectors: ConnectorIn[]; profiles: 'written' | 'kept' | 'invalid' | 'none' | 'failed'; router: string[]; problem?: string }
  | { ok: false; error: BackupErrorCode; message?: string }

export interface SettingsResult {
  settings: Settings
  lang: Lang
  paths: Paths
}

export interface BootData {
  version: string
  os: OS
  demo?: boolean
  lang: Lang
  autoLang: Lang
  settings: Settings
  catalog: Catalog
  feed: Feed
  /** The community packs downloaded from the site (community.md R3); missing from an older agent. */
  community?: CommunityFeed
  /** The community tips, bundled or downloaded from the site (operations/community-tips.md R17); missing from an older agent. */
  tips?: TipsFile
  registry: Registry
  state: ScanState
  hw: Hardware | null
  usage: UsageByDays | null
  jobs: Job[]
  paths: Paths
  request: PlanRequest | null
  update: AppUpdateState
  account: AccountState
}

export type OpenTarget = { url: string } | { path: string } | { reveal: string }
