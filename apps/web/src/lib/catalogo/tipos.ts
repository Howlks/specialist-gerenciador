// Tipos do catálogo público (catalog/catalog.json), o mesmo arquivo que o CLI e o app usam.
import type { Previa, VideoCriador } from '@specialist-agent/core/midia'


export type Ambiente = 'chat' | 'ccweb' | 'ccpc' | 'app'
export type SistemaOperacional = 'win' | 'mac' | 'linux'

export interface Instalacao {
  t: 'cmd' | 'one' | 'open' | 'info' | 'pip' | 'repo' | 'skilldir'
  c?: string[]
  url?: string
  dir?: string
  all?: string[]
  msg?: string
  msgWin?: string
  msgMac?: string
  win?: string
  mac?: string
  pkgs?: string
  venv?: number | boolean
  pipLocal?: number | boolean
}

interface Requisito {
  from?: string
  v?: number
  r?: number
  ram?: number
  gpu?: 'any' | 'nvidia' | 'nv+apple'
  cpu?: number | boolean
  cpuFast?: number | boolean
}

/** Textos em inglês de um item ou pack. Vazio cai para o português. */
export interface TextosEn {
  name?: string
  sub?: string
  what?: string
  run?: string
  note?: string
  msg?: string
  msgWin?: string
  msgMac?: string
  poderes?: string[]
  goal?: string
  pitch?: string
  /** Uso avançado: o aviso de risco e o da rede. */
  risco?: string
  rede?: string
}

interface Github {
  estrelas: number
  contribuidores: number
  apoio: boolean
  licenca: string | null
  push: string | null
  criado: string | null
  arquivado: boolean
  /** Linguagem principal do repositório. */
  linguagem?: string | null
  /** Tamanho do repositório no GitHub, em KB. */
  tamanho?: number | null
}

export interface CheckSeg {
  id: string
  ok: boolean | null
}

export interface AchadoSeg {
  id: string
  nivel: string
  arquivo?: string
}

export interface RevisaoSeg {
  nivel: string
  nota?: string
  notaEn?: string
}

interface Seg {
  nivel?: string
  verificadoEm?: string | null
  commit?: string
  checks?: CheckSeg[]
  achados?: AchadoSeg[]
  revisado?: RevisaoSeg | null
}

export interface Item {
  id: string
  name: string
  repo: string
  kind: string
  official?: number | boolean
  house?: number | boolean
  cats: string[]
  env: Ambiente[]
  chat?: string
  sub: string
  what: string
  poderes?: string[]
  lvl: string
  req: Requisito
  ctx?: number
  need: string[]
  i: Instalacao
  run?: string
  note?: string
  /** Vídeos de criadores (YouTube ou Instagram), carregados só depois do clique. */
  videos?: VideoCriador[]
  /** O mesmo pedido sem e com o item. */
  previa?: Previa
  en?: TextosEn
  /** Uso avançado: mostra o aviso "risco" (e "rede", quando o item abre uma porta na rede) antes de instalar. */
  avancado?: number | boolean
  risco?: string
  rede?: string
  deps: string[]
  models?: number
  os: Record<SistemaOperacional, number>
  gh: Github
  seg?: Seg
  /** Campos dos filtros que o catálogo informa além do que dá para deduzir. */
  usos?: string[]
  alvos?: string[]
  acesso?: string
  offline?: number | boolean
  /** Espaço livre em disco que ele pede, em GB (com os modelos). */
  disco?: number
}

export interface Pack {
  id: string
  name: string
  goal: string
  tema: string
  pitch?: string
  house?: number | boolean
  mods: string[]
  videos?: VideoCriador[]
  /** O mesmo pedido sem e com o pack. */
  previa?: Previa
  /** Pack de uso avançado: mostra o aviso "risco" antes de instalar. */
  avancado?: number | boolean
  risco?: string
  en?: TextosEn
}

interface InfoAmbiente {
  nome: string
  curto: string
  desc: string
}

interface BlocoEn {
  categorias?: Record<string, string>
  tipos?: Record<string, string>
  ambientes?: Record<string, Partial<InfoAmbiente>>
  prerequisitos?: Record<string, string>
  prerequisitosInfo?: Record<string, string>
  temas?: Record<string, string>
  niveis?: Record<string, string>
}

export interface CatalogoPublico {
  nome: string
  site: string | null
  versao: number
  atualizadoEm: string
  limiteEstrelas: number
  categorias: Record<string, string>
  tipos: Record<string, string>
  ambientes: Record<Ambiente, InfoAmbiente>
  prerequisitos: Record<string, string>
  prerequisitosInfo: Record<string, string>
  temas: Record<string, string>
  en: BlocoEn
  itens: Item[]
  pacotes: Pack[]
}
