'use client'
// Support: Pix (with QR code) and GitHub Sponsors. In Portuguese Pix comes first; in English, GitHub Sponsors.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { copy, makeQR } from '@/lib/external-scripts'
import { Button } from '@/components/Button'
import { Dialog } from '@/components/Dialog'
import { useToast } from '@/components/Toast'
import { useWindows } from '../windows/WindowsProvider'
import { pixPayload } from './pix'
import s from './SupportDialog.module.css'

export function Pix() {
  const T = useT()
  const notify = useToast()
  const { apoio } = useConfig()
  const [qr, setQr] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const code = pixPayload(apoio.pix)
  useEffect(() => {
    makeQR(code).then(setQr, () => setQr(''))
  }, [code])
  return (
    <div className={s.pix}>
      {qr && <img alt={T.t('apoio.qrAlt')} src={qr} />}
      <div className={s.pixTexto}>
        <b>{T.t('apoio.pixT')}</b>
        <span className="note">{T.t('apoio.pixNote')}</span>
        <textarea ref={field} rows={4} readOnly aria-label={T.t('apoio.pixAria')} value={code} />
        <Button tamanho="sm" icone="copy" onClick={() => void copy(code, field.current).then((r) => notify(T.t(r === 'ok' ? 'copy.ok' : 'copy.sel')))}>
          {T.t('apoio.pixCopy')}
        </Button>
        <span className="note">{T.t('apoio.pixKey', { x: apoio.pix.chave })}</span>
      </div>
    </div>
  )
}

export function SupportDialog() {
  const T = useT()
  const { janela, fechar } = useWindows()
  const { apoio } = useConfig()
  const gh: ReactNode = apoio.githubSponsors ? (
    <>
      <Button variante="pri" icone="heart" href={`https://github.com/sponsors/${encodeURIComponent(apoio.githubSponsors)}`} externo>
        {T.t('apoio.gh')}
      </Button>
      <p className="note">{T.t('apoio.ghNote')}</p>
    </>
  ) : null
  const pix = apoio.pix.chave ? <Pix /> : null
  const empty = !gh && !pix && !apoio.outros.length
  return (
    <Dialog aberto={janela === 'apoio'} aoFechar={fechar} titulo={T.t('apoio.h')}>
      <p className="note">{T.t('apoio.note')}</p>
      <div className={s.corpo}>
        {T.en ? gh : pix}
        {T.en ? pix : gh}
        {apoio.outros.map((o) => (
          <Button key={o.url} icone="ext" href={o.url} externo>
            {o.nome || T.t('apoio.other')}
          </Button>
        ))}
        {empty && <p className="note">{T.t('apoio.none')}</p>}
        <a className="link" href="/apoie" onClick={fechar}>
          {T.t('apoio.page')}
        </a>
      </div>
    </Dialog>
  )
}
