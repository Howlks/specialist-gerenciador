'use client'
// Setup link (/pack?c=SA-...) to send to someone; copied right away. Whoever opens it sees the pack before anything
// goes into their setup (docs/specs/site/shared-pack.md R7).
import { useEffect, useRef } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { copy } from '@/lib/external-scripts'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { SaveToDrive } from '../drive/DriveButtons'
import s from './MySetup.module.css'

/** The shared pack page of a code: `<origin>/pack?c=<code>`. */
export const packLinkOf = (code: string, origin: string) => `${origin}/pack?c=${encodeURIComponent(code)}`

export function Share({ code }: { code: string }) {
  const T = useT()
  const notify = useToast()
  const field = useRef<HTMLInputElement>(null)
  const link = packLinkOf(code, location.origin)
  const copyLink = () => void copy(link, field.current).then((r) => notify(T.t(r === 'ok' ? 'copy.ok' : r === 'selecionado' ? 'copy.sel' : 'copy.fail')))
  // copies as soon as the box appears
  useEffect(copyLink, [link])
  return (
    <div className={s.share}>
      <input ref={field} readOnly value={link} aria-label={T.t('share.link')} />
      <Button size="sm" icon="copy" onClick={copyLink}>
        {T.t('share.copyLink')}
      </Button>
      <span className="note">{T.t('share.linkNote')}</span>
      {/* Only with the Drive share on and the account connected (site/drive-share.md R1, R4). */}
      <SaveToDrive code={code} link={link} />
    </div>
  )
}
