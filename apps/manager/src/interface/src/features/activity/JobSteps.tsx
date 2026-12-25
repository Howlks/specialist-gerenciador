import type { Job, JobStep, StepState } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { Icon, type IconName } from '../../components/Icon'
import { cx } from '../../lib/format'
import { neverRan } from '../../state/derived'
import { useI18n, useUi } from '../../state/context'
import s from './Activity.module.css'

const STEP_ICON: Record<StepState, IconName> = { ok: 'check', error: 'x', running: 'clock', manual: 'hand', queued: 'clock', skipped: 'minus', canceled: 'x' }
const STATE_CLASS: Partial<Record<StepState, string>> = { ok: s.ok, error: s.error, running: s.running, manual: s.manualStep, queued: s.queued, skipped: s.skipped, canceled: s.canceled }

/** Command text of a step (the same as in the plan). The header of a catalog item is its name in the window's language: the agent sends the Portuguese one. */
export function useStepText() {
  const { t, tx } = useI18n()
  const byId = useUi((st) => st.byId)
  return (st: JobStep) => {
    if (st.k === 'header') return (st.itemId && tx(byId[st.itemId], 'name')) || st.label || ''
    if (st.k === 'exec') return [st.file, ...(st.args || [])].join(' ')
    if (st.k === 'shell' || st.k === 'copy') return st.cmd || ''
    if (st.k === 'open') return st.url || ''
    if (st.k === 'mkdir') return t('step.mkdir', st.path)
    if (st.k === 'note') return st.text || ''
    return st.label || ''
  }
}

/** The steps of a job. One that did not run says so in words, and never shows the clock of a step that waits. */
export function JobSteps({ job }: { job: Job }) {
  const { t } = useI18n()
  const text = useStepText()
  return (
    <ul className={s.steps}>
      {job.steps.map((st, i) =>
        st.k === 'header' ? (
          <li key={i} className={s.hdr}>
            {text(st)}
          </li>
        ) : (
          <li key={i} className={cx(st.state && STATE_CLASS[st.state])}>
            <span className={s.st}>{st.state === 'running' ? <Spinner size="sm" /> : <Icon name={neverRan(job, st) ? 'minus' : STEP_ICON[st.state || 'queued']} />}</span>
            <span>
              {st.label ? st.label + ' ' : ''}
              {st.k === 'exec' || st.k === 'shell' ? <code>{text(st)}</code> : st.label ? '' : text(st)}
              {neverRan(job, st) ? <small> {t('j.notRun')}</small> : st.state === 'skipped' && <small> {t('j.notNeeded')}</small>}
            </span>
          </li>
        ),
      )}
    </ul>
  )
}
