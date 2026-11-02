'use client'
// Aviso do topo (grátis, código aberto, por sua conta e risco) até a pessoa clicar em "Entendi".
import { mudarEstado, useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Rico } from '@/lib/i18n/Rico'
import { linkLegal } from '@/lib/paginas'
import { useMontado } from '@/lib/useMontado'
import { Botao } from '@/components/Botao'
import { useJanelas } from '../janelas/JanelasProvider'
import s from './AvisoTopo.module.css'

export function AvisoTopo() {
  const T = useT()
  const { notice } = useEstado()
  const { abrir } = useJanelas()
  if (!useMontado() || notice) return null
  return (
    <div className={`${s.aviso} gutter`}>
      <div className={`wrap ${s.dentro}`}>
        <span>
          <Rico texto={T.t('notice.txt')} />
        </span>
        <span className="row-btns">
          <a className="link" href={linkLegal('transparencia', T.lang)}>
            {T.t('notice.how')}
          </a>
          <button type="button" className="link" onClick={() => abrir('termo')}>
            {T.t('notice.termo')}
          </button>
          <Botao tamanho="sm" onClick={() => mudarEstado((e) => ({ ...e, notice: true }))}>
            {T.t('notice.ok')}
          </Botao>
        </span>
      </div>
    </div>
  )
}
