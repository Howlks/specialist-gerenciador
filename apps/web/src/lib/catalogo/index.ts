// Acesso ao catálogo público. O arquivo é gerado por scripts/dados.mjs e entra no site na hora do build.
import dados from '../../../../../catalog/catalog.json'
import type { Ambiente, CatalogoPublico, Item, Pack, SistemaOperacional } from './tipos'

export type * from './tipos'

export const CATALOGO = dados as unknown as CatalogoPublico
export const ITENS: readonly Item[] = CATALOGO.itens
export const PACKS: readonly Pack[] = CATALOGO.pacotes
/** Projetos com menos estrelas que isso aparecem como "novos" e ficam escondidos por padrão. */
export const LIMITE_ESTRELAS = CATALOGO.limiteEstrelas || 500

const porId = new Map(ITENS.map((m) => [m.id, m]))
export const itemPorId = (id: string): Item | undefined => porId.get(id)
export const existeItem = (id: unknown): id is string => typeof id === 'string' && porId.has(id)
export const packPorId = (id: string): Pack | undefined => PACKS.find((p) => p.id === id)

export const ORDEM_AMBIENTES: readonly Ambiente[] = ['chat', 'ccweb', 'ccpc', 'app']
export const TRES_CLAUDES: readonly Ambiente[] = ['chat', 'ccweb', 'ccpc']
export const SISTEMAS: readonly SistemaOperacional[] = ['win', 'mac', 'linux']

export const COR_AMBIENTE: Record<Ambiente, string> = {
  chat: 'var(--e-chat)',
  ccweb: 'var(--e-ccweb)',
  ccpc: 'var(--e-ccpc)',
  app: 'var(--e-app)',
}
const COR_TEMA: Record<string, string> = {
  terminal: 'var(--e-ccpc)',
  jogos: 'var(--e-chat)',
  design: 'var(--copper)',
  midia: 'var(--e-app)',
  dev: 'var(--e-ccweb)',
  local: 'var(--ok)',
  reversa: 'var(--t-rev)',
}
export const corTema = (tema: string) => COR_TEMA[tema] || 'var(--faint)'
export const corItem = (m: Item) => COR_AMBIENTE[m.env.includes('app') ? 'app' : m.env.includes('ccpc') ? 'ccpc' : m.env[0]]

/** Temas que têm pelo menos um pack, na ordem do catálogo. */
export const TEMAS: readonly string[] = Object.keys(CATALOGO.temas).filter((k) => PACKS.some((p) => p.tema === k))

/** Uso avançado (item ou pack): o aviso de risco aparece antes de instalar. */
export const ehAvancado = (x: Pick<Item, 'avancado'> | Pick<Pack, 'avancado'> | undefined): boolean => !!x && (x.avancado === 1 || x.avancado === true)

/** Packs de uso avançado que valem para o item: os marcados que o têm, quando ele não está em nenhum pack comum. */
export function packsAvancadosDo(id: string): Pack[] {
  const com = PACKS.filter((p) => p.mods.includes(id))
  return com.length && com.every(ehAvancado) ? com : []
}

/** Item de uso avançado, pela marca dele ou por só existir em packs de uso avançado. */
export const itemAvancado = (m: Item | undefined): boolean => !!m && (ehAvancado(m) || packsAvancadosDo(m.id).length > 0)

export const totalEstrelas = () => ITENS.reduce((n, m) => n + (m.gh.estrelas || 0), 0)
