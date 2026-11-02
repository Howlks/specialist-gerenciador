'use client'
// Terceiro cartão do início: o app (conectado ou para baixar) ou, sem instalador publicado, o caminho dos
// scripts e do terminal.
import { useConfig } from '@/lib/config-contexto'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { useMontado } from '@/lib/useMontado'
import { Botao } from '@/components/Botao'
import { pelaLoja, temDownload, urlDownload } from '../app-ponte/links'
import { usePonte } from '../app-ponte/PonteProvider'
import { sistemaDownload } from '../app-ponte/useTemApp'
import { useJanelas } from '../janelas/JanelasProvider'
import { sistemaDoNavegador } from '../meu-pc/deteccao'
import { CartaoRapido, classesRapido as q } from './CartaoRapido'

function AppConectado() {
  const T = useT()
  const ponte = usePonte()
  const { abrir } = useJanelas()
  const itens = Object.values(ponte.itens)
  return (
    <CartaoRapido icone="app" titulo={T.t('app.cardH')}>
      <p className={q.sub}>
        <span className={q.ponto} />
        {T.t('app.connectedV', { v: ponte.info?.versao || '?' })}
      </p>
      <p className="note">{T.t('qa.appItems', { n: itens.length, u: itens.filter((x) => x.status === 'atualizar').length })}</p>
      <div className={`row-btns ${q.pe}`}>
        <Botao tamanho="sm" onClick={() => abrir('app')}>
          {T.t('ab.details')}
        </Botao>
      </div>
    </CartaoRapido>
  )
}

function BaixarApp() {
  const T = useT()
  const { app } = useConfig()
  const { pc } = useEstado()
  const { abrir } = useJanelas()
  const navegador = useMontado() ? sistemaDoNavegador() : ''
  const os = sistemaDownload(pc.os, navegador)
  const url = pc.os === 'mobile' || navegador === 'mobile' ? '' : urlDownload(app.downloads, os, pc.brand === 'intel' || pc.brand === 'amd')
  return (
    <CartaoRapido icone="app" titulo={T.t('app.cardH')}>
      <p className="note">{T.t('qa.appSub')}</p>
      <div className={`row-btns ${q.pe}`}>
        {url ? (
          <Botao tamanho="sm" variante="pri" icone="dl" href={url}>
            {pelaLoja(app.downloads, os) ? T.t('hero.ctaLoja') : T.t('hero.ctaApp', { os: T.osN(os) })}
          </Botao>
        ) : (
          <Botao tamanho="sm" onClick={() => abrir('app')}>
            {T.t('qa.appSee')}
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
          <pre className={q.cmd}>npx specialist-agent</pre>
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
  const ponte = usePonte()
  const { app } = useConfig()
  if (ponte.on) return <AppConectado />
  return temDownload(app.downloads) ? <BaixarApp /> : <SemApp />
}
