// What a released commit changes, shown before updating (rollback-skip-whats-new.md R25 to R31).
import { Fragment } from 'react'
import { ACCESS_KINDS, INSTRUCTION_TEXT_MAX, type AccessKind, type AccessReason } from '@specialist-agent/core/release-changes'
import type { InstructionChange, InstructionSide, ReleaseView } from '../../../../shared/types'
import { Note } from '../../components/Blocks'
import { Icon, type IconName } from '../../components/Icon'
import { useI18n } from '../../state/context'
import s from './Versions.module.css'

const ASK_ICON: Record<AccessKind, IconName> = { internet: 'globe', terminal: 'terminal', outside: 'folder' }
const short = (commit: string | null | undefined) => (commit ? commit.slice(0, 7) : '')
/** A finding's sentence inside the "Por causa de:" list: without its final period and with a lower-case first letter (not in an acronym). */
const inList = (sentence: string) => {
  const text = sentence.trim().replace(/\.$/, '')
  return /^\p{Lu}\p{Ll}/u.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text
}

/** The summary, what the new version starts to ask for and the instruction text, before and after. */
export function ReleaseChanges({ view }: { view: ReleaseView }) {
  const { t, tl, fmtDay } = useI18n()
  const { summary, asks, text } = view
  const reason = (r: AccessReason) =>
    r.kind === 'finding' ? inList(tl('sega.' + r.value)) : r.kind === 'hook' ? t('cl.hookEvent', r.value) : <code>{r.value}</code>
  const kinds = ACCESS_KINDS.filter((k) => asks[k]?.length)
  return (
    <div className={s.release}>
      {kinds.map((k) => (
        <div key={k} className={s.ask} data-ask={k}>
          <Icon name={ASK_ICON[k]} />
          <div>
            <b>{t(`cl.asks.${k}`)}</b>
            <span>
              {t('cl.because')}{' '}
              {asks[k].map((r, i) => (
                <Fragment key={r.kind + r.value}>
                  {i > 0 && ', '}
                  {reason(r)}
                </Fragment>
              ))}
            </span>
          </div>
        </div>
      ))}
      {summary && <p className={s.line}>{t('cl.releasedOn', short(view.commit), fmtDay(summary.at))}</p>}
      {view.partial && summary && <Note icon="info">{t('cl.partial', short(summary.from), short(view.from) || null)}</Note>}
      {summary && <SummaryFacts summary={summary} />}
      <InstructionText text={text} />
    </div>
  )
}

function SummaryFacts({ summary }: { summary: NonNullable<ReleaseView['summary']> }) {
  const { t, tl } = useI18n()
  const facts = [
    !!summary.instructions?.files.length && t('cl.instructions', summary.instructions.files.length, summary.instructions.lines),
    (summary.added != null || summary.removed != null) && t('cl.files', summary.added ?? 0, summary.removed ?? 0),
    summary.scripts.length > 0 && t('cl.scripts', summary.scripts.map((x) => `${x.file}: ${x.name}`).join(', ')),
    summary.rulesChanged && t('cl.rulesChanged'),
  ].filter((x): x is string => !!x)
  if (!facts.length && !summary.findings.length) return null
  return (
    <ul className={s.facts}>
      {facts.map((x) => (
        <li key={x}>{x}</li>
      ))}
      {summary.findings.length > 0 && (
        <li>
          {t('cl.findings')}
          <ul>
            {summary.findings.map((id) => (
              <li key={id}>{tl('sega.' + id)}</li>
            ))}
          </ul>
        </li>
      )}
    </ul>
  )
}

function InstructionText({ text }: { text: ReleaseView['text'] }) {
  const { t } = useI18n()
  if ('why' in text) return <p className={s.note}>{t(`cl.why.${text.why}`)}</p>
  if (!text.files.length) return <p className={s.note}>{t('cl.noText')}</p>
  return (
    <div className={s.texts}>
      <b>{t('cl.textH')}</b>
      {text.files.map((f) => (
        <FileText key={f.path} file={f} />
      ))}
      {text.more > 0 && <p className={s.note}>{t('cl.more', text.more)}</p>}
    </div>
  )
}

function FileText({ file }: { file: InstructionChange }) {
  const { t } = useI18n()
  return (
    <details className={s.file}>
      <summary>
        <code>{file.path}</code> <span className={s.status}>{t(`cl.st.${file.status}`)}</span>
      </summary>
      <div className={s.sides}>
        {file.status !== 'added' && <Side label={t('cl.before')} side={file.before} />}
        {file.status !== 'removed' && <Side label={t('cl.after')} side={file.after} />}
      </div>
    </details>
  )
}

function Side({ label, side }: { label: string; side: InstructionSide | null }) {
  const { t, locale } = useI18n()
  return (
    <div className={s.side}>
      <small>{label}</small>
      {side?.text != null ? <pre className={s.notes}>{side.text}</pre> : <p className={s.note}>{t('cl.tooBig')}</p>}
      {side?.cut && <p className={s.note}>{t('cl.cut', new Intl.NumberFormat(locale).format(INSTRUCTION_TEXT_MAX))}</p>}
    </div>
  )
}
