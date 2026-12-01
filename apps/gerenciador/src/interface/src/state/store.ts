// Estado da janela num lugar só. Os componentes leem pedaços com useUi() e só redesenham quando o pedaço muda.
import { deParams, filtroVazio, type Filtro } from '@specialist-agent/core/filtros'
import type { Catalog, CatalogItem } from '../../../shared/catalog'
import type {
  AccountState,
  AppUpdateState,
  BootData,
  Feed,
  Hardware,
  Job,
  Lang,
  OS,
  Paths,
  Plan,
  Progress,
  Registry,
  PlanRequest,
  RequestOrigin,
  ScanState,
  Settings,
  UsageByDays,
  WebFile,
  WebRecord,
} from '../../../shared/types'

export type View = 'installed' | 'web' | 'discover' | 'packs' | 'usage' | 'activity' | 'pc' | 'settings'

// pedido: o modal mostra o pedido pendente do agente (veio no boot ou no evento); fechar o modal descarta esse pedido.
// pedido false: o modal veio de um pedido que outro substituiu (fechar não descarta nada); sem a marca, veio da URL ou de um clique.
type Modal =
  | { type: 'plan'; ids: string[]; from: RequestOrigin; plan: Plan | null; pedido?: boolean }
  | { type: 'web'; files: WebFile[]; folder: string }
  | { type: 'remove'; key: string }
  | { type: 'rollback'; key: string; pedido?: boolean }
  | { type: 'bulk'; action: 'remove' | 'disable' | 'enable' | 'update'; ids: string[]; from: RequestOrigin; pedido?: boolean }
  | { type: 'erase' }

type DrawerTarget = { key: string } | { id: string }

interface Toast {
  id: number
  text: string
}

export interface Filters {
  installed: { status: 'all' | 'up' | 'off' | 'dead' | 'stale'; type: string; q: string }
  /** Descobrir: o mesmo filtro do site (grupos, faixas, busca e ordem), guardado no # da janela. */
  discover: Filtro
  packs: { tema: string }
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
  registry: Registry
  paths: Paths
  catalog: Catalog
  byId: Record<string, CatalogItem>
  scan: ScanState
  jobs: Job[]
  hw: Hardware | null
  usage: UsageByDays | null
  /** A última leitura do uso não respondeu (a tela sai do "lendo" e mostra o erro). */
  usageErro: boolean
  usageDays: 7 | 30 | 90
  progress: Partial<Record<Progress['kind'], Progress | null>>
  filters: Filters
  drawer: DrawerTarget | null
  modal: Modal | null
  /** Tarefas que a pessoa abriu ou fechou na Fila. */
  openJobs: ReadonlySet<string>
  closedJobs: ReadonlySet<string>
  /** Ferramentas do Meu PC com a explicação aberta. */
  preHelp: ReadonlySet<string>
  /** Custo em tokens de cada item (null = carregando). */
  details: Readonly<Record<string, { tokens: number | null } | null>>
  web: WebRecord[]
  /** Itens que acabaram de ser ligados ou desligados, antes da tarefa chegar. */
  pending: ReadonlySet<string>
  toasts: Toast[]
  update: AppUpdateState
  account: AccountState
  /** Esta janela não tem a chave para confirmar mudanças (não veio pelo atalho nem pelo terminal). */
  needWindow: boolean
  /** O agente guardou de verdade o pedido que a janela sem chave fez (só então a janela diz que ele ficou guardado). */
  needSaved: boolean
  /** Pedido pendente que chegou com um modal aberto: abre quando o modal fechar. */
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

/** #descobrir?tipo=skill&so=win abre o Descobrir com esse filtro (o link pode ser guardado e aberto de novo). */
export const HASH_DESCOBRIR = '#descobrir'
export function descobrirNoEndereco(hash = typeof location === 'undefined' ? '' : location.hash): Filtro | null {
  if (!hash.startsWith(HASH_DESCOBRIR)) return null
  return deParams(new URLSearchParams(hash.slice(HASH_DESCOBRIR.length).replace(/^[?]/, '')))
}

export const indexById = (c: Catalog) => Object.fromEntries(c.itens.map((m) => [m.id, m]))

export function initialState(b: BootData): UiState {
  return {
    view: descobrirNoEndereco() ? 'discover' : 'installed',
    demo: !!b.demo,
    version: b.version,
    os: b.os,
    lang: b.lang,
    autoLang: b.autoLang,
    settings: b.settings,
    feed: b.feed || {},
    registry: b.registry,
    paths: b.paths || { base: '', claudeDir: '', home: '' },
    catalog: b.catalog,
    byId: indexById(b.catalog),
    scan: b.state,
    jobs: b.jobs || [],
    hw: b.hw,
    usage: b.usage,
    usageErro: false,
    usageDays: 30,
    progress: {},
    filters: { installed: { status: 'all', type: 'all', q: '' }, discover: descobrirNoEndereco() || filtroVazio(), packs: { tema: 'all' } },
    drawer: null,
    modal: null,
    openJobs: new Set(),
    closedJobs: new Set(),
    preHelp: new Set(),
    details: {},
    web: [],
    pending: new Set(),
    toasts: [],
    update: b.update,
    account: b.account,
    needWindow: false,
    needSaved: false,
    nextRequest: null,
  }
}

/** Liga ou tira um valor de um conjunto, devolvendo um conjunto novo. */
export function toggled<T>(set: ReadonlySet<T>, v: T, on = !set.has(v)): ReadonlySet<T> {
  const next = new Set(set)
  if (on) next.add(v)
  else next.delete(v)
  return next
}
