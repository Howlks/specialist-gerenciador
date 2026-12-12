'use client'
import Link from 'next/link'
import { CATALOG } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { CREATE_SKILL_ROUTE, NEWS_ROUTE, NEWSLETTER_ROUTE } from '@/lib/seo'
import { Logo } from '@/components/Logo'
import { useHasApp } from '../app/useHasApp'
import { useWindows } from '../windows/WindowsProvider'
import { GitHubStars } from './GitHubStars'
import s from './Footer.module.css'

/** `newsletter`: there is a published issue, so the list has a link (site/newsletter.md R9). */
export function Footer({ newsletter = false }: { newsletter?: boolean }) {
  const T = useT()
  const config = useConfig()
  const { open } = useWindows()
  const hasApp = useHasApp()
  const slogan = (T.en && config.marca.sloganEn) || config.marca.slogan
  return (
    <footer className={`${s.footer} gutter`}>
      <div className="wrap">
        <div className={s.columns}>
          <div>
            <Logo label={T.t('brand.aria')} />
            <p className={`note ${s.slogan}`}>{slogan}</p>
            <div className={s.gh}>
              <GitHubStars />
            </div>
          </div>
          <div>
            <b>{T.t('foot.product')}</b>
            <Link href="/explore">{T.t('nav.explore')}</Link>
            <Link href="/packs">{T.t('nav.packs')}</Link>
            <Link href={NEWS_ROUTE}>{T.t('nav.news')}</Link>
            <Link href="/setup">{T.t('nav.setup')}</Link>
            {hasApp && (
              <button type="button" onClick={() => open('app')}>
                {T.t('foot.app')}
              </button>
            )}
            <Link href="/how-it-works">{T.t('nav.how')}</Link>
            <Link href="/badge">{T.t('foot.badge')}</Link>
            <Link href={CREATE_SKILL_ROUTE}>{T.t('cs.title')}</Link>
          </div>
          <div>
            <b>{T.t('foot.project')}</b>
            {newsletter && <Link href={NEWSLETTER_ROUTE}>{T.t('nav.newsletter')}</Link>}
            <Link href="/support">{T.t('foot.support')}</Link>
            <a href={legalLink('transparency', T.lang)}>{T.t('foot.transp')}</a>
            <a href={legalLink('terms', T.lang)}>{T.t('foot.terms')}</a>
            <a href={legalLink('privacy', T.lang)}>{T.t('foot.privacy')}</a>
            <a href={legalLink('security', T.lang)}>{T.t('foot.security')}</a>
          </div>
        </div>
        <div className={s.legal}>
          <span>{T.t('foot.legal', { date: T.data(CATALOG.atualizadoEm) })}</span>
          <span>{T.t('foot.owners')}</span>
          {config.afiliados.amazonTag && <span>{T.t('foot.amazon')}</span>}
        </div>
      </div>
    </footer>
  )
}
