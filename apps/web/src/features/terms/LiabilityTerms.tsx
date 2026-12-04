'use client'
// The liability terms: the same sentences as the installer's LEIA-ME.
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Dialog } from '@/components/Dialog'
import { liabilitySentences } from '../installer/package'
import { useWindows } from '../windows/WindowsProvider'
import s from './LiabilityTerms.module.css'

export function LiabilityTerms() {
  const T = useT()
  return (
    <div className={s.termo}>
      <ol>
        {liabilitySentences(T).map((x) => <li key={x}>{x}</li>)}
      </ol>
    </div>
  )
}

export function LiabilityTermsDialog() {
  const T = useT()
  const { current, close } = useWindows()
  return (
    <Dialog open={current === 'terms'} onClose={close} title={T.t('termo.h')} actions={<Button variant="pri" onClick={close}>{T.t('ui.close')}</Button>}>
      <LiabilityTerms />
    </Dialog>
  )
}
