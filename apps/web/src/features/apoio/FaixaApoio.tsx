'use client'
import { temApoio } from '@/lib/config'
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { useJanelas } from '../janelas/JanelasProvider'
import s from './FaixaApoio.module.css'

/** "Gostou do Specialist Agent?" no fim do início. Só aparece com Pix, GitHub Sponsors ou outro apoio no config. */
export function FaixaApoio() {
  const T = useT()
  const config = useConfig()
  const { abrir } = useJanelas()
  if (!temApoio(config)) return null
  return (
    <div className={s.faixa}>
      <div>
        <b>{T.t('home.apoioH')}</b>
        <p className="note">{T.t('home.apoioSub')}</p>
      </div>
      <Botao variante="pri" icone="heart" onClick={() => abrir('apoio')}>
        {T.t('apoio.btn')}
      </Botao>
    </div>
  )
}
