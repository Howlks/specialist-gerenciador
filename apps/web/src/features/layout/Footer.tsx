'use client'
import Link from '@/components/SiteLink'
import { CATALOG } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { CALCULATOR_ROUTE, CREATE_SKILL_ROUTE, HELP_ROUTE, NEWS_ROUTE, NEWSLETTER_ROUTE, RECOMMENDED_ROUTE, REPORT_ROUTE } from '@/lib/seo'
import { Logo } from '@/components/Logo'
import { useHasApp } from '../app/useHasApp'
import { amazonOn, PRODUCTS, type Recommendation } from '../recommended/products'
import { useWindows } from '../windows/WindowsProvider'
import { GitHubStars } from './GitHubStars'
import s from './Footer.module.css'

/**
 * `newsletter` and `report`: there is one published, so the list has a link (site/newsletter.md R9,
 * operations/ecosystem-report.md R7). `products` defaults to the recommended ones; the tests pass their own.
 */
export function Footer({ newsletter = false, report = false, products = PRODUCTS }: { newsletter?: boolean; report?: boolean; products?: readonly Recommendation[] }) {
  const T = useT()
  const config = useConfig()
  const { open } = useWindows()
  const hasApp = useHasApp()
  const slogan = (T.en && config.brand.sloganEn) || config.brand.slogan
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
            <Link href={CALCULATOR_ROUTE}>{T.t('foot.calculator')}</Link>
          </div>
          <div>
            <b>{T.t('foot.project')}</b>
            {newsletter && <Link href={NEWSLETTER_ROUTE}>{T.t('nav.newsletter')}</Link>}
            {report && <Link href={REPORT_ROUTE}>{T.t('eco.title')}</Link>}
            <Link href={HELP_ROUTE}>{T.t('help.title')}</Link>
            <Link href="/community">{T.t('nav.community')}</Link>
            <Link href="/support">{T.t('foot.support')}</Link>
            <Link href={RECOMMENDED_ROUTE}>{T.t('foot.recommended')}</Link>
            <a href={legalLink('transparency', T.lang)}>{T.t('foot.transp')}</a>
            <a href={legalLink('terms', T.lang)}>{T.t('foot.terms')}</a>
            <a href={legalLink('privacy', T.lang)}>{T.t('foot.privacy')}</a>
            <a href={legalLink('security', T.lang)}>{T.t('foot.security')}</a>
          </div>
        </div>
        <div className={s.legal}>
          <span>{T.t('foot.legal', { date: T.data(CATALOG.updatedAt) })}</span>
          <span>{T.t('foot.owners')}</span>
          {amazonOn(products) && <span>{T.t('foot.amazon')}</span>}
        </div>
      </div>
    </footer>
  )
}
