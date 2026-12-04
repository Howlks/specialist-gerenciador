'use client'
// Top warning (free, open source, at your own risk) until the user clicks "Entendi".
import { changeState, useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Rich } from '@/lib/i18n/Rich'
import { legalLink } from '@/lib/pages'
import { useMounted } from '@/lib/useMounted'
import { Button } from '@/components/Button'
import { useWindows } from '../windows/WindowsProvider'
import s from './TopNotice.module.css'

export function TopNotice() {
  const T = useT()
  const { notice } = useAppState()
  const { open } = useWindows()
  if (!useMounted() || notice) return null
  return (
    <div className={`${s.notice} gutter`}>
      <div className={`wrap ${s.inner}`}>
        <span>
          <Rich text={T.t('notice.txt')} />
        </span>
        <span className="row-btns">
          <a className="link" href={legalLink('transparency', T.lang)}>
            {T.t('notice.how')}
          </a>
          <button type="button" className="link" onClick={() => open('terms')}>
            {T.t('notice.terms')}
          </button>
          <Button size="sm" onClick={() => changeState((e) => ({ ...e, notice: true }))}>
            {T.t('notice.ok')}
          </Button>
        </span>
      </div>
    </div>
  )
}
