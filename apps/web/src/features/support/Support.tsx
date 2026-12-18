'use client'
// "Apoie" page: how the project sustains itself. Donations by Pix (QR generated in the browser) and GitHub Sponsors, from
// data/config.json; what is not turned on yet shows as "em breve", with no broken link. Affiliate links always
// marked, no ads. Pro and courses only as "em breve".
import type { ReactNode } from 'react'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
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

function Affiliates() {
  const T = useT()
  const { affiliates: a } = useConfig()
  const list: { name: string; url: string }[] = []
  if (a.cloud.url) list.push({ name: T.t('supportPage.affiliateCloud') + (a.cloud.name ? ` (${a.cloud.name})` : ''), url: a.cloud.url })
  if (!T.en && a.amazonTag) list.push({ name: T.t('supportPage.affiliateAmazon'), url: `https://www.amazon.com.br/?tag=${encodeURIComponent(a.amazonTag)}` })
  if (!T.en && a.partsStore.url) list.push({ name: T.t('supportPage.affiliateStore') + (a.partsStore.name ? ` (${a.partsStore.name})` : ''), url: a.partsStore.url })
  return (
    <section className={s.section} aria-labelledby="support-affiliates">
      <h2 id="support-affiliates">{T.t('supportPage.affiliatesH')}</h2>
      <p className="note">{T.t('supportPage.affiliatesSub')}</p>
      {list.length ? (
        <ul className={s.affiliates}>
          {list.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="sponsored noopener">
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
      <p className={s.notice}>{(T.en && a.noticeEn) || a.notice || T.t('affiliate.default')}</p>
      {a.amazonTag && <p className={s.notice}>{T.t('foot.amazon')}</p>}
    </section>
  )
}

export function Support() {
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
      <Affiliates />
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
