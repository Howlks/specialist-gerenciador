'use client'
// The closing band of the home page, before the footer: the logo cube turning in 3D (still with "reduce motion" or
// without WebGL), the same two buttons as the hero (install and connect) and the GitHub stars of the product.
import { useT } from '@/lib/i18n/LanguageProvider'
import { LogoCube } from '@/components/LogoCube'
import { GitHubStars } from '../layout/GitHubStars'
import { StartButtons } from './Hero'
import s from './CtaBand.module.css'

export function CtaBand() {
  const T = useT()
  return (
    <section className={s.band} aria-labelledby="ctaBand">
      <LogoCube className={s.cube} />
      <div className={s.text}>
        <h2 id="ctaBand">{T.t('cta.h')}</h2>
        <p>{T.t('cta.sub')}</p>
      </div>
      <div className={s.actions}>
        <StartButtons />
        <GitHubStars variant="band" />
      </div>
    </section>
  )
}
