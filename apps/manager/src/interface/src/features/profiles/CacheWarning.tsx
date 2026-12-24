// The cache warning (manager/cache-cost-warning.md R8, R9): how many Claude Code sessions a change makes read the whole
// conversation again, next to what it saves in each message. It only informs: the confirmation never waits for it.
import { useEffect, useState } from 'react'
import { costsCache } from '@specialist-agent/core/cache-cost'
import type { Ai, OpenSessions } from '../../../../shared/types'
import { Banner } from '../../components/Blocks'
import { useApi, useI18n } from '../../state/context'

export function CacheWarning({ ai, kinds, savings = 0 }: { ai: Ai; kinds: readonly string[]; savings?: number }) {
  const { t, fmtNum } = useI18n()
  const api = useApi()
  const [open, setOpen] = useState<OpenSessions | null>(null)
  const applies = costsCache(ai, kinds)
  useEffect(() => {
    if (!applies) return
    let current = true
    // A failed read is no warning: nothing here is needed to confirm.
    api.sessions().then((r) => current && setOpen(r), () => undefined)
    return () => {
      current = false
    }
  }, [api, applies])
  if (!applies || !open?.count) return null
  return (
    <Banner icon="clock" tone="warn">
      {t('cache.warn', open.count, fmtNum(open.tokens))}
      {savings > 0 && ' ' + t('cache.saves', fmtNum(savings))}
    </Banner>
  )
}
