// Content blocks: warning, card, section title, empty, note, path, facts, numbers, bar and the loading signs.
import type { CSSProperties, ReactNode } from 'react'
import { cx } from '../lib/format'
import { Icon, type IconName } from './Icon'
import s from './Blocks.module.css'

type BannerTone = 'warn' | 'info' | 'bad' | 'copper' | 'plain'

export function Banner({ tone = 'plain', icon, alert, action, children }: { tone?: BannerTone; icon: IconName; alert?: boolean; action?: ReactNode; children: ReactNode }) {
  return (
    <div className={cx(s.banner, tone !== 'plain' && s[tone])} role={alert ? 'alert' : undefined}>
      <Icon name={icon} />
      <p>{children}</p>
      {action}
    </div>
  )
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx(s.card, className)}>{children}</div>
}

export function SectionHeader({ title, sub, action }: { title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className={s.sectionH}>
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
      {action && <span className={s.sectionAct}>{action}</span>}
    </div>
  )
}

export function Empty({ title, visual, className, children }: { title?: ReactNode; visual?: ReactNode; className?: string; children?: ReactNode }) {
  return (
    <div className={cx(s.empty, className)}>
      {visual}
      {title && <h2>{title}</h2>}
      {children}
    </div>
  )
}

export function Note({ icon = 'info', children }: { icon?: IconName; children: ReactNode }) {
  return (
    <p className={s.note}>
      <Icon name={icon} />
      <span>{children}</span>
    </p>
  )
}

export function PathText({ children }: { children: ReactNode }) {
  return <span className={s.path}>{children}</span>
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className={s.facts}>
      {items.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <b>{v}</b>
        </div>
      ))}
    </div>
  )
}

export function Tiles({ compact, children }: { compact?: boolean; children: ReactNode }) {
  return <div className={cx(s.tiles, compact && s.compact)}>{children}</div>
}

export function Tile({ label, value, sub, valueStyle }: { label: ReactNode; value: ReactNode; sub?: ReactNode; valueStyle?: CSSProperties }) {
  return (
    <div className={s.tile}>
      <small>{label}</small>
      <b style={valueStyle}>{value}</b>
      {sub && <span className={s.tileSub}>{sub}</span>}
    </div>
  )
}

export function Bar({ percent }: { percent: number }) {
  return (
    <div className={s.bar} aria-hidden="true">
      <i style={{ width: `${percent}%` }} />
    </div>
  )
}

export function ActionsRow({ children }: { children: ReactNode }) {
  return <div className={s.actsRow}>{children}</div>
}

interface ProgressProps {
  /** Name of the bar for the screen reader. */
  label: string
  done?: number
  /** Without a total, the end is not known: a stripe runs from side to side. */
  total?: number
  /** The value for the screen reader (for example, "12 de 40"). */
  valueText?: string
  className?: string
}

/** Progress of a job. The stripe of the bar with no known end carries data-pulse: with reduced motion it pulses (global.css). */
export function ProgressBar({ label, done = 0, total, valueText, className }: ProgressProps) {
  if (!total)
    return (
      <div className={cx(s.progress, s.progressRun, className)} role="progressbar" aria-label={label}>
        <i data-pulse="" />
      </div>
    )
  const value = Math.min(Math.max(done, 0), total)
  return (
    <div className={cx(s.progress, className)} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} aria-valuetext={valueText}>
      <i style={{ width: `${(value / total) * 100}%` }} />
    </div>
  )
}

/** Takes the place of the content while the agent reads or checks: what is going on, the progress and, if any, a button. */
export function LoadingPanel({ visual, title, sub, children }: { visual?: ReactNode; title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <section className={s.loadPanel} role="status" aria-label={title}>
      {visual}
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
      {children}
    </section>
  )
}

/** Thin strip over a content that stays usable while a job runs. */
export function LoadingStrip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={s.strip} role="status" aria-label={label}>
      {children}
    </div>
  )
}

export const loadingClass = { panelBar: s.loadBar, count: s.loadCount, stripText: s.stripText, stripBar: s.stripBar }
