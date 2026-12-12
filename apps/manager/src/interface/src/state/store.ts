// Window state in a single place. The components read slices with useUi() and only redraw when the slice changes.
import { EMPTY_TIPS } from '@specialist-agent/core/community-tips'
import { fromParams, emptyFilter, type Filter } from '@specialist-agent/core/filters'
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
  StashedView,
  PermissionView,
  Job,
  Lang,
  OS,
  Paths,
  Plan,
  Progress,
  Registry,
  RestoreResult,
  PlanRequest,
  RequestOrigin,
  ScanState,
  SecurityReport,
  Settings,
  UsageByDays,
  WebFile,
  WebRecord,
} from '../../../shared/types'

export type View = 'installed' | 'web' | 'discover' | 'packs' | 'create' | 'usage' | 'activity' | 'pc' | 'settings'

// request: the modal shows the pending request of the agent (came at boot or in the event); closing the modal discards that request.
// request false: the modal came from a request that another one replaced (closing discards nothing); without the mark, it came from the URL or from a click.
// source: it came in this window's address; the confirming call sends it for the log (log.md R11).
type Modal =
  | { type: 'plan'; ids: string[]; from: RequestOrigin; plan: Plan | null; request?: boolean; source?: UrlSource }
  | { type: 'web'; files: WebSendFile[]; folder: string; copied: boolean }
  | { type: 'remove'; key: string }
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
  // copies null: still listing; plan: the copy picked and what would come in; busy: a plan or a restore is running.
  | { type: 'restore'; copies: BackupCopy[] | null; plan?: Extract<RestoreResult, { ok: true }>; busy?: boolean; error?: BackupErrorCode }

type DrawerTarget = { key: string } | { id: string }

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

export const indexById = (c: Catalog) => Object.fromEntries(c.itens.map((m) => [m.id, m]))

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
    pending: new Set(),
    toasts: [],
    update: b.update,
    account: b.account,
    needWindow: false,
    needSaved: false,
    nextRequest: null,
  }
}

/** Adds or removes a value from a set, returning a new set. */
export function toggled<T>(set: ReadonlySet<T>, v: T, on = !set.has(v)): ReadonlySet<T> {
  const next = new Set(set)
  if (on) next.add(v)
  else next.delete(v)
  return next
}
