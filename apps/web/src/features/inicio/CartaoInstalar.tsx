'use client'
// Terceiro cartão do início: o comando que instala o Specialist Agent ou, sem o agente publicado,
// o caminho dos scripts e do terminal.
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { ComandoInstalar } from '../app/ComandoInstalar'
import { enderecoGerenciador, temAgente } from '../app/links'
import { useNoCelular } from '../app/useTemApp'
import { useJanelas } from '../janelas/JanelasProvider'
import { CartaoRapido, classesRapido as q } from './CartaoRapido'

function InstalarAgente() {
  const T = useT()
  const { app } = useConfig()
  const { abrir } = useJanelas()
  const celular = useNoCelular()
  return (
    <CartaoRapido icone="app" titulo={T.t('app.cardH')}>
      <p className="note">{T.t('qa.appSub')}</p>
      <ComandoInstalar compacto />
      <div className={`row-btns ${q.pe}`}>
        <Botao tamanho="sm" onClick={() => abrir('app')}>
          {T.t('qa.appSee')}
        </Botao>
        {!celular && (
          <Botao tamanho="sm" icone="app" href={enderecoGerenciador(app.porta)} externo>
            {T.t('qa.appOpen')}
          </Botao>
        )}
      </div>
    </CartaoRapido>
  )
}
function SemApp() {
  const T = useT()
  const { npm } = useConfig()
  return (
    <CartaoRapido icone="dl" titulo={T.t('qa.instH')}>
      <p className="note">{T.t('qa.instSub')}</p>
      {npm.versao && (
        <>
          <span className="note">{T.t('qa.instCli')}</span>
          <pre className={q.cmd}>specialist-gerenciador abrir</pre>
        </>
      )}
      <div className={`row-btns ${q.pe}`}>
        <Botao tamanho="sm" variante="pri" href="/setup">
          {T.t('qa.instBtn')}
        </Botao>
      </div>
    </CartaoRapido>
  )
}

export function CartaoInstalar() {
  const { app } = useConfig()
  return temAgente(app) ? <InstalarAgente /> : <SemApp />
}
