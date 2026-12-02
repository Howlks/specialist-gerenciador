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
    <div className="tela">
      <div>
        <h1 className={s.titulo}>{T.t('cf.h')}</h1>
        <p className={s.lede}>{T.t('cf.lede')}</p>
      </div>
      <ol className={s.passos}>
        {STEPS.map(([t, d]) => (
          <li key={t}>
            <b>{T.t(t)}</b>
            <span>{T.t(d)}</span>
          </li>
        ))}
      </ol>
      <WhyManager id="comoUmClique" />
      <div className={s.confianca}>
        <h2>{T.t('cf.trustH')}</h2>
        <p>{T.t('cf.trustD')}</p>
        <a className="link" href={legalLink('seguranca', T.lang)}>
          {T.t('trust.link')}
        </a>
      </div>
      <details className={s.termo}>
        <summary>{T.t('termo.h')}</summary>
        <LiabilityTerms />
      </details>
    </div>
  )
}
