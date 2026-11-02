'use client'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Dialogo } from '@/components/Dialogo'
import { useJanelas } from '../janelas/JanelasProvider'
import { CartaoApp, StatusApp } from './CartaoApp'
import { usePonte } from './PonteProvider'

export function DialogoApp() {
  const T = useT()
  const { janela, fechar } = useJanelas()
  const ponte = usePonte()
  return (
    <Dialogo aberto={janela === 'app'} aoFechar={fechar} titulo={T.t('app.dlgH')}>
      <p className="note">{T.t('app.dlgSub')}</p>
      {ponte.on ? <StatusApp /> : <CartaoApp ids={[]} />}
      {ponte.on && <p className="note">{T.t('app.localNote')}</p>}
    </Dialogo>
  )
}
