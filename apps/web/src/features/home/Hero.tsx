'use client'
// Top of the home page: headline, buttons (the install one only with the agent published) and the catalog numbers.
import { ITEMS, totalStars } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { useMounted } from '@/lib/useMounted'
import { Button } from '@/components/Button'
import { useHasApp } from '../app/useHasApp'
import { useWindows } from '../windows/WindowsProvider'
import { browserSystem } from '../my-pc/detection'
import { LogoScene } from './LogoScene'
import s from './Hero.module.css'

function HeroButtons() {
  const T = useT()
  const { pc } = useAppState()
  const { abrir } = useWindows()
  const browser = useMounted() ? browserSystem() : ''
  const install = useHasApp() && pc.os !== 'mobile' && browser !== 'mobile'
  return (
    <div className={s.cta}>
      {install && (
        <Button variante="pri" tamanho="lg" icone="terminal" onClick={() => abrir('app')}>
          {T.t('hero.ctaApp')}
        </Button>
      )}
      <Button variante={install ? undefined : 'pri'} tamanho="lg" href="/packs">
        {T.t('hero.ctaPacks')}
      </Button>
      <Button tamanho="lg" href="/explorar">
        {T.t('hero.ctaExplore')}
      </Button>
    </div>
  )
}

export function Hero() {
  const T = useT()
  return (
    <div className={s.hero}>
      <div>
        <span className={s.chapeu}>
          <i />
          <span>{T.t('hero.eyebrow')}</span>
        </span>
        <h1>
          <Rich texto={T.t('hero.h1')} />
        </h1>
        <p className={s.lede}>{T.t('hero.lede')}</p>
        <HeroButtons />
        <div className={s.fatos}>
          <span>
            <b>{ITEMS.length}</b> {T.t('facts.projects')}
          </span>
          <span>
            <b>{T.num(totalStars())}</b> {T.t('facts.stars')}
          </span>
          <span>
            <b>4</b> {T.t('facts.places')}
          </span>
        </div>
      </div>
      <LogoScene />
    </div>
  )
}
