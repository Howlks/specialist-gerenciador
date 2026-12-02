import { Button } from '../../components/Button'
import { Empty } from '../../components/Blocks'
import { useNow } from '../../hooks/useNow'
import { activeJobs, isActiveJob } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { TopBar } from '../shell/TopBar'
import { JobCard } from './JobCard'

export function ActivityTop() {
  const { t } = useI18n()
  const a = useActions()
  const jobs = useUi((s) => s.jobs)
  const finished = jobs.some((j) => !isActiveJob(j))
  return (
    <TopBar
      title={t('nav.activity')}
      sub={t('act.sub', activeJobs(jobs))}
      actions={
        finished && (
          <Button variant="ghost" onClick={() => void a.clearJobs()}>
            {t('act.clear')}
          </Button>
        )
      }
    />
  )
}

export function ActivityBody() {
  const { t } = useI18n()
  const jobs = useUi((s) => s.jobs)
  const openJobs = useUi((s) => s.openJobs)
  const closedJobs = useUi((s) => s.closedJobs)
  // "há 1 minuto" in the Queue advances with the screen open.
  const now = useNow()
  if (!jobs.length)
    return (
      <Empty title={t('act.empty')}>
        <p>{t('act.emptySub')}</p>
      </Empty>
    )
  const isOpen = (id: string, state: string, first: boolean) =>
    openJobs.has(id) || state === 'waiting' || (!closedJobs.has(id) && (state === 'running' || state === 'queued' || first))
  return (
    <div>
      {jobs.map((j, i) => (
        <JobCard key={j.id} job={j} open={isOpen(j.id, j.state, i === 0)} now={now} />
      ))}
    </div>
  )
}
