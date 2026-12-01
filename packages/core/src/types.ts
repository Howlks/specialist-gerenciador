// Tipos do catálogo público (catalog/catalog.json), o mesmo que o site, o app e o terminal leem.

export type OS = 'win' | 'mac' | 'linux'

export type InstallType = 'cmd' | 'one' | 'open' | 'info' | 'pip' | 'repo' | 'skilldir'

/** Como instalar um item. Os campos usados dependem de `t` (a validação confere). */
export interface InstallSpec {
  t: InstallType
  /** cmd: comandos na ordem */
  c?: string[]
  /** one/open: comando ou página para Windows e para Mac/Linux */
  win?: string
  mac?: string
  /** open/info/repo: mensagem para a pessoa */
  msg?: string
  msgWin?: string
  msgMac?: string
  /** pip/repo/skilldir: pasta de destino */
  dir?: string
  /** pip: pacotes */
  pkgs?: string
  /** repo/skilldir: repositório https */
  url?: string
  /** repo: comandos depois de clonar */
  all?: string[]
  venv?: boolean
  pipLocal?: boolean
}

/** Do que o programa precisa para rodar bem. */
export interface Requirements {
  /** memória de vídeo mínima (GB) */
  v?: number
  /** memória de vídeo recomendada (GB) */
  r?: number
  /** RAM recomendada (GB) */
  ram?: number
  gpu?: 'any' | 'nvidia' | 'nv+apple'
  /** roda no processador quando não há placa */
  cpu?: boolean
  /** e roda bem no processador */
  cpuFast?: boolean
  /** a exigência é a de outro item */
  from?: string
}

export interface GitHubInfo {
  estrelas: number
  contribuidores: number
  apoio: boolean
  licenca: string | null
  push: string | null
  criado: string | null
  arquivado: boolean
  [campo: string]: unknown
}

export interface CatalogItem {
  id: string
  name: string
  repo: string
  kind: string
  env: string[]
  sub?: string
  what?: string
  note?: string
  run?: string
  models?: unknown
  os: Record<OS, number | boolean>
  deps: string[]
  need: string[]
  cats: string[]
  req: Requirements
  gh: GitHubInfo
  i: InstallSpec
  /** Uso avançado: mostra o aviso de risco antes de instalar (veja AdvancedFields). */
  avancado?: number | boolean
  risco?: string
  rede?: string
  [campo: string]: unknown
}

/**
 * Uso avançado, para itens e packs: "avancado" liga o aviso, "risco" diz o perigo e como se proteger,
 * "rede" (só itens) avisa que o programa abre uma porta na rede e como fechar. Os textos em inglês ficam em "en".
 */
export interface AdvancedFields {
  avancado?: number | boolean
  risco?: string
  rede?: string
  en?: { risco?: string; rede?: string; [campo: string]: unknown }
}

export interface Pack {
  id: string
  name: string
  mods: string[]
  tema?: string
  avancado?: number | boolean
  risco?: string
  [campo: string]: unknown
}

export interface Ambiente {
  curto?: string
  nome?: string
  [campo: string]: unknown
}

export interface Catalog {
  versao: number
  atualizadoEm?: string
  site?: string
  limiteEstrelas: number
  categorias: Record<string, string>
  tipos: Record<string, string>
  ambientes: Record<string, Ambiente>
  prerequisitos: Record<string, string>
  temas?: Record<string, unknown>
  itens: CatalogItem[]
  pacotes: Pack[]
  [campo: string]: unknown
}

export interface CatalogIndex {
  byId: Record<string, CatalogItem>
  packById: Record<string, Pack>
}

/** Um passo do plano de instalação. */
export type Step =
  | { type: 'shell'; cmd: string; cwd?: string; lenient?: boolean; label?: string }
  /** `unlessExists`: pula o passo se a pasta existe; com `cloneOf`, só se ela for um clone desse endereço (senão o passo falha). */
  | { type: 'exec'; file: string; args: string[]; cwd?: string; unlessExists?: string; cloneOf?: string; label?: string }
  | { type: 'open'; url: string; label?: string; auto?: boolean }
  | { type: 'msg'; text: string; label?: string; manual?: boolean }
  | { type: 'mkdir'; path: string; label?: string }

/** O computador, como o terminal e o app detectam (ou a pessoa informa). */
export interface PC {
  os?: OS
  /** nvidia, amd, intel, apple, none ou vazio (não sei) */
  brand: string
  vram: number | null
  ram: number | null
  name?: string
  source?: string
  approx?: boolean
  note?: string
}

export type VerdictKind = 'ok' | 'slow' | 'no' | 'none' | 'addon'

export interface Verdict {
  k: VerdictKind
  t: string
  d: string
}
