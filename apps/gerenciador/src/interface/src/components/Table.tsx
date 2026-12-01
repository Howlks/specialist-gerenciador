import { Children, cloneElement, isValidElement, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import { cx } from '../lib/format'
import s from './Table.module.css'

export const cell = { nm: s.nm, meta: s.meta, acts: s.acts, uses: s.uses, cver: s.cver }

export function Table({ children }: { children: ReactNode }) {
  return (
    <div className={s.table} role="table">
      {children}
    </div>
  )
}

interface RowProps {
  variant?: 'entry' | 'head' | 'web' | 'idle' | 'static'
  off?: boolean
  onOpen?: () => void
  children: ReactNode
}

/** Table row. With onOpen, the whole row opens the details (click or Enter). */
export function Row({ variant = 'entry', off, onOpen, children }: RowProps) {
  // Each column is a cell (or the column header) so the screen reader understands the table.
  const papel = variant === 'head' ? 'columnheader' : 'cell'
  const celulas = Children.map(children, (c) =>
    isValidElement(c) && typeof c.type === 'string' && !(c.props as { role?: string }).role ? cloneElement(c as ReactElement<{ role?: string }>, { role: papel }) : c,
  )
  const onKey = (e: KeyboardEvent) => {
    if (onOpen && e.key === 'Enter' && e.target === e.currentTarget) onOpen()
  }
  return (
    <div
      className={cx(s.row, variant !== 'entry' && s[variant], off && s.off)}
      role="row"
      onClick={onOpen}
      onKeyDown={onOpen ? onKey : undefined}
      tabIndex={onOpen ? 0 : undefined}
    >
      {celulas}
    </div>
  )
}
