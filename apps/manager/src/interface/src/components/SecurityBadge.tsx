import { sealMarks } from '@specialist-agent/core/filters'
import type { CatalogItem } from '../../../shared/catalog'
import { SECURITY_TONE, securityLevel } from '../lib/catalog'
import { useI18n } from '../state/context'
import { Pill } from './Badges'

/** Seal of the catalog security check: "Código não lido" takes the place of "Analisado" when nothing was read (the core's rule). */
export function SecurityBadge({ item }: { item: CatalogItem | null | undefined }) {
  const { t, tl } = useI18n()
  return sealMarks(item, securityLevel(item)).map((n) =>
    n === 'not-analyzed' ? (
      <Pill key={n} tone="off" icon="shield" title={t('security.labelTip.not-analyzed')}>
        {t('security.label.not-analyzed')}
      </Pill>
    ) : (
      <Pill key={n} tone={SECURITY_TONE[n]} icon="shield" title={tl('security.tip.' + n)}>
        {tl('security.' + n)}
      </Pill>
    ),
  )
}
