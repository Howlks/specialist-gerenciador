'use client'
// Public GitHub signals: stars, contributors, dates, support and license; then the day the item entered the catalog.
import { STAR_THRESHOLD, type Item } from '@/lib/catalog'
import { daysSince } from '@/lib/format'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Notice } from '@/components/Notice'
import { license } from '../explore/filters'
import { securityLevel } from '../security/security'
import { usePanelScope } from './panel-scope'
import s from './Trust.module.css'
import g from './ItemDrawer.module.css'

export function Trust({ item }: { item: Item }) {
  const T = useT()
  const { id, H } = usePanelScope()
  const L = license(item.gh.licenca, T)
  // "projeto novo" and "parado" already show in the security section when the check exists
  const hasSecurity = !!securityLevel(item)
  const numbers: [string, string][] = [
    [T.num(item.gh.estrelas), T.t('dr.stars')],
    [String(item.gh.contribuidores), T.t('dr.contrib')],
    [T.rel(item.gh.push), T.t('dr.updated')],
    [T.rel(item.gh.criado), T.t('dr.created')],
    [item.gh.apoio ? T.t('ui.yes') : T.t('ui.no'), T.t('dr.funding')],
    [L.t, T.t('dr.license')],
  ]
  return (
    <section className={g.block} aria-labelledby={id('trust')}>
      <H id={id('trust')} className={g.h}>
        {T.t('dr.trust')}
      </H>
      <dl className={s.grid}>
        {numbers.map(([v, label]) => (
          <div key={label} className={s.num}>
            <dt>{label}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="note">{L.d}</p>
      {item.added && <p className="note">{T.t('catalog.since', { date: T.data(item.added) })}</p>}
      {item.house ? <Notice kind="house">{T.t('dr.house')}</Notice> : null}
      {!hasSecurity && item.gh.estrelas < STAR_THRESHOLD && <Notice>{T.t('dr.new')}</Notice>}
      {!hasSecurity && daysSince(item.gh.push, T.now) > 365 && <Notice>{T.t('dr.stale')}</Notice>}
    </section>
  )
}
