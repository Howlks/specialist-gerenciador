import { linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { useI18n, useUi } from '../../state/context'
import s from './Pc.module.css'

/** Affiliate link to rent a GPU in the cloud, when something does not run on the PC. */
export function CloudOffer({ withSub }: { withSub?: boolean }) {
  const { t, en } = useI18n()
  const aff = useUi((st) => st.feed.afiliados)
  if (!aff?.nuvem?.url) return null
  // The affiliate warning never disappears: blank text from the feed does not count, and the default goes in.
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const warning = (en && text(aff.avisoEn)) || text(aff.aviso) || t('ad.affiliate')
  return (
    <div className={s.aff}>
      <small>{warning}</small>
      <b>{t('pc.cloud', aff.nuvem.nome || 'GPU')}</b>
      {withSub && <span style={{ color: 'var(--muted)' }}>{t('pc.cloudSub')}</span>}
      <div>
        <ExternalLink href={aff.nuvem.url} className={linkButtonClass()}>
          <Icon name="ext" />
          {t('pc.cloudBtn', aff.nuvem.nome || '')}
        </ExternalLink>
      </div>
    </div>
  )
}
