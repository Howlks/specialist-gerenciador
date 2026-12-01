// Dados que passam entre o agente local e a janela do gerenciador.
import type { PlanNoticeKind } from '@specialist-agent/core/plan'
import type { PC as CorePC } from '@specialist-agent/core/types'
import type { Catalog, OS } from './catalog.ts'

export type { OS }
export type Lang = 'pt' | 'en'
export type Theme = 'auto' | 'light' | 'dark'

export interface Settings {
  lang: 'auto' | Lang
  theme: Theme
  base: string
  autoCheck: boolean
  /** Avisos do navegador quando uma tarefa termina com a janela em segundo plano. */
  notify: boolean
  /** Baixa e instala as versões novas do agente sozinho. */
  autoUpdate: boolean
  lastCheck: string | null
  /** A placa que a pessoa informou no Meu PC, por cima da detectada (como o --gpu e o --vram do terminal). */
  placa?: PlacaInformada | null
}

/** Marca (nvidia, amd, intel, apple ou none) e memória da placa em GB; o que faltar segue o detectado. */
export interface PlacaInformada {
  gpu?: string
  vram?: number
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
  /** A pessoa mandou ignorar esta versão: o aviso volta quando sair outra. */
  ignored?: string
}

/** A versão em uso guardada antes de uma atualização, para "Voltar versão". */
export interface PreviousVersion {
  key: string
  itemId: string | null
  name: string
  source: Source
  version: string | null
  commit: string | null
  npm: string | null
  /** Versões do pip dos pacotes do item. */
  pip?: Record<string, string>
  /** Repositório do GitHub (dono/nome), para as notas e a página das versões. */
  repo: string | null
  at: string
  /** Código SA- do plano de atualização em que ela foi guardada. */
  code: string
}

/** Como volta: git reset --keep, npm install -g pacote@versão, pip com as versões guardadas ou a página da versão. */
export type RollbackHow = 'git' | 'npm' | 'pip' | 'pagina'

export interface PreviousInfo extends PreviousVersion {
  how: RollbackHow
}

/** Novidades de uma atualização: notas da versão no GitHub ou o link de comparação dos commits. */
export interface Changelog {
  repo: string
  from: string | null
  to: string | null
  title: string | null
  /** Texto puro, curto. */
  notes: string | null
  url: string | null
  compare: string | null
  lang: Lang
}

export interface ScanState {
  entries: Entry[]
  statuses: Record<string, StatusInfo>
  scannedAt: string | null
  claudeCli: boolean | null
  checking: boolean
  lastCheck: string | null
  /** Versão anterior de cada coisa que dá para voltar. */
  previous?: Record<string, PreviousInfo>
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
  /** Com `unlessExists`: a pasta só é reaproveitada se for um clone deste endereço. */
  cloneOf?: string
  /** Limite do passo exec ou shell, em ms. Vale no lugar dos limites de sempre (15 min sem saída e 2 h no total). */
  timeout?: number
  refreshPath?: boolean
  skipped?: boolean
  state?: StepState
}

export type JobKind = 'install' | 'update' | 'enable' | 'disable' | 'remove' | 'rollback'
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

/** Um aviso do plano, montado pelo núcleo (planNotices); a janela escreve o texto no idioma dela. */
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
  /** GB livres no disco da pasta base (null = não deu para ler). */
  discoLivre?: number | null
  /** A última detecção não respondeu: o motivo. O resto é da última leitura que deu certo (ou vazio). */
  erro?: HwErro
}

/**
 * Por que a detecção não respondeu: `motivo` é a mensagem do que a thread lançou; `codigo`, o código com que a thread
 * saiu calada; `chamada`, só na janela, a chamada ao agente que falhou (sem agente, sem sessão ou erro do agente). Sem
 * nenhum dos três, o agente não mandou o resultado. A janela monta o texto no idioma dela.
 */
export interface HwErro {
  motivo?: string
  codigo?: number
  chamada?: 'sem-agente' | 'sem-sessao' | 'erro'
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

export interface Feed {
  versao?: number
  geradoEm?: string
  app?: { versao?: string; downloads?: Partial<Record<OS, string>> }
  afiliados?: { aviso?: string; avisoEn?: string; nuvem?: { nome?: string; url?: string } }
  apoio?: { githubSponsors?: string; temPix?: boolean }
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

/** O que o pedido quer: instalar (o plano) ou, com a confirmação na janela, remover, desligar, ligar, atualizar ou voltar versão. */
export type RequestAction = 'install' | 'remove' | 'disable' | 'enable' | 'update' | 'rollback'

export interface PlanRequest {
  ids: string[]
  from: RequestOrigin
  /** Sem ação, é instalar. */
  action?: RequestAction
}

export interface Progress {
  kind: 'check' | 'usage'
  done: number
  total: number
  label?: string
  /** A leitura do uso acabou sem resultado: a janela solta o botão e mostra o erro. */
  erro?: boolean
}

/**
 * Atualização do próprio agente: baixa a versão nova das Releases do GitHub, confere o sha256 e reinicia.
 * Rodando de fora da instalação (pelo npx ou do código), só avisa e mostra como atualizar.
 */
export interface AppUpdateState {
  /** latest = procurou e não há versão nova. */
  status: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'error'
  version: string | null
  percent: number | null
  /** Sem atualização automática: a pessoa atualiza pelo comando de instalação. */
  manual: boolean
  /** Por que não andou: a procura ou o download falhou, ou há tarefa na fila e a troca foi recusada. */
  falha?: 'procura' | 'download' | 'fila' | 'ruim' | null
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
  paths: Paths
  request: PlanRequest | null
  update: AppUpdateState
  account: AccountState
}

export type OpenTarget = { url: string } | { path: string } | { reveal: string }
