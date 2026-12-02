'use client'
import { hasSupport } from '@/lib/config'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useWindows } from '../windows/WindowsProvider'
import s from './SupportBanner.module.css'

/** "Gostou do Specialist Agent?" at the end of the home page. Only shows with Pix, GitHub Sponsors or another support option in the config. */
export function SupportBanner() {
  const T = useT()
  const config = useConfig()
  const { abrir } = useWindows()
  if (!hasSupport(config)) return null
  return (
    <div className={s.faixa}>
      <div>
        <b>{T.t('home.apoioH')}</b>
        <p className="note">{T.t('home.apoioSub')}</p>
      </div>
      <Button variante="pri" icone="heart" onClick={() => abrir('apoio')}>
        {T.t('apoio.btn')}
      </Button>
    </div>
  )
}
