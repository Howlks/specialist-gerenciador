'use client'
// Setup link (/pack?c=SA-...) to send to someone; copied right away. Whoever opens it sees the pack before anything
// goes into their setup (docs/specs/site/shared-pack.md R7). The box also has an optional name for the link, the
// networks and the way to the community showcase (docs/specs/site/setup-code-and-sharing.md R18, R19).
import { useEffect, useRef, useState } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { copy } from '@/lib/external-scripts'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { SubmitButton } from '../community/SubmitButton'
import { SaveToDrive } from '../drive/DriveButtons'
import { LINK_NAME_MAX, cleanLinkName, packLinkOf } from '../share/pack-link'
import { ShareRow } from '../share/ShareRow'
import s from './MySetup.module.css'

export { packLinkOf }

export function Share({ code }: { code: string }) {
  const T = useT()
  const notify = useToast()
  const field = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const link = packLinkOf(code, location.origin, name)
  const copyLink = () => void copy(link, field.current).then((r) => notify(T.t(r === 'ok' ? 'copy.ok' : r === 'selecionado' ? 'copy.sel' : 'copy.fail')))
  // Copies as soon as the box appears and on each change of the setup, never while the name is being typed.
  useEffect(copyLink, [code])
  return (
    <div className={s.shareBox}>
      <div className={s.share}>
        <input ref={field} readOnly value={link} aria-label={T.t('share.link')} />
        <Button size="sm" icon="copy" onClick={copyLink}>
          {T.t('share.copyLink')}
        </Button>
        <span className="note">{T.t('share.linkNote')}</span>
        {/* Only with the Drive share on and the account connected (site/drive-share.md R1, R4). */}
        <SaveToDrive code={code} link={link} />
      </div>
      <label className={s.shareName}>
        <span>{T.t('share.nameL')}</span>
        <input value={name} maxLength={LINK_NAME_MAX} autoComplete="off" placeholder={T.t('share.namePh')} onChange={(e) => setName(e.target.value)} />
      </label>
      <ShareRow url={link} name={cleanLinkName(name) || T.t('share.mySetup')} />
      <div className="row-btns">
        <SubmitButton />
        <span className="note">{T.t('comm.sendNote')}</span>
      </div>
    </div>
  )
}
