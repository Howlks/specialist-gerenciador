import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { InstallApp } from './InstallApp'
import { siteUrl } from '../../lib/catalog'
import { GITHUB_REPO, PRODUCT_REPO } from '../../../../shared/site'
import { useI18n, useUi } from '../../state/context'
import u from '../../styles/utils.module.css'
import s from './Sidebar.module.css'

/** A count only as a whole number of 0 or more; anything else is unknown and is not shown (community.md R11). */
const known = (n: unknown): number | null => (typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : null)

/**
 * The product repository with the feed's counts (community.md R10, R11). The counts come from the agent's feed only: the
 * window never asks GitHub (R12).
 */
function GitHubLink() {
  const { t, fmtNum } = useI18n()
  const github = useUi((st) => st.feed.github)
  const repo = github && typeof github.repo === 'string' && GITHUB_REPO.test(github.repo) ? github.repo : PRODUCT_REPO
  const stars = known(github?.stars)
  const forks = known(github?.forks)
  return (
    <ExternalLink href={`https://github.com/${repo}`} className={s.link}>
      <Icon name="gh" />
      {t('side.github')}
      {stars != null && (
        <span className={s.count} aria-hidden="true">
          <Icon name="star" />
          {fmtNum(stars)}
        </span>
      )}
      {forks != null && (
        <span className={s.count} aria-hidden="true">
          {fmtNum(forks)} forks
        </span>
      )}
      <span className={u.sr}>{t('side.githubSr', stars, forks)}</span>
    </ExternalLink>
  )
}

/** The links in the sidebar footer. No ads: support leads to the support page of the site. */
export function SideFoot() {
  const { t } = useI18n()
  const feed = useUi((st) => st.feed)
  const catalog = useUi((st) => st.catalog)
  const site = siteUrl(catalog)
  return (
    <div className={s.foot}>
      <InstallApp />
      <div className={s.links}>
        <ExternalLink href={site + '/support'} className={s.link}>
          <Icon name="heart" />
          {t('side.support')}
        </ExternalLink>
        {feed.cursos && (
          <ExternalLink href={site + '/#cursos'} className={s.link}>
            <Icon name="play" />
            {t('side.courses')}
          </ExternalLink>
        )}
        <ExternalLink href={site + '/community'} className={s.link}>
          <Icon name="user" />
          {t('side.community')}
        </ExternalLink>
        <GitHubLink />
        <ExternalLink href={site} className={s.link}>
          <Icon name="globe" />
          {t('side.site')}
        </ExternalLink>
      </div>
    </div>
  )
}
