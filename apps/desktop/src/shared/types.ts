// Dados que passam entre o processo principal e a janela.
import type { PC as CorePC } from '@specialist-agent/core/types'
import type { Catalog, OS } from './catalog'

export type { OS }
export type Lang = 'pt' | 'en'
export type Theme = 'auto' | 'light' | 'dark'

export interface Settings {
  lang: 'auto' | Lang
  theme: Theme
  base: string
  autoCheck: boolean
  bridge: boolean
  notify: boolean
  /** Baixa e instala as versões novas do app sozinho. */
  autoUpdate: boolean
  lastCheck: string | null
}

export type Source = 'plugin' | 'skill' | 'mcp' | 'folder' | 'program' | 'manual'

export interface Inventory {
  skills: string[]
  commands: string[]
  agents: string[]
  mcp: string[]
}

/** Uma coisa instalada no computador, como o scanner enxerga. */
export interface Entry {
  key: string
  source: Source
  id: string
  name: string
  itemId: string | null
  kind: string
  enabled: boolean | null
  can: { toggle: boolean; update: boolean; remove: boolean; open: boolean }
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
  transport?: string
  alwaysLatest?: boolean
  venv?: boolean
  npm?: string
  command?: string
  marked?: boolean
}

export type ItemStatus = 'atualizado' | 'atualizar' | 'descontinuado' | 'parado' | 'desconhecido'

export interface StatusInfo {
  status: ItemStatus
  latest?: string
  reason?: string
  since?: string
  checkedAt?: string
}

export interface ScanState {
  entries: Entry[]
  statuses: Record<string, StatusInfo>
  scannedAt: string | null
  claudeCli: boolean | null
  checking: boolean
  lastCheck: string | null
}

export type StepKind = 'header' | 'mkdir' | 'exec' | 'shell' | 'copy' | 'open' | 'note' | 'fn'
export type StepState = 'queued' | 'running' | 'ok' | 'error' | 'manual' | 'skipped' | 'canceled'

/** Um passo de tarefa, sem a função que roda (essa fica no processo principal). */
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
  refreshPath?: boolean
  skipped?: boolean
  state?: StepState
}

export type JobKind = 'install' | 'update' | 'enable' | 'disable' | 'remove'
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

export interface PlanItem {
  id: string
  name: string
  status: 'install' | 'manual' | 'skip'
  reason: string | null
  why: string | null
}

export interface Plan {
  steps: JobStep[]
  items: PlanItem[]
  prereqs: { id: string; label: string; found: boolean | null }[]
  torch: string
  base: string
}

/** O computador como a detecção do core devolve. */
export interface PC extends CorePC {
  os: OS
  name: string
  source: string
}

export interface Hardware {
  pc: PC | null
  prereqs: Record<string, boolean | null>
}

export interface UsageTotals {
  days: number
  from: string
  count: Record<string, number>
  last: Record<string, string>
  perDay: Record<string, number>
  updatedAt: string | null
  files: number
}

/** Totais de uso por janela de dias (7, 30 e 90). */
export type UsageByDays = Record<number, UsageTotals>

export interface Sponsor {
  nome: string
  url: string
  texto?: string
  textoEn?: string
  ate?: string | null
}

export interface Feed {
  versao?: number
  geradoEm?: string
  app?: { versao?: string; downloads?: Partial<Record<OS, string>> }
  patrocinios?: Sponsor[]
  afiliados?: { aviso?: string; avisoEn?: string; nuvem?: { nome?: string; url?: string } }
  pro?: { nome?: string; proUrl?: string; proPreco?: string }
  apoio?: { githubSponsors?: string; temPix?: boolean }
  anuncieEmail?: string
  cursos?: boolean
}

export interface Registry {
  versao: number
  items: Record<string, { at: string; via: string }>
}

export interface WebFile {
  name: string
  file: string
  size: number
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
  | { ok: false; code: 'sem-item' | 'sem-skill' | 'grande'; name?: string }

export interface Paths {
  base: string
  claudeDir: string
  home: string
}

export type RequestOrigin = 'site' | 'link' | 'app'

export interface PlanRequest {
  ids: string[]
  from: RequestOrigin
}

export interface Progress {
  kind: 'check' | 'usage'
  done: number
  total: number
  label?: string
}

/**
 * Atualização do próprio app. No Windows e no Linux (AppImage) baixa sozinha e pede para reiniciar;
 * no Mac só avisa e abre o download do .dmg.
 */
export interface AppUpdateState {
  /** latest = procurou e não há versão nova. */
  status: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error'
  version: string | null
  percent: number | null
  /** No Mac a pessoa baixa o .dmg pelo navegador. */
  manual: boolean
  /** Instalado pela Microsoft Store: a loja cuida das atualizações. */
  store: boolean
}

export type AccountErrorCode = 'sem-login' | 'cancelado' | 'tempo' | 'negado' | 'rede' | 'google' | 'config'

export interface AccountUser {
  nome: string
  email: string
  foto?: string
}

/** Conta Google e sincronização com o Drive. Os tokens nunca chegam à janela. */
export interface AccountState {
  /** Sem client ID ou segredo no build, a conta fica escondida. */
  configured: boolean
  user: AccountUser | null
  busy: 'login' | 'sync' | 'erase' | 'logout' | null
  lastSync: string | null
  error: AccountErrorCode | null
  /** Itens escolhidos no site que ainda não estão neste computador. */
  chosen: string[]
}

export interface SettingsResult {
  settings: Settings
  lang: Lang
  bridgePort: number | null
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
  registry: Registry
  state: ScanState
  hw: Hardware | null
  usage: UsageByDays | null
  jobs: Job[]
  bridgePort: number | null
  paths: Paths
  request: PlanRequest | null
  update: AppUpdateState
  account: AccountState
}

export type OpenTarget = { url: string } | { path: string } | { reveal: string }
