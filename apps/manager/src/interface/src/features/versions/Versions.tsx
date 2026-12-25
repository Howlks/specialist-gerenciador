// Roll back, skip a version and the what's new of an update (in the drawer and in the Queue).
import { useState } from 'react'
import type { Changelog, Entry, ScanState } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { ActionsRow, Note } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { isRefused, nameOf } from '../../state/derived'
import { useActions, useApi, useI18n, useUi } from '../../state/context'
import { ReleaseChanges } from './ReleaseChanges'
import s from './Versions.module.css'

/** What changed in the version: loads only when the user opens it (release notes, the compare link and, for a released commit, R25 to R31). */
export function WhatsNew({ entryKey, name }: { entryKey: string; name?: string }) {
  const { t } = useI18n()
  const api = useApi()
  const [state, setState] = useState<'fechado' | 'carregando' | 'pronto'>('fechado')
  const [log, setLog] = useState<Changelog | null>(null)
  const toggleOpen = (open: boolean) => {
    if (!open || state !== 'fechado') return
    setState('carregando')
    api.changelog(entryKey).then(
      (c) => (setLog(c), setState('pronto')),
      () => setState('pronto'),
    )
  }
  return (
    <details className={s.changes} onToggle={(ev) => toggleOpen((ev.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        {t('cl.h')}
        {name ? `: ${name}` : ''}
      </summary>
      {state === 'carregando' && (
        <p className={s.note}>
          <Spinner /> {t('cl.loading')}
        </p>
      )}
      {state === 'pronto' && (
        <div className={s.body}>
          {log?.release && <ReleaseChanges view={log.release} />}
          {log?.title && <b>{log.title}</b>}
          {log?.notes ? <pre className={s.notes}>{log.notes}</pre> : !log?.release && <p className={s.note}>{t('cl.none')}</p>}
          <ActionsRow>
            {log?.compare && <ExternalLink href={log.compare}>{t('cl.compare')}</ExternalLink>}
            {log?.url && <ExternalLink href={log.url}>{t('cl.release')}</ExternalLink>}
          </ActionsRow>
        </div>
      )}
    </details>
  )
}

/** Whether the version actions have something to show for this entry (the drawer hides an empty "Instalar" tab). */
export function hasVersionActions(scan: Pick<ScanState, 'previous' | 'statuses'>, entryKey: string) {
  const info = scan.statuses[entryKey]
  return !!scan.previous?.[entryKey] || (info?.status === 'update' && !!info.latest) || !!info?.ignored
}

/** In the drawer: roll back and skip the new version (or warn again). What the team policy refuses does not roll back. */
export function VersionActions({ entry }: { entry: Entry }) {
  const { t } = useI18n()
  const a = useActions()
  const entryKey = entry.key
  const prev = useUi((st) => (isRefused(st.scan, entry) ? undefined : st.scan.previous?.[entryKey]))
  const info = useUi((st) => st.scan.statuses[entryKey])
  const newVersion = info?.status === 'update' ? info.latest : undefined
  if (!prev && !newVersion && !info?.ignored) return null
  return (
    <div className={s.actions}>
      {info?.ignored && <Note icon="info">{t('ig.badge', info.ignored)}</Note>}
      <ActionsRow>
        {prev && (
          <Button icon="refresh" onClick={() => a.askRollback(entryKey)}>
            {t('rb.action')}
          </Button>
        )}
        {newVersion && (
          <Button variant="ghost" onClick={() => void a.ignoreVersion(entryKey, newVersion, t('ig.ignored', newVersion))}>
            {t('ig.action', newVersion)}
          </Button>
        )}
        {info?.ignored && (
          <Button variant="ghost" onClick={() => void a.ignoreVersion(entryKey, null, '')}>
            {t('ig.undo')}
          </Button>
        )}
      </ActionsRow>
      {newVersion && <WhatsNew entryKey={entryKey} />}
    </div>
  )
}

/** Confirm before rolling back: says to which version, from when, the plan code and whether it is a manual step. */
export function RollbackModal({ entryKey }: { entryKey: string }) {
  const i18n = useI18n()
  const { t, rel } = i18n
  const a = useActions()
  const entries = useUi((st) => st.scan.entries)
  const byId = useUi((st) => st.byId)
  const prev = useUi((st) => st.scan.previous?.[entryKey])
  const e = entries.find((x) => x.key === entryKey)
  if (!e || !prev) return null
  const target = prev.version || prev.commit?.slice(0, 7) || ''
  return (
    <Modal labelledBy="rb-h" width={480} onClose={a.closeModal}>
      <ModalHeader id="rb-h" title={t('rb.title', nameOf(e, entries, byId, i18n))} sub={t('rb.sub', target, rel(prev.at))} />
      <ModalBody>
        {prev.how === 'page' && <Note icon="hand">{t('rb.manual')}</Note>}
        {prev.code && <p className={s.code}>{t('rb.code', prev.code)}</p>}
      </ModalBody>
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="pri" icon="refresh" onClick={() => void a.confirmRollback(t('toast.queued'))}>
          {t('rb.action')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
