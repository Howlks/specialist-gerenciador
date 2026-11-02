// O setup com as dependências: cada dependência entra antes de quem precisa dela.
import { resolveDeps } from '@specialist-agent/core/resolve'
import { ITENS, itemPorId, type Item } from '@/lib/catalogo'
import type { Tradutor } from '@/lib/i18n/traduzir'

export interface SetupResolvido {
  ids: string[]
  /** dependência → item que puxou */
  porque: Record<string, string>
}

const POR_ID: Record<string, Item> = Object.fromEntries(ITENS.map((m) => [m.id, m]))

/** A mesma regra do CLI e do app (pacote core). */
export function resolver(setup: readonly string[]): SetupResolvido {
  const { ids, why } = resolveDeps(setup, POR_ID)
  return { ids, porque: why }
}

export const itensDoSetup = (setup: readonly string[]): Item[] => resolver(setup).ids.flatMap((id) => itemPorId(id) ?? [])

export interface InfoContexto {
  total: number
  k: 'ok' | 'slow' | 'no'
  rotulo: string
  pct: number
}

/** Quanto o setup pesa no contexto do Claude Code (só o que roda no Claude Code do PC). */
export function infoContexto(lista: readonly Item[], T: Tradutor): InfoContexto {
  const n = lista.filter((m) => m.env.includes('ccpc') && !m.env.includes('app')).reduce((a, m) => a + (m.ctx || 0), 0)
  return {
    total: n,
    k: n <= 4 ? 'ok' : n <= 8 ? 'slow' : 'no',
    rotulo: n === 0 ? T.t('ctx.none') : n <= 4 ? T.t('ctx.light') : n <= 8 ? T.t('ctx.mid') : T.t('ctx.heavy'),
    pct: Math.max(4, Math.min(100, Math.round((n / 12) * 100))),
  }
}

/** O que vai para o instalador: sem o que já está instalado, a não ser que a pessoa peça. */
export const paraInstalar = (lista: readonly Item[], instalado: (id: string) => boolean, incluir: boolean) =>
  incluir ? [...lista] : lista.filter((m) => !instalado(m.id))
