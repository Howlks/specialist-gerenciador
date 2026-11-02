import type { CatalogItem } from '../../../shared/catalog'
import { SECURITY_TONE, securityLevel } from '../lib/catalog'
import { useI18n } from '../state/context'
import { Pill } from './Badges'

/** Selo da verificação de segurança do catálogo. */
export function SecurityBadge({ item }: { item: CatalogItem | null | undefined }) {
  const { tl } = useI18n()
  const n = securityLevel(item)
  if (!n) return null
  return (
    <Pill tone={SECURITY_TONE[n]} icon="shield" title={tl('seg.tip.' + n)}>
      {tl('seg.' + n)}
    </Pill>
  )
}
