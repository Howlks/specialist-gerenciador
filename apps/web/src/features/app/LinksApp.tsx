'use client'
// "Já tem o Specialist Agent? Abrir no gerenciador · Como instalar": atalhos embaixo de itens e packs.
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Icone } from '@/components/Icone'
import { useJanelas } from '../janelas/JanelasProvider'
import { linkInstalar } from './links'
import s from './LinksApp.module.css'

export function LinksApp({ ids, pergunta }: { ids: readonly string[]; pergunta?: boolean }) {
  const T = useT()
  const { abrir } = useJanelas()
  const { app } = useConfig()
  return (
    <div className={s.links}>
      {pergunta && <span className="note">{T.t('app.haveQ')}</span>}
      <a className="link" href={linkInstalar(ids, app.porta)} target="_blank" rel="noopener">
        <Icone nome="app" />
        {T.t('app.openWith')}
      </a>
      <button type="button" className="link" onClick={() => abrir('app')}>
        <Icone nome="terminal" />
        {T.t('app.howShort')}
      </button>
    </div>
  )
}
