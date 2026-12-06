import { Children, cloneElement, isValidElement, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import { cx } from '../lib/format'
import s from './Table.module.css'

/** wide: a cell that takes the rest of the row (from the name column on). */
export const cell = { nm: s.nm, meta: s.meta, acts: s.acts, uses: s.uses, cver: s.cver, wide: s.wide, marked: s.marked, nmText: s.nmText }

/** lean: without the switch and uses columns (programs and folders in Installed). */
export function Table({ lean, children }: { lean?: boolean; children: ReactNode }) {
  return (
    <div className={cx(s.table, lean && s.lean)} role="table">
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
  const role = variant === 'head' ? 'columnheader' : 'cell'
  const cells = Children.map(children, (c) =>
    isValidElement(c) && typeof c.type === 'string' && !(c.props as { role?: string }).role ? cloneElement(c as ReactElement<{ role?: string }>, { role: role }) : c,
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
      {cells}
    </div>
  )
}
