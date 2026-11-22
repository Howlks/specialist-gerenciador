'use client'
// "No terminal também": o CLI no npm, só quando a versão 3 já está publicada.
import { temApoio } from '@/lib/config'
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { Secao } from '@/components/Secao'
import { Tag } from '@/components/Tag'
import { useJanelas } from '../janelas/JanelasProvider'
import s from './Terminal.module.css'

const COMANDOS = { pt: ['catalogo', 'combos', 'instalar agentes-jogo', 'pc'], en: ['catalog', 'packs', 'install agentes-jogo', 'pc'] }

export function Terminal() {
  const T = useT()
  const config = useConfig()
  const { abrir } = useJanelas()
  const { npm } = config
  if (!npm.versao) return null
  return (
    <Secao id="terminal" titulo={T.t('home.casaH')}>
      <div className={s.casa}>
        <div>
          <Tag tipo="casa">{T.t('tag.house')}</Tag>
          <h3>{T.t('casa.h')}</h3>
          <p className={`note ${s.texto}`}>{T.t('casa.p')}</p>
          <div className={`row-btns ${s.botoes}`}>
            {temApoio(config) && (
              <Botao icone="heart" onClick={() => abrir('apoio')}>
                {T.t('apoio.btn')}
              </Botao>
            )}
            <Botao href="/como-funciona">{T.t('nav.como')}</Botao>
          </div>
        </div>
        <pre className={s.term}>{COMANDOS[T.lang].map((c) => `specialist-gerenciador ${c}`).join('\n')}</pre>
      </div>
    </Secao>
  )
}
