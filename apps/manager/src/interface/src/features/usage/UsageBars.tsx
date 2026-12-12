import s from './Usage.module.css'

export interface BarRow {
  key: string
  label: string
  sub: string
  value: number
  when: string
}

/** Horizontal usage bars, from the most used to the least used. */
export function UsageBars({ rows }: { rows: BarRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className={s.bars}>
      {rows.map((r) => (
        <div key={r.key} className={s.brow}>
          <div className={s.lbl}>
            <b>{r.label}</b>
            <small>{r.sub}</small>
          </div>
          <div className={s.track}>
            <i style={{ width: `${Math.max(3, Math.round((r.value / max) * 100))}%` }} />
          </div>
          <div className={s.n}>{r.value}</div>
          <div className={s.when}>{r.when}</div>
        </div>
      ))}
    </div>
  )
}

/** Usage per day, in columns, with its caption in view (usage.md R29). */
export function Sparkline({ label, days, perDay }: { label: string; days: string[]; perDay: Record<string, number> }) {
  const peak = Math.max(1, ...days.map((d) => perDay[d] || 0))
  return (
    <>
      <small className={s.sparkH} aria-hidden="true">
        {label}
      </small>
      <div className={s.spark} role="img" aria-label={label}>
        {days.map((d) => (
          <i key={d} style={{ height: `${Math.round(((perDay[d] || 0) / peak) * 100)}%` }} title={`${d}: ${perDay[d] || 0}`} />
        ))}
      </div>
    </>
  )
}
