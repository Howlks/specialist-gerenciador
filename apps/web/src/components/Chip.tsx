// Filter chip (toggles on and off) or read-only, with the optional color dot and count.
import type { CSSProperties, ReactNode } from 'react'
import s from './Chip.module.css'

interface Props {
  active?: boolean
  onClick?: () => void
  color?: string
  count?: number
  title?: string
  /** No result with this value: it looks dimmed and does not click (unless it is already checked). */
  disabled?: boolean
  children: ReactNode
}

export function Chip({ active, onClick, color, count, title, disabled, children }: Props) {
  const style = color ? ({ '--c': color } as CSSProperties) : undefined
  const content = (
    <>
      {color && <i className={s.ponto} />}
      {children}
      {count !== undefined && <span className={s.n}>{count}</span>}
    </>
  )
  if (!onClick) return <span className={`${s.chip} ${s.fixo}`} style={style} title={title}>{content}</span>
  return (
    <button type="button" className={s.chip} style={style} title={title} aria-pressed={!!active} disabled={disabled && !active} onClick={onClick}>
      {content}
    </button>
  )
}

export function Chips({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className={s.lista} role={label ? 'group' : undefined} aria-label={label}>
      {children}
    </div>
  )
}
