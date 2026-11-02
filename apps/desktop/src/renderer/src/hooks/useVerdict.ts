import { useMemo } from 'react'
import type { CatalogItem } from '../../../shared/catalog'
import { verdict, type Verdict } from '../lib/verdict'
import { useI18n, useUi } from '../state/context'

/** Se o item roda bem no PC desta pessoa (sem PC lido ainda, "configure seu PC"). */
export function useVerdict(m: CatalogItem | null | undefined): Verdict | null {
  const { t } = useI18n()
  const pc = useUi((s) => s.hw?.pc ?? null)
  const byId = useUi((s) => s.byId)
  return useMemo(() => (m ? verdict(m, pc, byId, t) : null), [m, pc, byId, t])
}

/** Função para julgar vários itens de uma vez (listas e contagens). */
export function useJudge() {
  const { t } = useI18n()
  const pc = useUi((s) => s.hw?.pc ?? null)
  const byId = useUi((s) => s.byId)
  return useMemo(() => (m: CatalogItem) => verdict(m, pc, byId, t), [pc, byId, t])
}
