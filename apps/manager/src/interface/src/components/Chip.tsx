import type { ReactNode } from 'react'
import { cx } from '../lib/format'
import s from './Chip.module.css'

/** With `label`, the chips are a named group for the screen reader ("Filtrar por tipo", for example). */
export function Chips({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className={s.chips} {...(label ? { role: 'group', 'aria-label': label } : {})}>
      {children}
    </div>
  )
}

interface ChipProps {
  pressed: boolean
  onClick: () => void
  count?: number
  /** No result with this value: dimmed and not clickable (unless it is already checked). */
  disabled?: boolean
  children: ReactNode
}

/** Filter that turns on and off (aria-pressed). */
export function Chip({ pressed, onClick, count, disabled, children }: ChipProps) {
  return (
    <button type="button" className={s.chip} aria-pressed={pressed} disabled={disabled && !pressed} onClick={onClick}>
      {children}
      {count !== undefined && <span className={s.n}>{count}</span>}
    </button>
  )
}

/** Same look, display only (no click). */
export function StaticChip({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <span className={cx(s.chip, s.static)} title={title}>
      {children}
    </span>
  )
}
