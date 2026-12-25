'use client'
// Send and open a pack through Google Drive (docs/specs/site/drive-share.md). Both buttons only exist with the feature
// configured and the account connected; the drive.file access is asked in the click, never before.
import { useCallback, useEffect, useState } from 'react'
import { useSiteRouter } from '@/lib/i18n/site-path'
import { isAccountError } from '@specialist-agent/sync/google'
import { findCode } from '@/lib/codes'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Key } from '@/lib/i18n/texts'
import { Button } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { useAccount } from '../account/AccountProvider'
import { DriveBlockedError, type DriveFile } from './drive-file'

type Translator = ReturnType<typeof useT>

/** The text of the file saved in Drive: the pack link first, so the reader finds it, then the code (R4). */
export function packFileText(T: Translator, link: string, code: string): string {
  return [T.t('drive.fileTitle'), '', T.t('drive.fileOpen'), link, '', T.t('drive.fileOr'), `${T.t('drive.fileCode')} ${code}`, ''].join('\n')
}

/** The error toast of a Drive action (R7). */
function useDriveError() {
  const T = useT()
  const notify = useToast()
  return useCallback(
    (e: unknown) => {
      const code = e instanceof DriveBlockedError ? 'blocked' : isAccountError(e) ? (e.code === 'timeout' ? 'network' : e.code) : 'google'
      const key = ['blocked', 'canceled', 'denied', 'network', 'signed-out'].includes(code) ? code : 'google'
      notify(T.t(`drive.error.${key}` as Key), 6000)
    },
    [T, notify],
  )
}

/** While the Google window, the Picker or the file run: the button says it is busy and a short status is read out (R4, R5). */
function Busy({ busy }: { busy: boolean }) {
  const T = useT()
  return (
    <span className={busy ? 'note' : 'sr'} role="status" aria-live="polite">
      {busy ? T.t('drive.busy') : ''}
    </span>
  )
}

/** "Salvar no Google Drive", in the Share box: creates the file with the link and opens it in Drive (R4). */
export function SaveToDrive({ code, link }: { code: string; link: string }) {
  const T = useT()
  const notify = useToast()
  const { user, driveFile } = useAccount()
  const fail = useDriveError()
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState('')
  useEffect(() => {
    // Another account (or none): the link of the file the last one saved goes away too (R3).
    setSaved('')
    void driveFile?.prepare().catch(() => undefined)
  }, [driveFile])
  if (!driveFile || !user) return null
  // Called right in the click: the Google window cannot wait for anything before it.
  const save = () => {
    setBusy(true)
    driveFile
      .save({ name: T.t('drive.fileName'), text: packFileText(T, link, code) }, user.email)
      .then(
        (r) => {
          setSaved(r.link)
          notify(T.t('drive.saved'))
          try {
            window.open(r.link, '_blank', 'noopener')
          } catch {
            // blocked: the link below stays
          }
        },
        fail,
      )
      .finally(() => setBusy(false))
  }
  return (
    <>
      <Button size="sm" icon="share" onClick={save} disabled={busy} aria-busy={busy}>
        {T.t('drive.save')}
      </Button>
      <Busy busy={busy} />
      {saved && (
        <a className="link" href={saved} target="_blank" rel="noopener noreferrer">
          {T.t('drive.openSaved')}
        </a>
      )}
    </>
  )
}

/**
 * "Abrir um pack do Drive": the Picker, then the first valid code of the picked file goes to `onCode` (R5, R6).
 * Without `onCode` (on /packs), the code opens its preview on /pack?c=<code>.
 */
export function OpenFromDrive({ onCode }: { onCode?: (code: string) => void }) {
  const { user, driveFile } = useAccount()
  if (!driveFile || !user) return null
  return onCode ? <PickButton driveFile={driveFile} email={user.email} onCode={onCode} /> : <PickToPackPage driveFile={driveFile} email={user.email} />
}

/** The router only exists here, so a page without the feature never needs it. */
function PickToPackPage({ driveFile, email }: { driveFile: DriveFile; email: string }) {
  const router = useSiteRouter()
  return <PickButton driveFile={driveFile} email={email} onCode={(code) => router.push(`/pack?c=${encodeURIComponent(code)}`)} />
}

function PickButton({ driveFile, email, onCode }: { driveFile: DriveFile; email: string; onCode: (code: string) => void }) {
  const T = useT()
  const notify = useToast()
  const fail = useDriveError()
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void driveFile.prepare().catch(() => undefined)
  }, [driveFile])
  const open = () => {
    setBusy(true)
    driveFile
      .pick({ locale: T.lang === 'en' ? 'en' : 'pt-BR', title: T.t('drive.pickTitle') }, email)
      .then((text) => {
        // The Picker closed: nothing happens.
        if (text === null) return
        const code = findCode(text)
        if (code) onCode(code)
        else notify(T.t('drive.noCode'), 6000)
      }, fail)
      .finally(() => setBusy(false))
  }
  return (
    <div className="row-btns">
      <Button icon="dl" onClick={open} disabled={busy} aria-busy={busy}>
        {T.t('drive.open')}
      </Button>
      <Busy busy={busy} />
    </div>
  )
}
