'use client'
import { hasSupport } from '@/lib/config'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useWindows } from '../windows/WindowsProvider'
import s from './SupportBanner.module.css'

/** "Gostou do Specialist Agent?" at the end of the "Como funciona" page. Only shows with Pix, GitHub Sponsors or another support option in the config. */
export function SupportBanner() {
  const T = useT()
  const config = useConfig()
  const { open } = useWindows()
  if (!hasSupport(config)) return null
  return (
    <div className={s.band}>
      <div>
        <b>{T.t('home.supportH')}</b>
        <p className="note">{T.t('home.supportSub')}</p>
      </div>
      <Button variant="pri" icon="heart" onClick={() => open('support')}>
        {T.t('support.btn')}
      </Button>
    </div>
  )
}
