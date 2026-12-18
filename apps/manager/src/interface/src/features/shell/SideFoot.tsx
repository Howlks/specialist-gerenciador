import { useEffect, useState } from 'react'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { InstallApp } from './InstallApp'
import { siteUrl } from '../../lib/catalog'
import type { GitHubCounts } from '@specialist-agent/core/github-counts'
import { PRODUCT_REPO, readGithubCounts } from '@specialist-agent/core/github-repo'
import { useApi, useI18n, useUi } from '../../state/context'
import { watchGitHubCounts } from './github-live'
import u from '../../styles/utils.module.css'
import s from './Sidebar.module.css'

/** The live counts the agent asks GitHub for (community.md R14, R15), while the window is visible; null until the first answer. */
function useLiveCounts(): GitHubCounts | null {
  const api = useApi()
  const [live, setLive] = useState<GitHubCounts | null>(null)
  useEffect(() => watchGitHubCounts(() => api.githubCounts(), setLive), [api])
  return live
}

/**
 * The product repository with its counts (community.md R10, R11): each one the live count when there is one, else the
 * feed's, through the core's rule: a count that is not a whole number of 0 or more is unknown and is not shown. Both
 * come from the agent only: the window never asks GitHub (R12).
 */
function GitHubLink() {
  const { t, fmtNum } = useI18n()
  const raw = useUi((st) => st.feed.github)
  const live = useLiveCounts()
  const github = readGithubCounts(raw)
  const repo = github?.repo ?? PRODUCT_REPO
  const stars = live?.stars ?? github?.stars ?? null
  const forks = live?.forks ?? github?.forks ?? null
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
          {t('side.forks', forks, fmtNum(forks))}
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
        {feed.courses && (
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
