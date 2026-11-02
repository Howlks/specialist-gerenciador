import type { ReactNode } from 'react'
import { cx } from '../lib/format'
import s from './Chip.module.css'

export function Chips({ children }: { children: ReactNode }) {
  return <div className={s.chips}>{children}</div>
}

interface ChipProps {
  pressed: boolean
  onClick: () => void
  count?: number
  children: ReactNode
}

/** Filtro que liga e desliga (aria-pressed). */
export function Chip({ pressed, onClick, count, children }: ChipProps) {
  return (
    <button type="button" className={s.chip} aria-pressed={pressed} onClick={onClick}>
      {children}
      {count !== undefined && <span className={s.n}>{count}</span>}
    </button>
  )
}

/** Mesma aparência, só para mostrar (sem clique). */
export function StaticChip({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <span className={cx(s.chip, s.static)} title={title}>
      {children}
    </span>
  )
}
