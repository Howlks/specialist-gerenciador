// Filtros e ordem do Explorar.
import { LIMITE_ESTRELAS, CATALOGO, type Item } from '@/lib/catalogo'
import { diasDesde, semAcento } from '@/lib/formato'
import type { Tradutor } from '@/lib/i18n/traduzir'

export interface Filtros {
  q: string
  env: string[]
  kind: string[]
  cats: string[]
  stars: number
  contrib: number
  funding: boolean
  recent: boolean
  perm: boolean
  fits: boolean
  novos: boolean
  sort: Ordem
}

export type Ordem = 'stars' | 'contrib' | 'updated' | 'newest' | 'name'
export const ORDENS: readonly Ordem[] = ['stars', 'contrib', 'updated', 'newest', 'name']
export const PASSOS_ESTRELAS = [0, 500, 1000, 5000, 10000, 25000, 50000, 100000] as const
export const PASSOS_CONTRIB = [0, 5, 20, 50, 100, 300] as const
export const MARCAS_FILTRO = ['fits', 'funding', 'recent', 'perm', 'novos'] as const

export const FILTROS_PADRAO: Filtros = {
  q: '', env: [], kind: [], cats: [], stars: 0, contrib: 0,
  funding: false, recent: false, perm: false, fits: false, novos: false, sort: 'stars',
}

/** Filtros salvos de antes: só o que tem o tipo certo; a busca nunca fica salva. */
export function limparFiltros(bruto: Record<string, unknown> | null): Filtros {
  const f: Filtros = { ...FILTROS_PADRAO, env: [], kind: [], cats: [] }
  if (!bruto) return f
  const alvo = f as unknown as Record<string, unknown>
  for (const k of Object.keys(FILTROS_PADRAO) as (keyof Filtros)[]) {
    const v = bruto[k]
    const padrao = FILTROS_PADRAO[k]
    if (k === 'q' || v === undefined) continue
    if (Array.isArray(padrao)) alvo[k] = Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
    else if (typeof v === typeof padrao) alvo[k] = v
  }
  if (!ORDENS.includes(f.sort)) f.sort = 'stars'
  f.stars = Math.min(PASSOS_ESTRELAS.length - 1, Math.max(0, Math.round(f.stars)))
  f.contrib = Math.min(PASSOS_CONTRIB.length - 1, Math.max(0, Math.round(f.contrib)))
  return f
}

export const filtrosAtivos = (f: Filtros) =>
  f.env.length + f.kind.length + f.cats.length + (f.stars ? 1 : 0) + (f.contrib ? 1 : 0) + MARCAS_FILTRO.filter((k) => f[k]).length

export type Licenca = { t: string; k: 'perm' | 'copy' | 'none'; d: string }

export function licenca(l: string | null, T: Tradutor): Licenca {
  if (l === 'MIT' || l === 'Apache-2.0') return { t: l, k: 'perm', d: T.t('lic.perm') }
  if (/GPL/.test(l || '')) return { t: String(l), k: 'copy', d: T.t('lic.copy') }
  return { t: T.t('lic.noneT'), k: 'none', d: T.t('lic.none') }
}

/** Busca por palavras, sem acento, no nome, repositório, descrição, categorias e tipo (nos dois idiomas). */
export function casaBusca(m: Item, q: string, T: Tradutor): boolean {
  const palavras = semAcento(q.toLowerCase()).split(/\s+/).filter(Boolean)
  if (!palavras.length) return true
  const campos = [T.nome(m), m.name, m.repo, T.tx(m, 'sub'), m.sub, T.tx(m, 'what'), m.what, m.cats.map((c) => T.catL(c) + ' ' + CATALOGO.categorias[c]).join(' '), T.kindL(m.kind), CATALOGO.tipos[m.kind]]
  const palheiro = semAcento(campos.join(' ').toLowerCase())
  return palavras.every((w) => palheiro.includes(w))
}

export interface ContextoFiltro {
  T: Tradutor
  naoRoda: (m: Item) => boolean
  agora?: number
}

export function passa(m: Item, f: Filtros, c: ContextoFiltro): boolean {
  if (f.q && !casaBusca(m, f.q, c.T)) return false
  if (f.env.length && !f.env.some((e) => m.env.includes(e as Item['env'][number]))) return false
  if (f.kind.length && !f.kind.includes(m.kind)) return false
  if (f.cats.length && !f.cats.some((x) => m.cats.includes(x))) return false
  if (m.gh.estrelas < (PASSOS_ESTRELAS[f.stars] || 0)) return false
  if (!f.novos && m.gh.estrelas < LIMITE_ESTRELAS) return false
  if (m.gh.contribuidores < (PASSOS_CONTRIB[f.contrib] || 0)) return false
  if (f.funding && !m.gh.apoio) return false
  if (f.recent && diasDesde(m.gh.push, c.agora) > 90) return false
  if (f.perm && licenca(m.gh.licenca, c.T).k !== 'perm') return false
  if (f.fits && c.naoRoda(m)) return false
  return true
}

/** Projetos novos (abaixo do limite de estrelas) que apareceriam ao mostrar os novos, com a busca e os outros filtros. */
export function novosEscondidos(itens: readonly Item[], f: Filtros, c: ContextoFiltro): number {
  if (f.novos) return 0
  return itens.filter((m) => m.gh.estrelas < LIMITE_ESTRELAS && passa(m, { ...f, novos: true }, c)).length
}

export function ordenar(lista: Item[], ordem: Ordem, T: Tradutor): Item[] {
  const data = (x: string | null) => Date.parse(String(x)) || 0
  const cmp: Record<Ordem, (a: Item, b: Item) => number> = {
    stars: (a, b) => b.gh.estrelas - a.gh.estrelas,
    contrib: (a, b) => b.gh.contribuidores - a.gh.contribuidores,
    updated: (a, b) => data(b.gh.push) - data(a.gh.push),
    newest: (a, b) => data(b.gh.criado) - data(a.gh.criado),
    name: (a, b) => T.nome(a).localeCompare(T.nome(b), T.en ? 'en' : 'pt-BR'),
  }
  return lista.sort(cmp[ordem] || cmp.stars)
}
