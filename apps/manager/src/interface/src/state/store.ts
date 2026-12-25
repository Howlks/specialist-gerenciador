// Window state in a single place. The components read slices with useUi() and only redraw when the slice changes.
import { EMPTY_TIPS } from '@specialist-agent/core/community-tips'
import { fromParams, emptyFilter, type Filter } from '@specialist-agent/core/filters'
import type { Limits } from '@specialist-agent/core/sandbox'
import type { SystemTip } from '@specialist-agent/core/system-tips'
import type { UrlSource } from '../../../shared/api'
import type { Catalog, CatalogItem } from '../../../shared/catalog'
import type {
  AccountState,
  AgentSource,
  AppUpdateState,
  BackupCopy,
  BackupErrorCode,
  BootData,
  CommunityFeed,
  TipsFile,
  Feed,
  Hardware,
  HooksView,
  HookView,
  Ai,
  InstallAi,
  StashedView,
  PermissionView,
  Job,
  ProfileChange,
  ProfilesView,
  Lang,
  OS,
  Paths,
  Plan,
  Progress,
  Registry,
  AnalysisResult,
  GitBackupInfo,
  GitPullResult,
  GitPushResult,
  OverlapView,
  RestoreResult,
  RulesView,
  PlanRequest,
  RequestOrigin,
  ScanState,
  SecurityReport,
  Settings,
  UnifyResult,
  UsageByDays,
  WebFile,
  WebRecord,
} from '../../../shared/types'

export type View = 'installed' | 'web' | 'discover' | 'packs' | 'profiles' | 'rules' | 'create' | 'usage' | 'tips' | 'activity' | 'pc' | 'settings'

/** A profile to apply (id), or going back to the state before the profiles, in one AI (manager/profiles-screen.md R15, R17). */
export type ProfileRequest = { mode: 'apply'; ai: Ai; id: string } | { mode: 'restore'; ai: Ai; id?: undefined } | MoveRequest

/** One item to store in the library or to bring back (manager/rules-and-overlap.md R7). */
export type MoveRequest = { mode: 'store' | 'return'; ai: Ai; id: string; name: string }

/** Installing a rule of the person's or of the catalog, or taking one out (manager/rules-and-overlap.md R12). */
export type RuleTask = { do: 'own' } | { do: 'catalog'; id: string } | { do: 'remove'; name: string; ais: Ai[]; project: string | null }

// request: the modal shows the pending request of the agent (came at boot or in the event); closing the modal discards that request.
// request false: the modal came from a request that another one replaced (closing discards nothing); without the mark, it came from the URL or from a click.
// source: it came in this window's address; the confirming call sends it for the log (log.md R11).
type Modal =
  // ai: where the skills and connectors go (absent: Claude Code); busy: the plan for another AI is being built, with the last one still on screen.
  | { type: 'plan'; ids: string[]; from: RequestOrigin; plan: Plan | null; ai?: InstallAi; limits?: Limits | null; busy?: boolean; request?: boolean; source?: UrlSource }
  | { type: 'web'; files: WebSendFile[]; folder: string; copied: boolean }
  | { type: 'remove'; key: string; mark?: string }
  // A system tip to disable or remove its entry (system-tips.md R14).
  | { type: 'tip'; tip: SystemTip }
  | { type: 'rollback'; key: string; request?: boolean; source?: UrlSource }
  | { type: 'bulk'; action: 'remove' | 'disable' | 'enable' | 'update'; ids: string[]; from: RequestOrigin; request?: boolean; source?: UrlSource }
  | { type: 'erase' }
  | { type: 'removeAgent'; name: string; id?: string }
  | { type: 'claudeUpdate' }
  // Switching a hook or permission rule off (an entry of the read) or back on (a stashed one): hooks-and-permissions.md R6, R7.
  | { type: 'settingOff'; entry: HookView | PermissionView }
  | { type: 'settingOn'; entry: StashedView }
  | { type: 'claudeUpdateAdmin' }
  // report null: still reading; failed: the agent could not build it.
  | { type: 'securityReport'; report: SecurityReport | null; failed?: boolean; saving?: boolean }
  // change null: the plan is being read; failed: it did not come; busy: the confirmation is on its way.
  // asked: the terminal asked for it, in every window: an answer in one ends it in the others (core/profile-requests.md R6).
  | { type: 'profile'; target: ProfileRequest; change: ProfileChange | null; failed?: boolean; busy?: boolean; asked?: boolean }
  | { type: 'profileDelete'; id: string; error?: string }
  // The CLAUDE.md that reads AGENTS.md, in one project (rules-and-overlap.md R6).
  | { type: 'unify'; project: string; file: string; text: string; busy?: boolean; error?: Extract<UnifyResult, { ok: false }> }
  | { type: 'rule'; task: RuleTask }
  // The Git backup (git-backup-screen.md): the plan or the result in `answer`; busy: reading the plan, or doing what was confirmed.
  | { type: 'git'; mode: 'push' | 'pull'; url: string | null; busy?: 'plan' | 'go'; answer?: GitPushResult | GitPullResult }
  // What leaves this computer, before an analysis (analyze-in-the-window.md R4).
  | { type: 'analyze'; target: AnalysisTarget }
  // copies null: still listing; plan: the copy picked and what would come in; busy: a plan or a restore is running.
  | { type: 'restore'; copies: BackupCopy[] | null; plan?: Extract<RestoreResult, { ok: true }>; busy?: boolean; error?: BackupErrorCode }

