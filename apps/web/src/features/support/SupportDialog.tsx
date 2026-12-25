'use client'
// Support: Pix (with QR code) and GitHub Sponsors. In Portuguese Pix comes first; in English, GitHub Sponsors.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useLocalPath } from '@/lib/i18n/site-path'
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
  const { funding } = useConfig()
  const [qr, setQr] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const code = pixPayload(funding.pix)
  useEffect(() => {
    makeQR(code).then(setQr, () => setQr(''))
  }, [code])
  return (
    <div className={s.pix}>
      {qr && <img alt={T.t('support.qrAlt')} src={qr} />}
      <div className={s.pixText}>
        <b>{T.t('support.pixT')}</b>
        <span className="note">{T.t('support.pixNote')}</span>
        <textarea ref={field} rows={4} readOnly aria-label={T.t('support.pixAria')} value={code} />
        <Button size="sm" icon="copy" onClick={() => void copy(code, field.current).then((r) => notify(T.t(r === 'ok' ? 'copy.ok' : 'copy.sel')))}>
          {T.t('support.pixCopy')}
        </Button>
        <span className="note">{T.t('support.pixKey', { x: funding.pix.key })}</span>
      </div>
    </div>
  )
}

export function SupportDialog() {
  const T = useT()
  const { current, close } = useWindows()
  const { funding } = useConfig()
  const gh: ReactNode = funding.githubSponsors ? (
    <>
      <Button variant="pri" icon="heart" href={`https://github.com/sponsors/${encodeURIComponent(funding.githubSponsors)}`} external>
        {T.t('support.gh')}
      </Button>
      <p className="note">{T.t('support.ghNote')}</p>
    </>
  ) : null
  const pix = funding.pix.key ? <Pix /> : null
  return (
    <Dialog open={current === 'support'} onClose={close} title={T.t('support.h')}>
      <p className="note">{T.t('support.note')}</p>
      <div className={s.body}>
        {T.en ? gh : pix}
        {T.en ? pix : gh}
        {funding.others.map((o) => (
          <Button key={o.url} icon="ext" href={o.url} external>
            {o.name || T.t('support.other')}
          </Button>
        ))}
        <a className="link" href={useLocalPath()('/support')} onClick={close}>
          {T.t('support.page')}
        </a>
      </div>
    </Dialog>
  )
}
