'use client'
// Modal window with the native <dialog>: the browser handles focus, Esc and the dimmed backdrop.
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { CloseButton } from './CloseButton'
import s from './Dialog.module.css'

interface Props {
  open: boolean
  onClose: () => void
  title: ReactNode
  wide?: boolean
  actions?: ReactNode
  children: ReactNode
}

export function Dialog({ open, onClose, title, wide, actions, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const T = useT()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    else if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className={[s.dialogo, wide && s.largo].filter(Boolean).join(' ')}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {open && (
        <div className={s.corpo}>
          <div className={s.topo}>
            <h2 id={id}>{title}</h2>
            <CloseButton onClick={onClose} label={T.t('ui.close')} />
          </div>
          {children}
          {actions && <div className={s.acoes}>{actions}</div>}
        </div>
      )}
    </dialog>
  )
}
