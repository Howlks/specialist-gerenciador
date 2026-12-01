import { linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { useI18n, useUi } from '../../state/context'
import s from './Pc.module.css'

/** Link de afiliado para alugar uma placa na nuvem, quando algo não roda no PC. */
export function CloudOffer({ withSub }: { withSub?: boolean }) {
  const { t, en } = useI18n()
  const aff = useUi((st) => st.feed.afiliados)
  if (!aff?.nuvem?.url) return null
  // O aviso de afiliado nunca some: texto em branco do feed não conta, e entra o padrão.
  const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  const aviso = (en && texto(aff.avisoEn)) || texto(aff.aviso) || t('ad.affiliate')
  return (
    <div className={s.aff}>
      <small>{aviso}</small>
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
