'use client'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Dialog } from '@/components/Dialog'
import { useWindows } from '../windows/WindowsProvider'
import { AppCard } from './AppCard'

export function AppDialog() {
  const T = useT()
  const { janela, fechar } = useWindows()
  return (
    <Dialog aberto={janela === 'app'} aoFechar={fechar} titulo={T.t('app.dlgH')}>
      <p className="note">{T.t('app.dlgSub')}</p>
      <AppCard ids={[]} />
      <p className="note">{T.t('app.localNote')}</p>
    </Dialog>
  )
}
