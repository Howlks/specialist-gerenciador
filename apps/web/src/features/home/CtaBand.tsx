'use client'
// The closing band of the home page, before the footer: the same two buttons as the hero (install and connect).
import { useT } from '@/lib/i18n/LanguageProvider'
import { StartButtons } from './Hero'
import s from './CtaBand.module.css'

export function CtaBand() {
  const T = useT()
  return (
    <section className={s.band} aria-labelledby="ctaBand">
      <div className={s.text}>
        <h2 id="ctaBand">{T.t('cta.h')}</h2>
        <p>{T.t('cta.sub')}</p>
      </div>
      <StartButtons />
    </section>
  )
}
