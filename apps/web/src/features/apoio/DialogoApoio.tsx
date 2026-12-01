'use client'
// Support: Pix (with QR code) and GitHub Sponsors. In Portuguese Pix comes first; in English, GitHub Sponsors.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { copiar, gerarQR } from '@/lib/scripts-externos'
import { Botao } from '@/components/Botao'
import { Dialogo } from '@/components/Dialogo'
import { useToast } from '@/components/Toast'
import { useJanelas } from '../janelas/JanelasProvider'
import { pixPayload } from './pix'
import s from './DialogoApoio.module.css'

export function Pix() {
  const T = useT()
  const avisar = useToast()
  const { apoio } = useConfig()
  const [qr, setQr] = useState('')
  const campo = useRef<HTMLTextAreaElement>(null)
  const codigo = pixPayload(apoio.pix)
  useEffect(() => {
    gerarQR(codigo).then(setQr, () => setQr(''))
  }, [codigo])
  return (
    <div className={s.pix}>
      {qr && <img alt={T.t('apoio.qrAlt')} src={qr} />}
      <div className={s.pixTexto}>
        <b>{T.t('apoio.pixT')}</b>
        <span className="note">{T.t('apoio.pixNote')}</span>
        <textarea ref={campo} rows={4} readOnly aria-label={T.t('apoio.pixAria')} value={codigo} />
        <Botao tamanho="sm" icone="copy" onClick={() => void copiar(codigo, campo.current).then((r) => avisar(T.t(r === 'ok' ? 'copy.ok' : 'copy.sel')))}>
          {T.t('apoio.pixCopy')}
        </Botao>
        <span className="note">{T.t('apoio.pixKey', { x: apoio.pix.chave })}</span>
      </div>
    </div>
  )
}

export function DialogoApoio() {
  const T = useT()
  const { janela, fechar } = useJanelas()
  const { apoio } = useConfig()
  const gh: ReactNode = apoio.githubSponsors ? (
    <>
      <Botao variante="pri" icone="heart" href={`https://github.com/sponsors/${encodeURIComponent(apoio.githubSponsors)}`} externo>
        {T.t('apoio.gh')}
      </Botao>
      <p className="note">{T.t('apoio.ghNote')}</p>
    </>
  ) : null
  const pix = apoio.pix.chave ? <Pix /> : null
  const vazio = !gh && !pix && !apoio.outros.length
  return (
    <Dialogo aberto={janela === 'apoio'} aoFechar={fechar} titulo={T.t('apoio.h')}>
      <p className="note">{T.t('apoio.note')}</p>
      <div className={s.corpo}>
        {T.en ? gh : pix}
        {T.en ? pix : gh}
        {apoio.outros.map((o) => (
          <Botao key={o.url} icone="ext" href={o.url} externo>
            {o.nome || T.t('apoio.other')}
          </Botao>
        ))}
        {vazio && <p className="note">{T.t('apoio.none')}</p>}
        <a className="link" href="/apoie" onClick={fechar}>
          {T.t('apoio.page')}
        </a>
      </div>
    </Dialogo>
  )
}
