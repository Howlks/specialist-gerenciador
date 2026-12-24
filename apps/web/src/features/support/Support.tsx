'use client'
// "Apoie" page: how the project sustains itself. Donations by Pix (QR generated in the browser) and GitHub Sponsors, from
// data/config.json; what is not turned on yet shows as "em breve", with no broken link. Affiliate links always
// marked, no ads. Pro and courses only as "em breve".
import Link from 'next/link'
import type { ReactNode } from 'react'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { RECOMMENDED_ROUTE } from '@/lib/seo'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { AFFILIATE_REL, useAffiliateNotice } from '../recommended/ProductLink'
import { amazonOn, inLanguage, PRODUCTS, type Recommendation } from '../recommended/products'
import { Pix } from './SupportDialog'
import { SUPPORTERS, supporterFormUrl, type Supporter } from './supporters'
import s from './Support.module.css'

function Card({ title, sub, brief, children }: { title: string; sub: string; brief?: boolean; children?: ReactNode }) {
  const T = useT()
  return (
    <article className={s.card} aria-label={title}>
      <div className={s.cardHead}>
        <h3>{title}</h3>
        {brief && <span className={s.soon}>{T.t('supportPage.soon')}</span>}
      </div>
      <p className="note">{sub}</p>
      {brief ? <p className={s.soonNote}>{T.t('supportPage.soonNote')}</p> : children}
    </article>
  )
}

/** "Quem apoia": names only, in the file's order, never amounts (site/supporters.md R4 to R6). */
export function Supporters({ list = SUPPORTERS }: { list?: readonly Supporter[] }) {
  const T = useT()
  const { community } = useConfig()
  return (
    <section className={s.section} aria-labelledby="support-people">
      <h2 id="support-people">{T.t('supportPage.peopleH')}</h2>
      <p className="note">{T.t('supportPage.peopleSub')}</p>
      {list.length ? (
        <ul className={s.people}>
          {list.map((p) => (
            <li key={p.name}>
              {p.url ? (
                <a href={p.url} target="_blank" rel="nofollow ugc noopener noreferrer">
                  {p.name}
                </a>
              ) : (
                <span>{p.name}</span>
              )}
              <span className={s.since}>{T.t('supportPage.peopleSince', { d: monthLabel(p.since, T.lang) })}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.soonNote}>{T.t('supportPage.peopleNone')}</p>
      )}
      <p className="note">
        <a className="link" href={supporterFormUrl(community.repository)} target="_blank" rel="noopener noreferrer">
          {T.t('supportPage.peopleAsk')}
        </a>
      </p>
    </section>
  )
}

/** "dez. de 2026" / "Dec 2026" from `AAAA-MM`, in UTC so the month never shifts. */
function monthLabel(since: string, lang: string): string {
  const [y, m] = since.split('-').map(Number)
  return new Intl.DateTimeFormat(lang === 'en' ? 'en' : 'pt-BR', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)))
}

/** Every product with an affiliate link, by name, and the way to all the recommended ones (site/recommended.md R8). */
function Affiliates({ products }: { products: readonly Recommendation[] }) {
  const T = useT()
  const notice = useAffiliateNotice()
  const list = inLanguage(products, T.en).filter((p) => p.affiliate)
  return (
    <section className={s.section} aria-labelledby="support-affiliates">
      <h2 id="support-affiliates">{T.t('supportPage.affiliatesH')}</h2>
      <p className="note">{T.t('supportPage.affiliatesSub')}</p>
      {list.length ? (
        <ul className={s.affiliates}>
          {list.map((l) => (
            <li key={l.id}>
              <a href={l.url} target="_blank" rel={AFFILIATE_REL}>
                {l.name}
                <Icon name="ext" />
              </a>
              <span className={s.affiliateTag}>{T.t('supportPage.affiliateTag')}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.soonNote}>{T.t('supportPage.affiliatesNone')}</p>
      )}
      {list.length > 0 && <p className={s.notice}>{notice}</p>}
      {amazonOn(products) && <p className={s.notice}>{T.t('foot.amazon')}</p>}
      <p className="note">
        <Link className="link" href={RECOMMENDED_ROUTE}>
          {T.t('supportPage.affiliatesAll')}
        </Link>
      </p>
    </section>
  )
}

/** `products` defaults to the recommended ones; the tests pass their own. */
export function Support({ products = PRODUCTS }: { products?: readonly Recommendation[] }) {
  const T = useT()
  const { funding, community } = useConfig()
  const repo = `https://github.com/${community.repository}`
  const sponsors = funding.githubSponsors ? `https://github.com/sponsors/${encodeURIComponent(funding.githubSponsors)}` : ''
  const gh = (
    <Card key="gh" title={T.t('supportPage.ghH')} sub={T.t('supportPage.ghSub')} brief={!sponsors}>
      <Button variant="pri" icon="heart" href={sponsors} external>
        {T.t('support.gh')}
      </Button>
    </Card>
  )
  const pix = (
    <Card key="pix" title={T.t('supportPage.pixH')} sub={T.t('supportPage.pixSub')} brief={!funding.pix.key}>
      <Pix />
    </Card>
  )
  return (
    <div className="screen">
      <div>
        <h1 className={s.title}>{T.t('supportPage.h')}</h1>
        <p className={s.lede}>{T.t('supportPage.lead')}</p>
      </div>
      <section className={s.section} aria-labelledby="support-donate">
        <h2 id="support-donate">{T.t('supportPage.donateH')}</h2>
        <p className="note">{T.t('supportPage.donateSub')}</p>
        <div className={s.grid}>{T.en ? [gh, pix] : [pix, gh]}</div>
        {funding.others.length > 0 && (
          <div className="row-btns">
            {funding.others.map((o) => (
              <Button key={o.url} icon="ext" href={o.url} external>
                {o.name || T.t('support.other')}
              </Button>
            ))}
          </div>
        )}
      </section>
      <Supporters />
      <Affiliates products={products} />
      <section className={s.section} aria-labelledby="support-ads">
        <h2 id="support-ads">{T.t('supportPage.noAdsH')}</h2>
        <p className="note">{T.t('supportPage.noAdsSub')}</p>
      </section>
      <section className={s.section} aria-labelledby="support-help">
        <h2 id="support-help">{T.t('supportPage.helpH')}</h2>
        <div className="row-btns">
          <Button icon="github" href={repo} external>
            {T.t('supportPage.helpStar')}
          </Button>
          <Button href="/setup">{T.t('supportPage.helpPack')}</Button>
          <Button icon="ext" href={`${repo}/blob/v3/CONTRIBUTING.md`} external>
            {T.t('supportPage.helpCode')}
          </Button>
        </div>
      </section>
      <p className="note">
        <a className="link" href={legalLink('transparency', T.lang)}>
          {T.t('supportPage.transp')}
        </a>
      </p>
    </div>
  )
}
