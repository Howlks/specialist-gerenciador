'use client'
// Manager banner on the home page. Only shows with the agent published.
import { useT } from '@/lib/i18n/LanguageProvider'
import { useConfig } from '@/lib/config-context'
import { Button } from '@/components/Button'
import { Icon, type IconName } from '@/components/Icon'
import { managerAddress } from '../app/links'
import { useHasApp } from '../app/useHasApp'
import { useWindows } from '../windows/WindowsProvider'
import { MockApp } from './MockApp'
import s from './AppBanner.module.css'

const POINTS: [string, IconName][] = [['f1', 'list'], ['f2', 'refresh'], ['f3', 'power'], ['f4', 'bars'], ['f5', 'bulb']]

export function AppBanner() {
  const T = useT()
  const { app } = useConfig()
  const { abrir } = useWindows()
  if (!useHasApp()) return null
  return (
    <section className={s.faixa} aria-labelledby="faixaApp">
      <div>
        <span className={s.chapeu}>
          <i />
          {T.t('ab.eyebrow')}
        </span>
        <h2 id="faixaApp">{T.t('ab.h')}</h2>
        <p className={`note ${s.sub}`}>{T.t('ab.sub')}</p>
        <ul className={s.lista}>
          {POINTS.map(([f, icon]) => (
            <li key={f}>
              <Icon nome={icon} />
              <div>
                <b>{T.t(`ab.${f}T` as 'ab.f1T')}</b>
                <span>{T.t(`ab.${f}D` as 'ab.f1D')}</span>
              </div>
            </li>
          ))}
        </ul>
        <div className={`row-btns ${s.cta}`}>
          <Button variante="pri" icone="terminal" onClick={() => abrir('app')}>
            {T.t('hero.ctaApp')}
          </Button>
          <Button icone="app" href={managerAddress(app.porta)} externo>
            {T.t('qa.appOpen')}
          </Button>
        </div>
      </div>
      <MockApp />
    </section>
  )
}
