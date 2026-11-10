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
  /** Sem resultado com este valor: apagado e sem clique (a não ser que já esteja marcado). */
  disabled?: boolean
  children: ReactNode
}

/** Filtro que liga e desliga (aria-pressed). */
export function Chip({ pressed, onClick, count, disabled, children }: ChipProps) {
  return (
    <button type="button" className={s.chip} aria-pressed={pressed} disabled={disabled && !pressed} onClick={onClick}>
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
