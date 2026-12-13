import type { CatalogItem } from '../../../shared/catalog'
import { SECURITY_TONE, securityLevel } from '../lib/catalog'
import { useI18n } from '../state/context'
import { Pill } from './Badges'

/** Seal of the catalog security check. */
export function SecurityBadge({ item }: { item: CatalogItem | null | undefined }) {
  const { tl } = useI18n()
  const n = securityLevel(item)
  if (!n) return null
  return (
    <Pill tone={SECURITY_TONE[n]} icon="shield" title={tl('security.tip.' + n)}>
      {tl('security.' + n)}
    </Pill>
  )
}
