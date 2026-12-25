import { useEffect, useRef } from 'react'
import { Brand } from '../../components/Logo'
import { Icon, type IconName } from '../../components/Icon'
import { Spinner } from '../../components/Badges'
import { cx } from '../../lib/format'
import { activeJobs, counts } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { useSystemTips } from '../../state/system-tips'
import type { View } from '../../state/store'
import { SideFoot } from './SideFoot'
import s from './Sidebar.module.css'

const NAV: [View, IconName][] = [
  ['installed', 'box'],
  ['web', 'globe'],
  ['discover', 'compass'],
  ['packs', 'layers'],
  ['profiles', 'user'],
  ['rules', 'file'],
  ['create', 'spark'],
  ['usage', 'chart'],
  ['tips', 'bulb'],
  ['activity', 'queue'],
  ['pc', 'cpu'],
  ['settings', 'gear'],
]

function TipsBadge() {
  const { tips } = useSystemTips()
  return tips.length ? <span className={s.badge}>{tips.length}</span> : null
}

function NavBadge({ view }: { view: View }) {
  const { t } = useI18n()
  const scan = useUi((st) => st.scan)
  const jobs = useUi((st) => st.jobs)
  if (view === 'installed') {
    const n = counts(scan)
    if (n.up)
      return (
        <span className={cx(s.badge, s.hot)} title={t('s.update')}>
          {n.up}
        </span>
      )
    return <span className={s.badge}>{n.all}</span>
  }
  if (view === 'tips') return <TipsBadge />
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
  const navRef = useRef<HTMLElement>(null)
  // In a narrow window the menu is a row that scrolls sideways: the current screen comes into view (app-window-pwa-no-agent.md R26).
  useEffect(() => {
    const current = navRef.current?.querySelector<HTMLElement>('[aria-current="page"]')
    const row = navRef.current
    if (!current || !row || row.scrollWidth <= row.clientWidth) return
    const left = current.offsetLeft - row.offsetLeft
    if (left < row.scrollLeft || left + current.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = left - (row.clientWidth - current.offsetWidth) / 2
  }, [view])
  return (
    <aside className={s.side}>
      <Brand />
      <nav ref={navRef} className={s.nav} aria-label={t('nav.label')}>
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
