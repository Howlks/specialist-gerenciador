// The setup with the dependencies: each dependency goes in before whatever needs it.
import { resolveDeps } from '@specialist-agent/core/resolve'
import { ITEMS, itemById, type Item } from '@/lib/catalog'
import type { Translator } from '@/lib/i18n/translate'
import { isBlocked } from '../security/security'

export interface ResolvedSetup {
  ids: string[]
  /** dependency -> item that pulled it in */
  reason: Record<string, string>
}

const BY_ID: Record<string, Item> = Object.fromEntries(ITEMS.map((m) => [m.id, m]))

/** The same rule as the CLI and the app (core package). */
export function resolveSetup(setup: readonly string[]): ResolvedSetup {
  const { ids, why } = resolveDeps(setup, BY_ID)
  return { ids, reason: why }
}

export const setupItems = (setup: readonly string[]): Item[] => resolveSetup(setup).ids.flatMap((id) => itemById(id) ?? [])

export interface ContextInfo {
  total: number
  k: 'ok' | 'slow' | 'no'
  label: string
  pct: number
}

/** How much the setup weighs in the Claude Code context (only what runs in Claude Code on the PC). */
export function contextInfo(list: readonly Item[], T: Translator): ContextInfo {
  const n = list.filter((m) => m.env.includes('ccpc') && !m.env.includes('app')).reduce((a, m) => a + (m.ctx || 0), 0)
  return {
    total: n,
    k: n <= 4 ? 'ok' : n <= 8 ? 'slow' : 'no',
    label: n === 0 ? T.t('ctx.none') : n <= 4 ? T.t('ctx.light') : n <= 8 ? T.t('ctx.mid') : T.t('ctx.heavy'),
    pct: Math.max(4, Math.min(100, Math.round((n / 12) * 100))),
  }
}

/**
 * What goes to the installer: without what is already installed, unless the user asks, and never an item curation
 * blocked (security-phase-2 R13), even one saved in the setup before it was blocked or pulled as a dependency.
 */
export const forInstall = (list: readonly Item[], installed: (id: string) => boolean, include: boolean) =>
  list.filter((m) => !isBlocked(m) && (include || !installed(m.id)))
