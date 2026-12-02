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
  const { janela, fechar } = useWindows()
  return (
    <Dialog aberto={janela === 'termo'} aoFechar={fechar} titulo={T.t('termo.h')} acoes={<Button variante="pri" onClick={fechar}>{T.t('ui.close')}</Button>}>
      <LiabilityTerms />
    </Dialog>
  )
}
