'use client'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Dialogo } from '@/components/Dialogo'
import { useJanelas } from '../janelas/JanelasProvider'
import { CartaoApp } from './CartaoApp'

export function DialogoApp() {
  const T = useT()
  const { janela, fechar } = useJanelas()
  return (
    <Dialogo aberto={janela === 'app'} aoFechar={fechar} titulo={T.t('app.dlgH')}>
      <p className="note">{T.t('app.dlgSub')}</p>
      <CartaoApp ids={[]} />
      <p className="note">{T.t('app.localNote')}</p>
    </Dialogo>
  )
}
