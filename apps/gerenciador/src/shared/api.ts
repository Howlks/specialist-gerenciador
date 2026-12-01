// O contrato entre a janela do gerenciador e o agente local.
// Cada função vira POST /api/chamar/<nome> (corpo: a lista de argumentos); cada evento chega por GET /api/eventos (SSE).
import type { Catalog } from './catalog.ts'
import type {
  AccountState,
  AppUpdateState,
  BootData,
  Changelog,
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
} from './types.ts'

export interface SaCalls {
  boot(): Promise<BootData>
  scan(): Promise<ScanState>
  check(): Promise<ScanState>
  plan(ids: string[]): Promise<Plan>
  /** liAvisos: a marca da caixa "li os avisos" do plano; sem ela, plano de uso avançado falha com `avisos`. */
  install(ids: string[], liAvisos?: boolean): Promise<Job | null>
  update(keys: string[]): Promise<Job | null>
  toggle(key: string, on: boolean): Promise<Job | null>
  remove(key: string): Promise<Job | null>
  /** Volta para a versão guardada antes da última atualização. */
  rollback(key: string): Promise<Job | null>
  /** Ignora a versão (ou, com null, volta a avisar). */
  ignoreVersion(key: string, version: string | null): Promise<ScanState>
  /** Novidades da atualização: notas da versão ou link de comparação. */
  changelog(key: string): Promise<Changelog | null>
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
  /** A janela voltou ao foco: o agente sincroniza se a última sincronização tem mais de 2 minutos. */
  accountFocus(): Promise<AccountState>
  accountErase(): Promise<AccountState>
  accountDismiss(itemId: string): Promise<AccountState>
}

export interface SaEvents {
  state: ScanState
  job: Job
  /** A lista inteira de tarefas, quando tarefas saem dela ("Limpar"): todas as janelas trocam a que têm. */
  jobs: Job[]
  progress: Progress
  hw: Hardware | null
  usage: UsageByDays | null
  /** null: o pedido pendente saiu (confirmado ou descartado). */
  request: PlanRequest | null
  catalog: Catalog
  feed: Feed
  update: AppUpdateState
  account: AccountState
}

export type SaEvent = keyof SaEvents

export interface SaApi extends SaCalls {
  on<E extends SaEvent>(event: E, fn: (data: SaEvents[E]) => void): () => void
  /** Janela sem a chave: pede ao agente para abrir outra pelo caminho de entrada, onde dá para confirmar. */
  pedirJanela?(): Promise<void>
}

// Um nome a mais ou a menos aqui é erro de compilação.
const CALL_NAMES: Record<keyof SaCalls, true> = {
  boot: true, scan: true, check: true, plan: true, install: true, update: true, toggle: true, remove: true, rollback: true, ignoreVersion: true, changelog: true, cancel: true,
  answer: true, clearJobs: true, usage: true, hw: true, details: true, settings: true, mark: true, open: true, copy: true,
  pickFolder: true, decode: true, dismissRequest: true, webList: true, webExport: true, webForget: true,
  updateCheck: true, updateDownload: true, updateInstall: true,
  accountLogin: true, accountCancel: true, accountLogout: true, accountSync: true, accountFocus: true, accountErase: true, accountDismiss: true,
}
export const CALLS = Object.keys(CALL_NAMES) as (keyof SaCalls)[]

export const EVENTS = ['state', 'job', 'jobs', 'progress', 'hw', 'usage', 'request', 'catalog', 'feed', 'update', 'account'] as const satisfies readonly SaEvent[]

