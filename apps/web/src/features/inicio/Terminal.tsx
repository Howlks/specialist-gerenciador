'use client'
// "No terminal também": o CLI no npm (só quando a versão 3 já está publicada) e o Pro (só com o link no config).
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
  const { npm, pro } = config
  if (!npm.versao && !pro.proUrl) return null
  return (
    <Secao id="terminal" titulo={T.t(npm.versao ? 'home.casaH' : 'casa.proH')}>
      <div className={s.casa}>
        <div>
          <Tag tipo="casa">{T.t('tag.house')}</Tag>
          <h3>{npm.versao ? T.t('casa.h') : pro.nome || T.t('casa.proH')}</h3>
          <p className={`note ${s.texto}`}>{[npm.versao ? T.t('casa.p') : '', pro.proUrl ? T.t('casa.pro') : ''].filter(Boolean).join(' ')}</p>
          <div className={`row-btns ${s.botoes}`}>
            {pro.proUrl && (
              <Botao variante="pri" href={pro.proUrl} externo>
                {T.t('casa.proBtn') + (pro.proPreco ? ` · ${pro.proPreco}` : '')}
              </Botao>
            )}
            {temApoio(config) && (
              <Botao icone="heart" onClick={() => abrir('apoio')}>
                {T.t('apoio.btn')}
              </Botao>
            )}
            <Botao href="/como-funciona">{T.t('nav.como')}</Botao>
          </div>
        </div>
        {npm.versao && <pre className={s.term}>{COMANDOS[T.lang].map((c) => `npx specialist-agent ${c}`).join('\n')}</pre>}
      </div>
    </Secao>
  )
}
