import { Brand } from '../../components/Logo'
import { Icon, type IconName } from '../../components/Icon'
import { Spinner } from '../../components/Badges'
import { cx } from '../../lib/format'
import { activeJobs, counts } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import type { View } from '../../state/store'
import { SideFoot } from './SideFoot'
import s from './Sidebar.module.css'

const NAV: [View, IconName][] = [
  ['installed', 'box'],
  ['web', 'globe'],
  ['discover', 'compass'],
  ['packs', 'layers'],
  ['create', 'spark'],
  ['usage', 'chart'],
  ['activity', 'queue'],
  ['pc', 'cpu'],
  ['settings', 'gear'],
]

function NavBadge({ view }: { view: View }) {
  const { t } = useI18n()
  const scan = useUi((st) => st.scan)
  const jobs = useUi((st) => st.jobs)
  if (view === 'installed') {
    const n = counts(scan)
    if (n.up)
      return (
        <span className={cx(s.badge, s.hot)} title={t('s.atualizar')}>
          {n.up}
        </span>
      )
    return <span className={s.badge}>{n.all}</span>
  }
  const busy = view === 'activity' ? activeJobs(jobs) : 0
  if (!busy) return null
  return (
    <span className={cx(s.badge, s.hot)}>
      <Spinner size="xs" />
      &nbsp;{busy}
    </span>
  )
}

export function Sidebar() {
  const { t, tl } = useI18n()
  const view = useUi((st) => st.view)
  const { nav } = useActions()
  return (
    <aside className={s.side}>
      <Brand />
      <nav className={s.nav} aria-label={t('nav.label')}>
        {NAV.map(([v, icon]) => (
          <button key={v} type="button" aria-current={view === v ? 'page' : undefined} onClick={() => nav(v)}>
            <Icon name={icon} />
            <span className={s.label}>{tl('nav.' + v)}</span>
            <NavBadge view={v} />
          </button>
        ))}
      </nav>
      <SideFoot />
    </aside>
  )
}
