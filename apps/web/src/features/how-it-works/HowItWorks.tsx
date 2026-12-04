'use client'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { LiabilityTerms } from '../terms/LiabilityTerms'
import { WhyManager } from '../one-click/WhyManager'
import s from './HowItWorks.module.css'

const STEPS = [
  ['cf.p1T', 'cf.p1D'],
  ['cf.p2T', 'cf.p2D'],
  ['cf.p3T', 'cf.p3D'],
  ['cf.p4T', 'cf.p4D'],
] as const

export function HowItWorks() {
  const T = useT()
  return (
    <div className="screen">
      <div>
        <h1 className={s.title}>{T.t('cf.h')}</h1>
        <p className={s.lede}>{T.t('cf.lede')}</p>
      </div>
      <ol className={s.steps}>
        {STEPS.map(([t, d]) => (
          <li key={t}>
            <b>{T.t(t)}</b>
            <span>{T.t(d)}</span>
          </li>
        ))}
      </ol>
      <WhyManager id="comoUmClique" />
      <div className={s.trust}>
        <h2>{T.t('cf.trustH')}</h2>
        <p>{T.t('cf.trustD')}</p>
        <a className="link" href={legalLink('security', T.lang)}>
          {T.t('trust.link')}
        </a>
      </div>
      <details className={s.terms}>
        <summary>{T.t('termo.h')}</summary>
        <LiabilityTerms />
      </details>
    </div>
  )
}
