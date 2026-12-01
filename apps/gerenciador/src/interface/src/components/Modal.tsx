import { useRef, type ReactNode } from 'react'
import { useDialogFocus } from './useDialogFocus'
import s from './Modal.module.css'

interface ModalProps {
  labelledBy?: string
  width?: number
  /** Clicking outside the box closes it. Without this, only Esc. */
  onClose?: () => void
  children: ReactNode
}

/** Confirmation window in the middle of the screen. */
export function Modal({ labelledBy, width, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null)
  useDialogFocus(ref)
  return (
    <div className={s.modal} onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div ref={ref} className={s.box} role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1} style={width ? { width: `min(${width}px, 100%)` } : undefined}>
        {children}
      </div>
    </div>
  )
}

export function ModalHeader({ id, title, sub }: { id?: string; title: ReactNode; sub?: ReactNode }) {
  return (
    <div className={s.head}>
      <h2 id={id}>{title}</h2>
      {sub && <p>{sub}</p>}
    </div>
  )
}

export function ModalBody({ children }: { children: ReactNode }) {
  return <div className={s.body}>{children}</div>
}

export function ModalFooter({ legal, children }: { legal?: ReactNode; children: ReactNode }) {
  return (
    <div className={s.foot}>
      {legal && <span className={s.legal}>{legal}</span>}
      {children}
    </div>
  )
}
