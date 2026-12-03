import type { CatalogItem } from '../../../shared/catalog'
import { useVerdict } from '../hooks/useVerdict'
import { useI18n } from '../state/context'
import { VerdictTag } from './Badges'

/** "Roda bem", "No limite", "Não roda" for the PC of this user. */
export function VerdictBadge({ item }: { item: CatalogItem }) {
  const { tl } = useI18n()
  const v = useVerdict(item)
  if (!v || v.k === 'addon') return null
  return <VerdictTag kind={v.k} label={tl('vk.' + v.k)} title={v.t} />
}
