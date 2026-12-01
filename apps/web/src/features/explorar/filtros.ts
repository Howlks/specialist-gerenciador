// Site filters with the core package rule (the same as the manager): catalog entries, saved filter and license.
import { deParams, entradasDeItens, entradasDePacks, filtroVazio, paraParams, type Filtro, type Ordem } from '@specialist-agent/core/filtros'
import type { Catalog } from '@specialist-agent/core/types'
import { CATALOGO } from '@/lib/catalogo'
import type { Tradutor } from '@/lib/i18n/traduzir'

/** Items and packs ready to filter (the catalog enters the site at build time). */
export const ENTRADAS_ITENS = entradasDeItens(CATALOGO as unknown as Catalog)
export const ENTRADAS_PACKS = entradasDePacks(CATALOGO as unknown as Catalog, ENTRADAS_ITENS)

const ORDEM_ANTIGA: Record<string, Ordem> = { stars: 'estrelas', contrib: 'contrib', updated: 'atualizado', newest: 'novos', name: 'nome' }
const PASSOS_ANTIGOS = { stars: [0, 500, 1000, 5000, 10000, 25000, 50000, 100000], contrib: [0, 5, 20, 50, 100, 300] }
const textos = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** Filter saved in this browser: the current format (the same as the URL) or the previous one, converted. The search is never saved. */
export function doSalvo(bruto: Record<string, unknown> | null): Filtro {
  if (!bruto) return filtroVazio()
  if (bruto.v === 2 && typeof bruto.p === 'string') return { ...deParams(new URLSearchParams(bruto.p)), q: '' }
  const f = filtroVazio()
  const grupos: [string, keyof Filtro['f']][] = [['env', 'env'], ['kind', 'tipo'], ['cats', 'cat']]
  for (const [antigo, novo] of grupos) if (textos(bruto[antigo]).length) f.f[novo] = textos(bruto[antigo])
  const passo = (k: 'stars' | 'contrib') => PASSOS_ANTIGOS[k][Math.round(Number(bruto[k]) || 0)] || 0
  f.estrelasMin = passo('stars')
  f.contrib = passo('contrib')
  f.apoio = bruto.funding === true
  f.dias = bruto.recent === true ? 90 : 0
  if (bruto.perm === true) f.f.licenca = ['MIT', 'Apache-2.0']
  f.cabe = bruto.fits === true
  f.novos = bruto.novos === true
  f.ordem = ORDEM_ANTIGA[String(bruto.sort)] || 'relevancia'
  // Goes through the URL to keep only valid values.
  return deParams(paraParams(f))
}

/** How the filter is saved: the same text as the URL, without the search. */
export const paraSalvar = (f: Filtro) => ({ v: 2, p: paraParams({ ...f, q: '' }).toString() })

export type Licenca = { t: string; k: 'perm' | 'copy' | 'none'; d: string }

export function licenca(l: string | null, T: Tradutor): Licenca {
  if (l === 'MIT' || l === 'Apache-2.0') return { t: l, k: 'perm', d: T.t('lic.perm') }
  if (/GPL/.test(l || '')) return { t: String(l), k: 'copy', d: T.t('lic.copy') }
  return { t: T.t('lic.noneT'), k: 'none', d: T.t('lic.none') }
}
