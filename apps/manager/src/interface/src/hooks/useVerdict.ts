import { useMemo } from 'react'
import type { CatalogItem } from '../../../shared/catalog'
import { verdict, type Verdict } from '../lib/verdict'
import { useI18n, useUi } from '../state/context'

/** Whether the item runs well on the PC of this user (with no PC read yet, "configure seu PC"). */
export function useVerdict(m: CatalogItem | null | undefined): Verdict | null {
  const { t } = useI18n()
  const pc = useUi((s) => s.hw?.pc ?? null)
  const byId = useUi((s) => s.byId)
  return useMemo(() => (m ? verdict(m, pc, byId, t) : null), [m, pc, byId, t])
}

/** Function to judge several items at once (lists and counts). */
export function useJudge() {
  const { t } = useI18n()
  const pc = useUi((s) => s.hw?.pc ?? null)
  const byId = useUi((s) => s.byId)
  return useMemo(() => (m: CatalogItem) => verdict(m, pc, byId, t), [pc, byId, t])
}
