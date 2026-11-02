'use client'
// Cartão do app: instalar pelo app conectado, baixar o instalador ou conectar quem já tem.
// Sem instalador publicado, mostra só o "Já tem o app?" (nunca um botão desligado ou "em breve").
import { useConfig } from '@/lib/config-contexto'
import { useEstado } from '@/lib/estado'
import { hora } from '@/lib/formato'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { useMontado } from '@/lib/useMontado'
import { Rico } from '@/lib/i18n/Rico'
import { Botao } from '@/components/Botao'
import { useToast } from '@/components/Toast'
import { sistemaDoNavegador } from '../meu-pc/deteccao'
import { alternativas, linkSetup, pelaLoja, temDownload, urlDownload } from './links'
import { usePonte } from './PonteProvider'
import { sistemaDownload } from './useTemApp'
import s from './CartaoApp.module.css'

function Conectado({ ids }: { ids: readonly string[] }) {
  const T = useT()
  const ponte = usePonte()
  return (
    <div className={`${s.cartao} ${s.ligado}`}>
      <div className={s.cab}>
        <span className={s.ponto} />
        <b>{T.t('app.connectedV', { v: ponte.info?.versao || '?' })}</b>
      </div>
      {ids.length ? (
        <Botao variante="pri" tamanho="big" icone="app" sub={T.tn('app.nItems', ids.length)} onClick={() => void ponte.enviar(ids)}>
          {T.t('app.installWith')}
        </Botao>
      ) : (
        <p className="note">{T.t('app.nothingToInstall')}</p>
      )}
      <p className="note">{T.t('app.confirmNote')}</p>
    </div>
  )
}

function JaTemApp({ ids }: { ids: readonly string[] }) {
  const T = useT()
  const avisar = useToast()
  const ponte = usePonte()
  const { marca } = useConfig()
  if (!ids.length && !ponte.liberada) return null
  return (
    <div className={s.tem}>
      <span className="lbl">{T.t('app.haveQ')}</span>
      <div className="row-btns">
        {ids.length > 0 && (
          <Botao tamanho="sm" icone="app" href={linkSetup(ids, marca.prefixoCodigo)} onClick={() => avisar(T.t('app.opening'), 5000)}>
            {T.t('app.open')}
          </Botao>
        )}
        {ponte.liberada && (
          <Botao tamanho="sm" icone="link" disabled={ponte.conectando} onClick={() => void ponte.conectar(true)}>
            {T.t(ponte.conectando ? 'app.connecting' : 'app.connect')}
          </Botao>
        )}
      </div>
      {ponte.liberada && <p className="note">{T.t('app.permNote')}</p>}
    </div>
  )
}

function Download() {
  const T = useT()
  const { app } = useConfig()
  const { pc } = useEstado()
  const navegador = useMontado() ? sistemaDoNavegador() : ''
  if (pc.os === 'mobile' || navegador === 'mobile') return <p className="note">{T.t('app.mobile')}</p>
  const os = sistemaDownload(pc.os, navegador)
  const intel = pc.brand === 'intel' || pc.brand === 'amd'
  const url = urlDownload(app.downloads, os, intel)
  const loja = pelaLoja(app.downloads, os)
  const outros = alternativas(app.downloads, os, intel)
  return (
    <>
      {url && (
        <Botao variante="pri" tamanho="big" icone="dl" href={url} sub={T.t(loja ? 'app.for.loja' : `app.for.${os}`)}>
          {T.t('app.get')}
        </Botao>
      )}
      {outros.length > 0 && (
        <p className="note">
          {T.t('app.also')}{' '}
          {outros.map((o, i) => (
            <span key={o.tipo}>
              {i > 0 && ' · '}
              <a href={o.url} rel="noopener">{T.t(`app.alt.${o.tipo}`)}</a>
            </span>
          ))}
        </p>
      )}
      <details className={s.ajuda}>
        <summary>{T.t('app.unsignedQ')}</summary>
        <p>{T.t('app.unsignedWhy')}</p>
        <p><Rico texto={T.t(app.downloads.loja ? 'app.unsignedWinLoja' : 'app.unsignedWin')} /></p>
        <p><Rico texto={T.t('app.unsignedMac')} /></p>
      </details>
    </>
  )
}

export function CartaoApp({ ids }: { ids: readonly string[] }) {
  const T = useT()
  const ponte = usePonte()
  const { app } = useConfig()
  if (ponte.on) return <Conectado ids={ids} />
  if (!temDownload(app.downloads)) {
    if (!ids.length && !ponte.liberada) return null
    return (
      <div className={s.cartao}>
        <JaTemApp ids={ids} />
      </div>
    )
  }
  return (
    <div className={s.cartao}>
      <div className={s.cab}>
        <b>{T.t('app.cardH')}</b>
      </div>
      <p className="note">{T.t('app.cardSub')}</p>
      <Download />
      <JaTemApp ids={ids} />
    </div>
  )
}

export function StatusApp() {
  const T = useT()
  const ponte = usePonte()
  const avisar = useToast()
  const itens = Object.values(ponte.itens)
  return (
    <div className={`${s.cartao} ${s.ligado}`}>
      <div className={s.cab}>
        <span className={s.ponto} />
        <b>{T.t('app.connectedV', { v: ponte.info?.versao || '?' })}</b>
      </div>
      <dl className="kv">
        <dt>{T.t('app.st.items')}</dt>
        <dd>{itens.length}</dd>
        <dt>{T.t('app.st.updates')}</dt>
        <dd>{itens.filter((x) => x.status === 'atualizar').length}</dd>
        <dt>{T.t('app.lastSync')}</dt>
        <dd>{hora(ponte.lidoEm, T.lang)}</dd>
      </dl>
      <div className="row-btns">
        <Botao tamanho="sm" icone="refresh" onClick={() => void ponte.reler().then((ok) => avisar(T.t(ok ? 'app.refreshed' : 'app.sendFail')))}>
          {T.t('app.refresh')}
        </Botao>
        <Botao tamanho="sm" onClick={ponte.desconectar}>
          {T.t('app.disconnect')}
        </Botao>
      </div>
    </div>
  )
}