/** What to analyze, with the name the question shows. */
export type AnalysisTarget = { key: string; name: string } | { url: string; name: string }

/** `failed`: the call itself broke. mark: the version and commit of the entry when it was analyzed. */
export interface AnalysisState {
  busy?: boolean
  /** "Parar" was asked, and the analysis has not ended yet. */
  stopping?: boolean
  result?: AnalysisResult | { ok: false; error: 'failed' }
  mark?: string
}

/** mark: the entry itself, which the details follow when its key changes (scan-installed.md R8). analyze: the drawer with the address field (analyze-in-the-window.md R6). */
type DrawerTarget = { key: string; mark?: string } | { id: string } | { analyze: true }

/** A .zip ready to upload, with the item it belongs to (the checklist of "Enviar todas"). */
export interface WebSendFile extends Pick<WebFile, 'name' | 'file' | 'size'> {
  key: string
}

/** The guide in place after "Enviar para o Claude.ai": which skill, its .zip, and whether the path went to the clipboard. */
export interface WebGuide {
  key: string
  name: string
  file: string
  copied: boolean
}

interface Toast {
  id: number
  text: string
}

export interface Filters {
  // tab null: the first tab with items; ai: the AI chip (manager-across-ais.md R9)
  installed: { status: 'all' | 'up' | 'off' | 'dead' | 'stale'; type: string; q: string; tab: import('./derived').InstalledTab | null; ai: 'all' | import('../../../shared/types').Ai }
  /** Discover: the same filter as the site (groups, ranges, search and order), kept in the # of the window. */
  discover: Filter
  packs: { theme: string }
}

export interface UiState {
  view: View
  demo: boolean
  version: string
  os: OS
  lang: Lang
  autoLang: Lang
  settings: Settings
  feed: Feed
  /** The community packs the agent downloaded (community.md R3); empty until the first file. */
  community: CommunityFeed
  /** The community tips the agent has (operations/community-tips.md R17); off and empty from an older agent. */
  tips: TipsFile
  registry: Registry
  paths: Paths
  catalog: Catalog
  byId: Record<string, CatalogItem>
  scan: ScanState
  jobs: Job[]
  hw: Hardware | null
  usage: UsageByDays | null
  /** The last usage reading did not respond (the screen leaves the "lendo" and shows the error). */
  usageError: boolean
  usageDays: 7 | 30 | 90
  progress: Partial<Record<Progress['kind'], Progress | null>>
  /** "Ver a lista agora" in the first check: the list shows until this check ends. */
  checkPanelHidden: boolean
  filters: Filters
  /** Where an install from this window goes, picked in the plan; kept only while the window is open (manage-cursor-and-codex.md R17). */
  destination: InstallAi
  drawer: DrawerTarget | null
  modal: Modal | null
  /** Jobs that the user opened or closed in the Queue. */
  openJobs: ReadonlySet<string>
  closedJobs: ReadonlySet<string>
  /** My PC tools with the explanation open. */
  preHelp: ReadonlySet<string>
  /** Token cost of each item (null = loading). */
  details: Readonly<Record<string, { tokens: number | null } | null>>
  web: WebRecord[]
  /** The skill whose upload guide is open on the "Na web" screen. */
  webGuide: WebGuide | null
  /** Where each agent of the Usage screen comes from, by name (usage.md R19). */
  agentSources: Readonly<Record<string, AgentSource>>
  /** The Claude Code hooks and permission rules (hooks-and-permissions.md R2); null until the first answer. */
  hooks: HooksView | null
  /** The last read of the hooks did not answer. */
  hooksError: boolean
  /** What each AI loads and the profiles (profiles-screen.md R2, R6); null until the first answer. */
  profiles: ProfilesView | null
  /** The last read of the profiles did not answer. */
  profilesError: boolean
  /** The instruction and rule files (rules-and-overlap.md R2); null until the first answer. */
  rules: RulesView | null
  rulesError: boolean
  /** What is repeated across the projects (R8); null until the first answer. */
  overlap: OverlapView | null
  overlapError: boolean
  overlapReading: boolean
  /** The repository of the Git backup and its sends (git-backup-screen.md R2); null until the first answer. */
  /** The analyses made in this tab, by entry key or `address`; never saved (analyze-in-the-window.md R7). */
  analyses: Record<string, AnalysisState>
  gitBackup: GitBackupInfo | null
  gitBackupError: boolean
  /** Items that were just enabled or disabled, before the job arrives. */
  pending: ReadonlySet<string>
  toasts: Toast[]
  update: AppUpdateState
  account: AccountState
  /** This window does not have the key to confirm changes (it did not come through the shortcut nor through the terminal). */
  needWindow: boolean
  /** The agent really stored the request that the keyless window made (only then does the window say it was stored). */
  needSaved: boolean
  /** Pending request that arrived with a modal open: opens when the modal closes. */
  nextRequest: PlanRequest | null
  /** The same, for a profile request of the terminal (core/profile-requests.md R2). */
  nextProfile: ProfileRequest | null
}

