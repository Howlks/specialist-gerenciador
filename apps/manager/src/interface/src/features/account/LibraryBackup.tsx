// The library backup in Drive (drive-backup-and-export.md): the part of the account card and the restore view. The
// window only asks; the agent builds the copy, talks to Drive and shows the plan before restoring anything.
import { useState } from 'react'
import type { BackupCopy, BackupErrorCode, BackupResult, RestoreItem } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { ActionsRow, Banner } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { ConnectorsIn } from '../../components/ConnectorsIn'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { useActions, useI18n, useUi } from '../../state/context'
import s from './Account.module.css'

const BACKUP_CODES: readonly BackupErrorCode[] = ['library', 'too-big', 'too-many', 'invalid', 'missing', 'busy', 'jobs', 'files', 'partial', 'private', 'policy']

/** The text of a backup error: the backup's own codes, or else the account's. */
function useErrorText() {
  const { tl } = useI18n()
  return (code: BackupErrorCode) => tl(BACKUP_CODES.includes(code) ? `bk.err.${code}` : `acc.err.${code}`)
}

function useDate() {
  const { locale } = useI18n()
  return (iso: string) => {
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
  }
}

/** What the last backup did: how many items, the size, what stayed out and which connectors lost their secrets. */
function BackupSummary({ result }: { result: BackupResult }) {
  const { t, tl, fmtSize } = useI18n()
  const errorText = useErrorText()
  if (!result.ok) return <Banner tone="warn" icon="alert">{errorText(result.error)}</Banner>
  return (
    <div className={s.backupResult} role="status">
      <p>{t('bk.done', result.items, fmtSize(result.copy.size))}</p>
      {result.leftOut.length > 0 && (
        <>
          <p>{t('bk.leftOut', result.leftOut.length)}</p>
          <ul>
            {result.leftOut.map((l) => (
              <li key={`${l.ai}:${l.id}`}>
                <code>{l.ai ? l.id : t('bk.profiles')}</code> — {tl(`bk.why.${l.reason}`)}
              </li>
            ))}
          </ul>
        </>
      )}
      {result.profilesPrivate > 0 && <p>{t('bk.profPrivate', result.profilesPrivate)}</p>}
      {result.stripped.length > 0 && (
        <>
          <p>{t('bk.strippedTitle')}</p>
          <ul>
            {result.stripped.map((x) => (
              <li key={`${x.ai}:${x.id}`}>
                <code>{x.id}</code> — {x.fields.join(', ')}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

/** "Cópia da biblioteca no Drive" in the account card, signed in only. */
export function LibraryBackup() {
  const { t } = useI18n()
  const a = useActions()
  const accountBusy = useUi((st) => st.account.busy)
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<BackupResult | null>(null)
  async function backupNow() {
    if (sending) return
    setSending(true)
    try {
      const r = await a.backupNow()
      // Without the window key the call comes back empty: the banner already says how to confirm.
      if (r) setResult(r)
    } finally {
      setSending(false)
    }
  }
  return (
    <section className={s.backup} aria-labelledby="bk-h">
      <h3 id="bk-h" className={s.subtitle}>
        {t('bk.title')}
      </h3>
      <p className={s.sub}>{t('bk.sub')}</p>
      <ActionsRow>
        <Button small icon={sending ? undefined : 'up'} disabled={sending || !!accountBusy} onClick={() => void backupNow()}>
          {sending ? <Spinner /> : null}
          {sending ? t('bk.sending') : t('bk.now')}
        </Button>
        <Button small icon="refresh" disabled={sending || !!accountBusy} onClick={() => void a.openRestore()}>
          {t('bk.restore')}
        </Button>
      </ActionsRow>
      {result && <BackupSummary result={result} />}
    </section>
  )
}

function CopyRow({ copy, busy }: { copy: BackupCopy; busy: boolean }) {
  const { t, fmtSize } = useI18n()
  const a = useActions()
  const date = useDate()
  return (
    <li className={s.copy}>
      <span>
        {t('bk.copyLine', copy.computer, date(copy.at), fmtSize(copy.size))}
        {copy.here && <small> · {t('bk.here')}</small>}
      </span>
      <Button small disabled={busy} onClick={() => void a.restorePlan(copy.id)}>
        {t('bk.see')}
      </Button>
    </li>
  )
}

function PlanItem({ item, done = false }: { item: RestoreItem; done?: boolean }) {
  const { t, tl } = useI18n()
  return (
    <li>
      <code>{item.id}</code> — {done && item.status === 'imported' ? t('bk.went') : tl(`bk.st.${item.status}`)}
      {item.error ? `: ${item.error}` : ''}
      {item.fields.length > 0 && item.status === 'imported' && <strong> · {t('bk.fill', item.fields.join(', '))}</strong>}
    </li>
  )
}

/** "Restaurar uma cópia": the list of every copy, then the plan of the one picked, then the confirmation. */
export function RestoreModal() {
  const { t, tl, tx } = useI18n()
  const byId = useUi((st) => st.byId)
  const a = useActions()
  const date = useDate()
  const errorText = useErrorText()
  const m = useUi((st) => st.modal)
  if (m?.type !== 'restore') return null
  const busy = !!m.busy
  const plan = m.plan
  if (plan?.done) {
    // After the real restore: what went in, what failed or was refused and why, the connectors to fill in again and
    // any problem with profiles.json or the router (R14).
    const went = plan.items.filter((i) => i.status === 'imported').length
    const wrong = plan.items.filter((i) => i.status === 'failed' || i.status === 'refused')
    const others = plan.items.filter((i) => i.status !== 'failed' && i.status !== 'refused')
    return (
      <Modal labelledBy="rs-h" width={620} onClose={a.closeModal}>
        <ModalHeader id="rs-h" title={t('bk.resultTitle', plan.copy.computer, date(plan.copy.at))} sub={t('bk.restored', went)} />
        <ModalBody>
          {plan.problem && (
            <Banner tone="warn" icon="alert">
              {t('bk.problem', plan.problem)}
            </Banner>
          )}
          {wrong.length > 0 && (
            <>
              <p>{t('bk.wrong', wrong.length)}</p>
              <ul className={s.plan}>
                {wrong.map((i) => (
                  <PlanItem key={`${i.ai}:${i.id}`} item={i} done />
                ))}
              </ul>
            </>
          )}
          {others.length > 0 && (
            <ul className={s.plan}>
              {others.map((i) => (
                <PlanItem key={`${i.ai}:${i.id}`} item={i} done />
              ))}
            </ul>
          )}
          {plan.profiles === 'written' && <p>{t('bk.profWent')}</p>}
        </ModalBody>
        <ModalFooter>
          <Button variant="pri" onClick={a.closeModal}>
            {t('a.close')}
          </Button>
        </ModalFooter>
      </Modal>
    )
  }
  if (plan) {
    const coming = plan.items.filter((i) => i.status === 'imported').length
    const other = plan.items.filter((i) => i.status === 'different').length
    return (
      <Modal labelledBy="rs-h" width={620} onClose={a.closeModal}>
        <ModalHeader id="rs-h" title={t('bk.planTitle', plan.copy.computer, date(plan.copy.at))} sub={t('bk.planSub')} />
        <ModalBody>
          {m.error && <Banner tone="warn" icon="alert">{errorText(m.error)}</Banner>}
          {plan.risk.length > 0 && (
            <Banner tone="warn" icon="alert">
              {t('w.risk', plan.risk.map((id) => tx(byId[id], 'name') || id).join(', '))}
            </Banner>
          )}
          {plan.changed && !busy && (
            <Banner tone="warn" icon="alert" alert>
              {t('gb.changed')}
            </Banner>
          )}
          {plan.items.length ? (
            <ul className={s.plan}>
              {plan.items.map((i) => (
                <PlanItem key={`${i.ai}:${i.id}`} item={i} />
              ))}
            </ul>
          ) : null}
          {other > 0 && (
            <>
              <p>{t('bk.differentNote')}</p>
              <Button disabled={busy} onClick={() => void a.restoreDifferent()}>
                {t('bk.different', other)}
              </Button>
            </>
          )}
          <ConnectorsIn list={plan.connectors} />
          {!coming && <p>{t('bk.nothing')}</p>}
          <p>{tl(`bk.prof.${plan.profiles}`)}</p>
        </ModalBody>
        <ModalFooter>
          <Button onClick={a.restoreBack} disabled={busy}>
            {t('bk.back')}
          </Button>
          <Button variant="pri" disabled={busy || (!coming && plan.profiles !== 'written')} onClick={() => void a.restoreGo()}>
            {busy ? <Spinner /> : null}
            {t('bk.go')}
          </Button>
        </ModalFooter>
      </Modal>
    )
  }
  return (
    <Modal labelledBy="rs-h" width={560} onClose={a.closeModal}>
      <ModalHeader id="rs-h" title={t('bk.pickTitle')} sub={t('bk.pickSub')} />
      <ModalBody>
        {m.error && <Banner tone="warn" icon="alert">{errorText(m.error)}</Banner>}
        {m.copies === null ? (
          <div className={s.wait}>
            <Spinner />
            <span>{t('bk.loading')}</span>
          </div>
        ) : m.copies.length ? (
          <ul className={s.copies}>
            {m.copies.map((c) => (
              <CopyRow key={c.id} copy={c} busy={busy} />
            ))}
          </ul>
        ) : (
          !m.error && <p>{t('bk.none')}</p>
        )}
      </ModalBody>
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
      </ModalFooter>
    </Modal>
  )
}
