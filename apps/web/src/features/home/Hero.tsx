'use client'
// Top of the home page: headline, the buttons (install only with the agent published, connect only with the CLI on npm),
// the one-line note and, on the right, the example conversation.
import { ITEMS } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { Button } from '@/components/Button'
import { useHasApp, useOnPhone } from '../app/useHasApp'
import { useWindows } from '../windows/WindowsProvider'
import { HeroDemo } from './demo/HeroDemo'
import s from './Hero.module.css'

/** Install (the window with the command) and connect (the third step), or the packs and Explore when they do not apply. */
export function StartButtons() {
  const T = useT()
  const { npm } = useConfig()
  const { open } = useWindows()
  const phone = useOnPhone()
  const install = useHasApp() && !phone
  return (
    <div className={s.cta}>
      {install ? (
        <Button variant="pri" size="lg" icon="terminal" onClick={() => open('app')}>
          {T.t('hero.ctaApp')}
        </Button>
      ) : (
        <Button variant="pri" size="lg" href="/packs">
          {T.t('hero.ctaPacks')}
        </Button>
      )}
      {npm.version ? (
        <Button size="lg" icon="plug" href="#connect">
          {T.t('hero.ctaConnect')}
        </Button>
      ) : (
        <Button size="lg" href="/explore">
          {T.t('hero.ctaExplore')}
        </Button>
      )}
    </div>
  )
}

export function Hero() {
  const T = useT()
  return (
    <div className={s.hero}>
      <div className={s.text}>
        <span className={s.kicker}>
          <i />
          <span>{T.t('hero.eyebrow')}</span>
        </span>
        <h1>
          <Rich text={T.t('hero.h1')} />
        </h1>
        <p className={s.lede}>{T.t('hero.lede', { n: ITEMS.length })}</p>
        <StartButtons />
        <p className={s.note}>{T.t('hero.note')}</p>
      </div>
      <HeroDemo />
    </div>
  )
}
