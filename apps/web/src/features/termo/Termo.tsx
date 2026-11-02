'use client'
// O termo de responsabilidade: as mesmas frases do LEIA-ME do instalador.
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { Dialogo } from '@/components/Dialogo'
import { frasesTermo } from '../instalador/pacote'
import { useJanelas } from '../janelas/JanelasProvider'
import s from './Termo.module.css'

export function Termo() {
  const T = useT()
  return (
    <div className={s.termo}>
      <ol>
        {frasesTermo(T).map((x) => <li key={x}>{x}</li>)}
      </ol>
    </div>
  )
}

export function DialogoTermo() {
  const T = useT()
  const { janela, fechar } = useJanelas()
  return (
    <Dialogo aberto={janela === 'termo'} aoFechar={fechar} titulo={T.t('termo.h')} acoes={<Botao variante="pri" onClick={fechar}>{T.t('ui.close')}</Botao>}>
      <Termo />
    </Dialogo>
  )
}
