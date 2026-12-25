// "Cópia num repositório Git seu" (manager/git-backup-screen.md): the section in Settings and the view with the plan, the
// confirmation and the result. Ids, addresses and git's messages come from files and from outside: always plain text.
import { useEffect, useState, type ReactNode } from 'react'
import type { GitBackupFailure, GitItem, GitPullView, GitPushView } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { ActionsRow, Banner, PathText, SectionHeader } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { useActions, useI18n, useUi } from '../../state/context'
import { SettingRow, SettingsList } from './SettingRow'
import s from './GitBackup.module.css'

function useDate() {
  const { locale } = useI18n()
  return (iso: string) => {
    const d = new Date(iso)
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })
  }
}

/** What stopped it. git's own message goes below, as it came. */
function Failure({ failure }: { failure: GitBackupFailure }) {
  const { tl } = useI18n()
  const { error, detail } = failure
  return (
    <Banner tone="warn" icon="alert" alert>
      {tl(`gb.err.${error}`, detail)}
      {detail && ['git', 'files', 'partial'].includes(error) && <code className={s.said}>{detail}</code>}
    </Banner>
  )
}

export function GitBackupSection() {
  const { t } = useI18n()
  const a = useActions()
  const info = useUi((st) => st.gitBackup)
  const failed = useUi((st) => st.gitBackupError)
  const working = useUi((st) => st.modal?.type === 'git' && !!st.modal.busy)
  const [url, setUrl] = useState('')
  const date = useDate()
  useEffect(() => void a.loadGitBackup(), [a])
  const kept = info?.ok ? info.remote : null
  const last = info?.ok ? info.commits[0] : undefined
  const address = kept ? null : url.trim()
  const off = working || !info?.ok || address === ''
  return (
    <>
      <SectionHeader title={t('gb.title')} />
      <SettingsList>
        <SettingRow
          title={t('gb.row')}
          sub={
            <>
              {t('gb.sub')}
              {kept && <span className={s.line}>{last ? t('gb.last', date(last.at)) : t('gb.never')}</span>}
            </>
          }
        >
          {kept && <PathText>{kept}</PathText>}
        </SettingRow>
        <div className={s.form}>
          {info?.ok && !kept && (
            <div className={s.field}>
              <label htmlFor="gb-url">{t('gb.url')}</label>
              <input id="gb-url" type="text" autoComplete="off" spellCheck={false} maxLength={1000} placeholder={t('gb.urlExample')} aria-describedby="gb-url-hint" value={url} onChange={(e) => setUrl(e.target.value)} />
              <small id="gb-url-hint">{t('gb.urlHint')}</small>
            </div>
          )}
          {info && !info.ok && <Failure failure={info} />}
          {failed && !info && <Banner tone="warn" icon="alert">{t('gb.noRead')}</Banner>}
          <ActionsRow>
            <Button small icon="up" disabled={off} onClick={() => void a.gitPlan('push', address)}>
              {t('gb.push')}
            </Button>
            <Button small icon="down" disabled={off} onClick={() => void a.gitPlan('pull', address)}>
              {t('gb.pull')}
            </Button>
          </ActionsRow>
          {info?.ok && info.commits.length > 0 && (
            <details className={s.more}>
              <summary>{t('gb.history')}</summary>
              <ul className={s.history}>
                {info.commits.map((c) => (
                  <li key={c.hash}>
                    <span>
                      {date(c.at)} <code>{c.hash}</code>
                    </span>
                    {c.lines.map((l) => (
                      <code key={l}>{l}</code>
                    ))}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {kept && <p className={s.note}>{t('gb.other')}</p>}
        </div>
      </SettingsList>
    </>
  )
}

function Group<T extends GitItem>({ title, note, items, why }: { title: string; note?: string; items: readonly T[]; why?: (i: T) => ReactNode }) {
  const { t } = useI18n()
  if (!items.length) return null
  return (
    <section>
      <h3>{title}</h3>
      {note && <p>{note}</p>}
      <ul>
        {items.map((i) => (
          <li key={`${i.ai}:${i.id}`}>
            <code>{i.ai ? i.id : t('bk.profiles')}</code>
            {why && <span>{why(i)}</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}

function PushDetails({ plan }: { plan: GitPushView }) {
  const { t, tl, fmtSize } = useI18n()
  return (
    <>
      {plan.privacy === 'unknown' && <Banner tone="warn" icon="alert">{t('gb.unchecked')}</Banner>}
      <Group title={t('gb.added', plan.added.length)} items={plan.added} />
      <Group title={t('gb.replaced', plan.changed.length)} note={t('gb.replacedNote')} items={plan.changed} />
      <Group title={t('gb.removed', plan.removed.length)} items={plan.removed} />
      <Group title={t('gb.leftOut', plan.leftOut.length)} items={plan.leftOut} why={(l) => tl(`bk.why.${l.reason}`)} />
      <Group title={t('gb.kept', plan.kept.length)} items={plan.kept} why={(k) => tl(`gb.keep.${k.reason}`, k.why ? tl(`bk.why.${k.why}`) : '')} />
      <Group title={t('gb.stripped')} items={plan.stripped} why={(x) => x.fields.join(', ')} />
      {plan.profilesPrivate > 0 && <p>{t('gb.profPrivate', plan.profilesPrivate)}</p>}
      {plan.files.length > 0 && (
        <details className={s.more}>
          <summary>{t('gb.files', plan.files.length, fmtSize(plan.files.reduce((n, f) => n + f.size, 0)))}</summary>
          <ul className={s.files}>
            {plan.files.map((f) => (
              <li key={f.path}>
                <code>{f.path}</code>
                <span>{fmtSize(f.size)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  )
}

function PullDetails({ plan, done = false }: { plan: GitPullView; done?: boolean }) {
  const { t, tl, tx, lang } = useI18n()
  const byId = useUi((st) => st.byId)
  return (
    <>
      {plan.risk.length > 0 && !done && <Banner tone="warn" icon="alert">{t('w.risk', plan.risk.map((id) => tx(byId[id], 'name') || id).join(', '))}</Banner>}
      <Group title={t('gb.items', plan.items.length)} items={plan.items} why={(i) => `${done && i.status === 'imported' ? t('bk.went') : tl(`bk.st.${i.status}`)}${i.error ? `: ${i.error}` : ''}`} />
      <Group title={t('gb.refused', plan.refused.length)} items={plan.refused} why={(r) => t(`gb.by.${r.by}`, r.why[lang])} />
      {plan.connectors.length > 0 && (
        <section>
          <h3>{t('gb.connectors')}</h3>
          <ul>
            {plan.connectors.map((c) => (
              <li key={`${c.ai}:${c.id}:${c.name ?? ''}`}>
                <code>{c.id}</code>
                {c.name !== undefined && <strong>{t('gb.inAi', c.name)}</strong>}
                <code className={s.runs}>{c.runs}</code>
                {c.fill.length > 0 && <strong>{t('bk.fill', c.fill.join(', '))}</strong>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {plan.profiles !== 'none' && <p>{done && plan.profiles === 'written' ? t('bk.profWent') : tl(`bk.prof.${plan.profiles}`)}</p>}
      {plan.changes && !done && <p>{t('gb.router')}</p>}
    </>
  )
}

const TITLES = { same: ['gb.sameTitle', 'gb.sameSub'], nothing: ['gb.nothingTitle', 'gb.nothingSub'] } as const

/** The plan, then the result. Closing it never stops a send already confirmed. */
export function GitModal() {
  const { t } = useI18n()
  const a = useActions()
  const m = useUi((st) => st.modal)
  if (m?.type !== 'git') return null
  const { mode, busy, answer } = m
  const push = mode === 'push'
  const planned = answer?.ok && answer.state === 'plan' ? answer : null
  const plan = answer?.ok && answer.state !== 'sent' ? answer.plan : null
  let [title, sub]: [string, string | undefined] = [t(push ? 'gb.pushTitle' : 'gb.pullTitle'), t(push ? 'gb.pushSub' : 'gb.pullSub')]
  if (answer && !answer.ok) [title, sub] = [t('gb.failedTitle'), undefined]
  else if (answer?.state === 'sent') [title, sub] = [t('gb.sentTitle'), t('gb.sentSub', answer.items, answer.profiles, answer.commit)]
  else if (answer?.state === 'done') [title, sub] = [t('gb.doneTitle'), t('bk.restored', answer.plan.items.filter((i) => i.status === 'imported').length)]
  else if (answer?.state === 'same' || answer?.state === 'nothing') [title, sub] = [t(TITLES[answer.state][0]), t(TITLES[answer.state][1])]
  return (
    <Modal labelledBy="gb-h" width={640} onClose={a.closeModal}>
      <ModalHeader id="gb-h" title={title} sub={sub} />
      <ModalBody>
        <div className={s.plan} aria-busy={!!busy}>
          {answer && !answer.ok && <Failure failure={answer} />}
          {planned?.changed && !busy && (
            <Banner tone="warn" icon="alert" alert>
              {t('gb.changed')}
            </Banner>
          )}
          {answer?.ok && answer.state === 'done' && answer.problem && <Banner tone="warn" icon="alert">{t('bk.problem', answer.problem)}</Banner>}
          {plan && (
            <p className={s.where}>
              <PathText>{plan.remote}</PathText> <span>{t('gb.branch', plan.branch)}</span>
            </p>
          )}
          {plan && ('sent' in plan ? <PushDetails plan={answer?.ok && answer.state === 'same' ? { ...plan, privacy: 'private', files: [] } : plan} /> : <PullDetails plan={plan} done={answer?.ok === true && answer.state === 'done'} />)}
          {busy && (
            <div className={s.wait} role="status">
              <Spinner />
              <span>{t(busy === 'plan' ? (push ? 'gb.wait.push' : 'gb.wait.pull') : push ? 'gb.wait.sending' : 'gb.wait.bringing')}</span>
            </div>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        {planned || busy ? (
          <>
            <Button onClick={a.closeModal}>{t(busy === 'go' ? 'a.close' : 'a.cancel')}</Button>
            <Button variant="pri" disabled={!!busy} onClick={() => void a.gitGo()}>
              {t(push ? 'gb.send' : 'gb.bring')}
            </Button>
          </>
        ) : (
          <Button variant="pri" onClick={a.closeModal}>
            {t('a.close')}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  )
}