type Patch = Partial<UiState> | ((s: UiState) => Partial<UiState>)

export interface Store {
  get(): UiState
  set(patch: Patch): void
  subscribe(fn: () => void): () => void
}

export function createStore(initial: UiState): Store {
  let state = initial
  const subs = new Set<() => void>()
  return {
    get: () => state,
    set(patch) {
      const p = typeof patch === 'function' ? patch(state) : patch
      state = { ...state, ...p }
      subs.forEach((f) => f())
    },
    subscribe(fn) {
      subs.add(fn)
      return () => subs.delete(fn)
    },
  }
}

/** #discover?kind=skill&os=win opens Discover with that filter (the link can be saved and opened again). */
export const DISCOVER_HASH = '#discover'
export function discoverFromUrl(hash = typeof location === 'undefined' ? '' : location.hash): Filter | null {
  if (!hash.startsWith(DISCOVER_HASH)) return null
  return fromParams(new URLSearchParams(hash.slice(DISCOVER_HASH.length).replace(/^[?]/, '')))
}

export const indexById = (c: Catalog) => Object.fromEntries(c.items.map((m) => [m.id, m]))

export function initialState(b: BootData): UiState {
  return {
    view: discoverFromUrl() ? 'discover' : 'installed',
    demo: !!b.demo,
    version: b.version,
    os: b.os,
    lang: b.lang,
    autoLang: b.autoLang,
    settings: b.settings,
    feed: b.feed || {},
    community: b.community || { version: 1, generatedAt: '', packs: [] },
    tips: b.tips || EMPTY_TIPS,
    registry: b.registry,
    paths: b.paths || { base: '', claudeDir: '', home: '' },
    catalog: b.catalog,
    byId: indexById(b.catalog),
    scan: b.state,
    jobs: b.jobs || [],
    hw: b.hw,
    usage: b.usage,
    usageError: false,
    usageDays: 30,
    progress: {},
    checkPanelHidden: false,
    filters: { installed: { status: 'all', type: 'all', q: '', tab: null, ai: 'all' }, discover: discoverFromUrl() || emptyFilter(), packs: { theme: 'all' } },
    destination: 'claude',
    drawer: null,
    modal: null,
    openJobs: new Set(),
    closedJobs: new Set(),
    preHelp: new Set(),
    details: {},
    web: [],
    webGuide: null,
    agentSources: {},
    hooks: null,
    hooksError: false,
    profiles: null,
    profilesError: false,
    rules: null,
    rulesError: false,
    overlap: null,
    overlapError: false,
    overlapReading: false,
    analyses: {},
    gitBackup: null,
    gitBackupError: false,
    pending: new Set(),
    toasts: [],
    update: b.update,
    account: b.account,
    needWindow: false,
    needSaved: false,
    nextRequest: null,
    nextProfile: null,
  }
}

/** Adds or removes a value from a set, returning a new set. */
export function toggled<T>(set: ReadonlySet<T>, v: T, on = !set.has(v)): ReadonlySet<T> {
  const next = new Set(set)
  if (on) next.add(v)
  else next.delete(v)
  return next
}
