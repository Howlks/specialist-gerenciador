'use client'
import { useT } from '@/lib/i18n/LanguageProvider'
import { legalLink } from '@/lib/pages'
import { AskYourAi } from '../home/AskYourAi'
import { LiabilityTerms } from '../terms/LiabilityTerms'
import { WhyManager } from '../one-click/WhyManager'
import { SupportBanner } from '../support/SupportBanner'
import s from './HowItWorks.module.css'

const STEPS = [
  ['how.p1T', 'how.p1D'],
  ['how.p2T', 'how.p2D'],
  ['how.p3T', 'how.p3D'],
  ['how.p4T', 'how.p4D'],
] as const

export function HowItWorks() {
  const T = useT()
  return (
    <div className="screen">
      <div>
        <h1 className={s.title}>{T.t('how.h')}</h1>
        <p className={s.lede}>{T.t('how.lede')}</p>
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
      <AskYourAi />
      <div className={s.trust}>
        <h2>{T.t('how.trustH')}</h2>
        <p>{T.t('how.trustD')}</p>
        <a className="link" href={legalLink('security', T.lang)}>
          {T.t('trust.link')}
        </a>
      </div>
      <details className={s.terms}>
        <summary>{T.t('terms.h')}</summary>
        <LiabilityTerms />
      </details>
      <SupportBanner />
    </div>
  )
}
