import type { Job, JobState } from '../../../../shared/types'
import { Pill, type Tone } from '../../components/Badges'
import { ActionsRow } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { isActiveJob } from '../../state/derived'
import { useActions, useI18n } from '../../state/context'
import { JobLog } from './JobLog'
import { JobSteps } from './JobSteps'
import { ManualSteps } from './ManualSteps'
import { ClaudeJobHint } from '../claude/ClaudeCodeBanner'
import { WhatsNew } from '../versions/Versions'
import s from './Activity.module.css'

const STATE: Record<JobState, Tone> = { queued: '', running: 'run', waiting: 'up', done: 'ok', manual: 'stale', error: 'dead', canceled: 'off' }
const FINISHED: JobState[] = ['done', 'manual', 'error', 'canceled']
const STEP_DONE = ['ok', 'error', 'manual', 'skipped', 'canceled']

/** A queue job: state, progress, approval, manual steps, steps and log. */
export function JobCard({ job: j, open, now }: { job: Job; open: boolean; now?: number }) {
  const { tl, t, rel } = useI18n()
  const a = useActions()
  const real = j.steps.filter((st) => st.k !== 'header')
  const done = real.filter((st) => STEP_DONE.includes(st.state || '')).length
  const pct = FINISHED.includes(j.state) ? 100 : real.length ? Math.round((done / real.length) * 100) : 0
  const toggle = () => a.setJobOpen(j.id, !open)
  // The head opens and closes on a click; for the keyboard the arrow is its own button, so "Cancelar" is never inside
  // another button, and the arrow is not an "x" that reads as cancel or close (job-queue.md R31).
  return (
    <div className={s.job}>
      <div className={s.head} onClick={toggle}>
        <Pill tone={STATE[j.state]} spinning={j.state === 'running'}>
          {tl('j.' + j.state)}
        </Pill>
        <b>{j.title}</b>
        <span className={s.when}>{rel(j.startedAt || j.createdAt, now)}</span>
        <span className={s.act}>
          {isActiveJob(j) && (
            <Button small aria-label={t('a.named', t('a.cancel'), j.title)} onClick={(e) => (e.stopPropagation(), a.cancel(j.id))}>
              {t('a.cancel')}
            </Button>
          )}
          <button type="button" className={s.toggle} aria-expanded={open} aria-label={t('j.toggle', j.title)} onClick={(e) => (e.stopPropagation(), toggle())}>
            <Icon name="chevron" />
          </button>
        </span>
      </div>
      <div className={s.prog}>
        <i style={{ width: `${pct}%` }} />
      </div>
      {j.approval && (
        <div className={s.approval}>
          <b>{j.approval.text || t('j.approval')}</b>
          <div className={s.cmd}>
            <code>{j.approval.command}</code>
          </div>
          <ActionsRow>
            <Button variant="pri" small onClick={() => a.answer(j.id, j.approval?.sha256 || null)}>
              {t('j.accept')}
            </Button>
            <Button small onClick={() => a.answer(j.id, null)}>
              {t('j.reject')}
            </Button>
          </ActionsRow>
        </div>
      )}
      <ManualSteps job={j} />
      <ClaudeJobHint job={j} />
      {j.kind === 'update' &&
        j.steps
          .filter((st) => st.k === 'header' && st.key)
          .slice(0, 5)
          .map((st) => <WhatsNew key={st.key} entryKey={st.key!} name={j.targets.length > 1 ? st.label : undefined} />)}
      {open && (
        <div className={s.body}>
          <JobSteps steps={j.steps} />
          {j.log.length > 0 && (
            <>
              <JobLog lines={j.log} label={t('j.log')} />
              <div>
                <Button variant="ghost" small icon="copy" onClick={() => void a.copy(j.log.join('\n'))}>
                  {t('a.copyLog')}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
