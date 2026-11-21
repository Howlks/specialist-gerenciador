import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { InstalarApp } from './InstalarApp'
import { siteUrl } from '../../lib/catalog'
import { useI18n, useUi } from '../../state/context'
import s from './Sidebar.module.css'

/** Os links do rodapé da barra lateral. Sem anúncios: o apoio leva para a página de apoio do site. */
export function SideFoot() {
  const { t } = useI18n()
  const feed = useUi((st) => st.feed)
  const catalog = useUi((st) => st.catalog)
  const site = siteUrl(catalog)
  return (
    <div className={s.foot}>
      <InstalarApp />
      <div className={s.links}>
        <ExternalLink href={site + '/apoie'} className={s.link}>
          <Icon name="heart" />
          {t('side.support')}
        </ExternalLink>
        {feed.cursos && (
          <ExternalLink href={site + '/#cursos'} className={s.link}>
            <Icon name="play" />
            {t('side.courses')}
          </ExternalLink>
        )}
        <ExternalLink href={site} className={s.link}>
          <Icon name="globe" />
          {t('side.site')}
        </ExternalLink>
      </div>
    </div>
  )
}
