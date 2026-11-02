'use client'
// "Já tem o app? Abrir no app · Baixar o app": atalhos para quem ainda não conectou o app ao site.
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Icone } from '@/components/Icone'
import { useToast } from '@/components/Toast'
import { useJanelas } from '../janelas/JanelasProvider'
import { linkInstalar, temDownload } from './links'
import s from './LinksApp.module.css'

export function LinksApp({ ids, pergunta }: { ids: readonly string[]; pergunta?: boolean }) {
  const T = useT()
  const avisar = useToast()
  const { abrir } = useJanelas()
  const { app } = useConfig()
  return (
    <div className={s.links}>
      {pergunta && <span className="note">{T.t('app.haveQ')}</span>}
      <a className="link" href={linkInstalar(ids)} onClick={() => avisar(T.t('app.opening'), 5000)}>
        <Icone nome="app" />
        {T.t('app.open')}
      </a>
      {temDownload(app.downloads) && (
        <button type="button" className="link" onClick={() => abrir('app')}>
          <Icone nome="dl" />
          {T.t('app.getShort')}
        </button>
      )}
    </div>
  )
}
