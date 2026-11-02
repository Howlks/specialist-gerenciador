import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { InstalarApp } from './InstalarApp'
import { siteUrl } from '../../lib/catalog'
import { useActions, useI18n, useUi } from '../../state/context'
import type { Sponsor } from '../../../../shared/types'
import s from './Sidebar.module.css'

const activeSponsor = (list: Sponsor[] | undefined, now = Date.now()) =>
  (list || []).find((p) => p && p.url && (!p.ate || Date.parse(p.ate + 'T23:59:59') >= now)) || null

/** Patrocínio (ou o espaço para anunciar) e os links do rodapé da barra lateral. */
export function SideFoot() {
  const { t, en } = useI18n()
  const feed = useUi((st) => st.feed)
  const catalog = useUi((st) => st.catalog)
  const { copy } = useActions()
  const sp = activeSponsor(feed.patrocinios)
  const site = siteUrl(catalog)
  return (
    <div className={s.foot}>
      <InstalarApp />
      {sp ? (
        <div className={s.spon}>
          <small>{t('ad.sponsored')}</small>
          <ExternalLink href={sp.url}>{sp.nome}</ExternalLink>
          <p>{(en && sp.textoEn) || sp.texto || ''}</p>
        </div>
      ) : feed.anuncieEmail ? (
        <div className={s.spon}>
          <small>{t('ad.slot')}</small>
          <b>{t('ad.advertise')}</b>
          <p>{t('ad.advertiseSub')}</p>
          <p>
            <button type="button" className={s.link} onClick={() => copy(feed.anuncieEmail || '')}>
              <Icon name="copy" />
              {feed.anuncieEmail}
            </button>
          </p>
        </div>
      ) : null}
      <div className={s.links}>
        {feed.apoio?.githubSponsors && (
          <ExternalLink href={'https://github.com/sponsors/' + feed.apoio.githubSponsors} className={s.link}>
            <Icon name="heart" />
            {t('side.support')}
          </ExternalLink>
        )}
        {feed.pro?.proUrl && (
          <ExternalLink href={feed.pro.proUrl} className={s.link}>
            <Icon name="spark" />
            Pro
          </ExternalLink>
        )}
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
