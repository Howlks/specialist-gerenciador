// Textos do catálogo no idioma da janela e as cores de cada tipo.
import type { Catalog, CatalogItem, CatalogLabels, Pack } from '../../../shared/catalog'
import type { Lang } from '../../../shared/types'

type TextField = 'name' | 'sub' | 'what' | 'run' | 'note' | 'risco' | 'rede'
type PackField = 'name' | 'goal' | 'pitch' | 'risco'
type LabelGroup = Exclude<keyof CatalogLabels, 'prerequisitosInfo'>

export const KIND_COLOR: Record<string, string> = { plugin: '#2a5ec0', mod: '#c7570f', skill: '#2b7a4b', mcp: '#7344bd', app: '#86670e', cli: '#0e8281', lib: '#6d747c' }
export const kindColor = (k: string) => KIND_COLOR[k] || '#878d94'

/** Uso avançado (item ou pack): o aviso de risco aparece antes de instalar. */
export const isAdvanced = (x: { avancado?: unknown } | null | undefined): boolean => !!x && (x.avancado === 1 || x.avancado === true)

/** Packs de uso avançado que valem para o item: os marcados que o têm, quando ele não está em nenhum pack comum. */
export function advancedPacksOf(id: string, packs: readonly Pack[]): Pack[] {
  const com = packs.filter((p) => p.mods.includes(id))
  return com.length && com.every(isAdvanced) ? com : []
}

/**
 * Packs de uso avançado que o plano precisa avisar: os que valem para algum item ativo (item que só existe em packs
 * de uso avançado) e os marcados que vêm inteiros no plano, mesmo sem nenhum item exclusivo deles.
 */
export function advancedPacksForPlan(planned: readonly string[], active: readonly string[], packs: readonly Pack[]): Pack[] {
  const todos = new Set(planned)
  const ligados = new Set(active.flatMap((id) => advancedPacksOf(id, packs).map((p) => p.id)))
  return packs.filter((p) => ligados.has(p.id) || (isAdvanced(p) && p.mods.length > 0 && p.mods.every((id) => todos.has(id))))
}

/** Item de uso avançado, pela marca dele ou por só existir em packs de uso avançado. */
export const isAdvancedItem = (m: CatalogItem | null | undefined, packs: readonly Pack[]): boolean => !!m && (isAdvanced(m) || advancedPacksOf(m.id, packs).length > 0)

export function catalogText(cat: Catalog | null, lang: Lang) {
  const en = lang === 'en'
  const tx = (m: CatalogItem | null | undefined, f: TextField): string => (m ? (en && m.en?.[f]) || m[f] || '' : '')
  const ptx = (p: Pack, f: PackField): string => (en && p.en?.[f]) || p[f] || ''
  const lab = (group: LabelGroup, id: string): string => {
    const v = (en && cat?.en?.[group]?.[id]) || cat?.[group]?.[id]
    if (!v) return id
    return typeof v === 'string' ? v : v.nome || id
  }
  return {
    tx,
    ptx,
    lab,
    level: (l: string) => (en && cat?.en?.niveis?.[l]) || l,
    preInfo: (id: string) => (en && cat?.en?.prerequisitosInfo?.[id]) || cat?.prerequisitosInfo?.[id] || '',
    envShort: (x: string) => (en && cat?.en?.ambientes?.[x]?.curto) || cat?.ambientes?.[x]?.curto || x,
    powers: (m: CatalogItem): string[] => (en && m.en?.poderes) || m.poderes || [],
  }
}

export type CatalogText = ReturnType<typeof catalogText>

/** Nível de segurança: o revisado pela curadoria vale mais que o automático. */
export const securityLevel = (m: CatalogItem | null | undefined) => (m?.seg ? m.seg.revisado?.nivel || m.seg.nivel : null)

export const SECURITY_TONE = { ok: 'ok', atencao: 'stale', risco: 'dead' } as const

export const isNewItem = (m: CatalogItem, cat: Catalog | null) => (m.gh?.estrelas || 0) < (cat?.limiteEstrelas || 500)

export const siteUrl = (cat: Catalog | null) => cat?.site || 'https://specialistagent.com.br'
