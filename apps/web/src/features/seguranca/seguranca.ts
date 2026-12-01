// Security seal of each item: comes from the weekly automatic check (m.seg). The curation review overrides the check.
// "info" warnings are only good to know: they show as "bom saber" and never change the seal.
import type { AchadoSeg, CheckSeg, Item, RevisaoSeg } from '@/lib/catalogo'
import type { Tradutor } from '@/lib/i18n/traduzir'
import { SEG_IDS } from '@/lib/i18n/seg-ids'
import { temChave } from '@/lib/i18n/textos'

export type NivelSeg = 'ok' | 'atencao' | 'risco'
const NIVEIS: readonly NivelSeg[] = ['ok', 'atencao', 'risco']
const ehNivel = (x: unknown): x is NivelSeg => NIVEIS.includes(x as NivelSeg)

export const COR_SEG: Record<NivelSeg, string> = { ok: 'var(--ok)', atencao: 'var(--slow)', risco: 'var(--no)' }

function revisao(m: Item | undefined): (RevisaoSeg & { nivel: NivelSeg }) | null {
  const r = m?.seg?.revisado
  return r && typeof r === 'object' && ehNivel(r.nivel) ? (r as RevisaoSeg & { nivel: NivelSeg }) : null
}

export function nivelSeg(m: Item | undefined): NivelSeg | '' {
  const s = m?.seg
  if (!s || typeof s !== 'object') return ''
  const r = revisao(m)
  if (r) return r.nivel
  return ehNivel(s.nivel) ? s.nivel : ''
}

export function dataSeg(m: Item, T: Tradutor): string {
  const d = m.seg?.verificadoEm
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(d)) return ''
  return T.data(d)
}

/** "Analisado em 2 de novembro de 2026. Revisado pela curadoria." */
export function dicaSeg(m: Item, T: Tradutor): string {
  const k = nivelSeg(m)
  if (!k) return ''
  const d = dataSeg(m, T)
  return T.t(`seg.sum.${k}`) + (d ? ' ' + T.t('seg.when', { d }) : '') + (revisao(m) ? ' ' + T.t('seg.revisado') : '')
}

export const comRisco = (lista: readonly Item[]) => lista.filter((m) => nivelSeg(m) === 'risco')

export type EstadoCheck = 'ok' | 'no' | 'na'
/** "Oficial" without a seal is not a failure: it does not apply. */
export const estadoCheck = (c: CheckSeg): EstadoCheck => (c.ok === true ? 'ok' : c.ok === false && c.id !== 'oficial' ? 'no' : 'na')

export function checksEmOrdem(m: Item): CheckSeg[] {
  const porId = new Map((Array.isArray(m.seg?.checks) ? m.seg.checks : []).filter((c) => c && SEG_IDS.checks.includes(c.id as never)).map((c) => [c.id, c]))
  return SEG_IDS.checks.flatMap((id) => porId.get(id) ?? [])
}

export type NivelAchado = 'risco' | 'atencao' | 'info'
export const nivelAchado = (a: AchadoSeg): NivelAchado => (a.nivel === 'risco' ? 'risco' : a.nivel === 'info' ? 'info' : 'atencao')

export function textoAchado(a: AchadoSeg, T: Tradutor): string {
  const especifico = `seg.f.${a.id}.${nivelAchado(a)}`
  if (temChave(especifico)) return T.t(especifico)
  const geral = `seg.f.${a.id}`
  return (SEG_IDS.achados as readonly string[]).includes(a.id) && temChave(geral) ? T.t(geral) : T.t('seg.f.outro', { x: a.id })
}

export function achados(m: Item): { fortes: AchadoSeg[]; info: AchadoSeg[] } {
  const lista = (Array.isArray(m.seg?.achados) ? m.seg.achados : []).filter((a) => a && typeof a.id === 'string')
  return { fortes: lista.filter((a) => a.nivel !== 'info'), info: lista.filter((a) => a.nivel === 'info') }
}

export function notaRevisao(m: Item, T: Tradutor): string {
  const r = revisao(m)
  if (!r) return ''
  return String(T.en && typeof r.notaEn === 'string' && r.notaEn.trim() ? r.notaEn : r.nota || '').trim()
}

export const commitCurto = (m: Item) => (typeof m.seg?.commit === 'string' && /^[0-9a-f]{7,40}$/i.test(m.seg.commit) ? m.seg.commit.slice(0, 7) : '')
