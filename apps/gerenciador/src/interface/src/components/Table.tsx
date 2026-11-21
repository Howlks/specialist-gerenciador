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

/** Linha de tabela. Com onOpen, a linha inteira abre os detalhes (clique ou Enter). */
export function Row({ variant = 'entry', off, onOpen, children }: RowProps) {
  // Cada coluna é uma célula (ou o título da coluna) para o leitor de tela entender a tabela.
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
