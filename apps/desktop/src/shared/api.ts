// A ponte entre a janela e o app: o preload expõe exatamente isto em window.sa.
// Cada função vira um canal "sa:<nome>" (ipcMain.handle); cada evento chega por "sa:<evento>".
import type { Catalog } from './catalog'
import type {
  AccountState,
  AppUpdateState,
  BootData,
  Feed,
  Hardware,
  Job,
  OpenTarget,
  Plan,
  PlanRequest,
  Progress,
  Registry,
  ScanState,
  Settings,
  SettingsResult,
  UsageByDays,
  WebExportResult,
  WebRecord,
} from './types'

export interface SaCalls {
  boot(): Promise<BootData>
  scan(): Promise<ScanState>
  check(): Promise<ScanState>
  plan(ids: string[]): Promise<Plan>
  install(ids: string[]): Promise<Job>
  update(keys: string[]): Promise<Job | null>
  toggle(key: string, on: boolean): Promise<Job | null>
  remove(key: string): Promise<Job | null>
  cancel(id: string): Promise<boolean>
  answer(id: string, value: string | null): Promise<boolean>
  clearJobs(): Promise<Job[]>
  usage(refresh: boolean): Promise<UsageByDays | null>
  hw(refresh: boolean): Promise<Hardware | null>
  details(key: string): Promise<{ tokens: number | null; text?: string } | null>
  settings(patch: Partial<Settings>): Promise<SettingsResult>
  mark(id: string, on: boolean): Promise<Registry | null>
  open(target: OpenTarget): Promise<boolean>
  copy(text: string): Promise<boolean>
  pickFolder(): Promise<string | null>
  decode(code: string): Promise<string[] | null>
  dismissRequest(): Promise<null>
  webList(): Promise<WebRecord[]>
  webExport(key: string): Promise<WebExportResult>
  webForget(key: string): Promise<WebRecord[]>
  updateCheck(): Promise<AppUpdateState>
  updateDownload(): Promise<AppUpdateState>
  updateInstall(): Promise<boolean>
  accountLogin(): Promise<AccountState>
  accountCancel(): Promise<AccountState>
  accountLogout(): Promise<AccountState>
  accountSync(): Promise<AccountState>
  accountErase(): Promise<AccountState>
  accountDismiss(itemId: string): Promise<AccountState>
}

export interface SaEvents {
  state: ScanState
  job: Job
  progress: Progress
  hw: Hardware | null
  usage: UsageByDays | null
  request: PlanRequest
  catalog: Catalog
  feed: Feed
  update: AppUpdateState
  account: AccountState
}

export type SaEvent = keyof SaEvents

export interface SaApi extends SaCalls {
  on<E extends SaEvent>(event: E, fn: (data: SaEvents[E]) => void): () => void
}

// Um nome a mais ou a menos aqui é erro de compilação.
const CALL_NAMES: Record<keyof SaCalls, true> = {
  boot: true, scan: true, check: true, plan: true, install: true, update: true, toggle: true, remove: true, cancel: true,
  answer: true, clearJobs: true, usage: true, hw: true, details: true, settings: true, mark: true, open: true, copy: true,
  pickFolder: true, decode: true, dismissRequest: true, webList: true, webExport: true, webForget: true,
  updateCheck: true, updateDownload: true, updateInstall: true,
  accountLogin: true, accountCancel: true, accountLogout: true, accountSync: true, accountErase: true, accountDismiss: true,
}
export const CALLS = Object.keys(CALL_NAMES) as (keyof SaCalls)[]

export const EVENTS = ['state', 'job', 'progress', 'hw', 'usage', 'request', 'catalog', 'feed', 'update', 'account'] as const satisfies readonly SaEvent[]

export const channel = (name: keyof SaCalls | SaEvent) => `sa:${name}`
