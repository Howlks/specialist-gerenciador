'use client'
// Cartão do Specialist Agent: o comando de instalação e, para quem já instalou, o link que abre o gerenciador
// (com o plano destes itens). Sem pacote publicado, mostra só o caminho pelo terminal (nunca "em breve").
import { useConfig } from '@/lib/config-contexto'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { useMontado } from '@/lib/useMontado'
import { Botao } from '@/components/Botao'
import { sistemaDoNavegador } from '../meu-pc/deteccao'
import { ComandoInstalar } from './ComandoInstalar'
import { FalhaUmClique, useUmClique } from './LinksApp'
import { enderecoGerenciador, linkInstalar, linkSetup, temAgente } from './links'
import s from './CartaoApp.module.css'

/** "Já tem o Specialist Agent?": abre o gerenciador numa aba nova (ele mostra o plano e pede confirmação). */
export function AbrirGerenciador({ ids }: { ids: readonly string[] }) {
  const T = useT()
  const { app, marca } = useConfig()
  const { tentar, falha, abrindo } = useUmClique()
  const href = ids.length ? (ids.length > 30 ? linkSetup(ids, marca.prefixoCodigo, app.porta) : linkInstalar(ids, app.porta)) : enderecoGerenciador(app.porta)
  return (
    <div className={s.tem}>
      <span className="lbl">{T.t('app.haveQ')}</span>
      <div className="row-btns">
        {ids.length > 0 && (
          <Botao tamanho="sm" variante="pri" icone="app" onClick={() => void tentar('instalar', ids)} disabled={abrindo}>
            {T.t('uc.install')}
          </Botao>
        )}
        <Botao tamanho="sm" icone={ids.length ? 'ext' : 'app'} href={href} externo>
          {T.t(ids.length ? 'app.openWith' : 'app.open')}
        </Botao>
      </div>
      <FalhaUmClique falha={falha} />
      <p className="note">{T.t(ids.length ? 'uc.note' : 'app.openNote')}</p>
    </div>
  )
}

export function CartaoApp({ ids }: { ids: readonly string[] }) {
  const T = useT()
  const { app } = useConfig()
  const { pc } = useEstado()
  const navegador = useMontado() ? sistemaDoNavegador() : ''
  if (!temAgente(app)) return null
  if (pc.os === 'mobile' || navegador === 'mobile') return <p className="note">{T.t('app.mobile')}</p>
  return (
    <div className={s.cartao}>
      <div className={s.cab}>
        <b>{T.t('app.cardH')}</b>
      </div>
      <p className="note">{T.t('app.cardSub')}</p>
      <ComandoInstalar />
      <AbrirGerenciador ids={ids} />
    </div>
  )
}
