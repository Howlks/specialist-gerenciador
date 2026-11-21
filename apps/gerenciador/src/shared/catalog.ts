// O catálogo (catalog/catalog.json) com os campos que a janela do app mostra.
// A base vem do @specialist-agent/core; aqui entram textos em inglês, segurança, poderes e vídeo.
import type {
  Ambiente as CoreAmbiente,
  Catalog as CoreCatalog,
  CatalogItem as CoreItem,
  InstallSpec,
  OS,
  Pack as CorePack,
  Requirements,
} from '@specialist-agent/core/types'

export type { InstallSpec, OS, Requirements }

export type SecurityLevel = 'ok' | 'atencao' | 'risco'

export interface Security {
  nivel: SecurityLevel
  verificadoEm?: string
  checks: { id: string; ok: boolean | null }[]
  achados: { id: string; nivel: 'info' | 'atencao' | 'risco'; arquivo?: string }[]
  revisado?: { nivel?: SecurityLevel; nota?: string; notaEn?: string }
  commit?: string
}

export interface ItemEnglish {
  name?: string
  sub?: string
  what?: string
  run?: string
  note?: string
  poderes?: string[]
  msg?: string
  msgWin?: string
  msgMac?: string
  risco?: string
  rede?: string
}

export interface CatalogItem extends CoreItem {
  sub: string
  what: string
  lvl: string
  official?: number | boolean
  /** De 2 a 4 frases curtas sobre o que o item faz. */
  poderes?: string[]
  video?: string
  en?: ItemEnglish
  seg?: Security
  detect?: { skills?: string[]; cmd?: string[]; paths?: Partial<Record<OS, string[]>> }
}

export interface Pack extends CorePack {
  goal: string
  tema: string
  pitch?: string
  en?: { name?: string; goal?: string; pitch?: string; risco?: string }
}

export interface Ambiente extends CoreAmbiente {
  nome: string
  curto: string
}

export interface CatalogLabels {
  categorias: Record<string, string>
  tipos: Record<string, string>
  ambientes: Record<string, Ambiente>
  prerequisitos: Record<string, string>
  prerequisitosInfo: Record<string, string>
  temas: Record<string, string>
}

export interface Catalog extends CoreCatalog {
  categorias: Record<string, string>
  tipos: Record<string, string>
  ambientes: Record<string, Ambiente>
  prerequisitos: Record<string, string>
  prerequisitosInfo: Record<string, string>
  temas: Record<string, string>
  nome: string
  site: string
  atualizadoEm: string
  en: Partial<CatalogLabels> & { niveis?: Record<string, string> }
  itens: CatalogItem[]
  pacotes: Pack[]
}
