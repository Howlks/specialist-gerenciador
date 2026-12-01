// The setup with the dependencies: each dependency goes in before whatever needs it.
import { resolveDeps } from '@specialist-agent/core/resolve'
import { ITENS, itemPorId, type Item } from '@/lib/catalogo'
import type { Tradutor } from '@/lib/i18n/traduzir'

export interface SetupResolvido {
  ids: string[]
  /** dependency -> item that pulled it in */
  porque: Record<string, string>
}

const POR_ID: Record<string, Item> = Object.fromEntries(ITENS.map((m) => [m.id, m]))

/** The same rule as the CLI and the app (core package). */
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

/** How much the setup weighs in the Claude Code context (only what runs in Claude Code on the PC). */
export function infoContexto(lista: readonly Item[], T: Tradutor): InfoContexto {
  const n = lista.filter((m) => m.env.includes('ccpc') && !m.env.includes('app')).reduce((a, m) => a + (m.ctx || 0), 0)
  return {
    total: n,
    k: n <= 4 ? 'ok' : n <= 8 ? 'slow' : 'no',
    rotulo: n === 0 ? T.t('ctx.none') : n <= 4 ? T.t('ctx.light') : n <= 8 ? T.t('ctx.mid') : T.t('ctx.heavy'),
    pct: Math.max(4, Math.min(100, Math.round((n / 12) * 100))),
  }
}

/** What goes to the installer: without what is already installed, unless the user asks. */
export const paraInstalar = (lista: readonly Item[], instalado: (id: string) => boolean, incluir: boolean) =>
  incluir ? [...lista] : lista.filter((m) => !instalado(m.id))
