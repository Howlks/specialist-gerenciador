'use client'
// Modal sheet on the native <dialog>: it rises from the bottom on a phone and slides in from the right on a tablet.
// The page behind is inert and does not scroll; Tab wraps inside; Esc, the backdrop and the close button close it;
// the focus goes back to whoever opened it. The content stays mounted while the exit animation plays.
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { CloseButton } from './CloseButton'
import s from './Sheet.module.css'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])'
/** A little longer than the exit transition in the CSS (--dur-2). */
const EXIT_MS = 260

interface Props {
  open: boolean
  onClose: () => void
  title: ReactNode
  /** Fixed at the bottom of the sheet (the main actions). */
  footer?: ReactNode
  id?: string
  /** The button that opens it: the focus goes back there (a tap on a phone does not always focus the button). */
  returnTo?: RefObject<HTMLElement | null>
  children: ReactNode
}

export function Sheet({ open, onClose, title, footer, id, returnTo, children }: Props) {
  const T = useT()
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const opener = useRef<Element | null>(null)
  const [mounted, setMounted] = useState(open)
  useEffect(() => {
    if (open) {
      setMounted(true)
      return
    }
    const t = setTimeout(() => setMounted(false), EXIT_MS)
    return () => clearTimeout(t)
  }, [open])
  useEffect(() => {
    const d = ref.current
    if (!open || !d) return
    opener.current = document.activeElement
    // A browser without the modal <dialog> gets the open attribute (the sheet still shows, without the inert page).
    if (!d.open) {
      if (typeof d.showModal === 'function') d.showModal()
      else d.setAttribute('open', '')
    }
    d.focus({ preventScroll: true })
    // The page behind does not scroll; the reserved gutter keeps it from shifting sideways.
    const root = document.documentElement.style
    const before = { overflow: root.overflow, gutter: root.scrollbarGutter }
    root.overflow = 'hidden'
    root.scrollbarGutter = 'stable'
    return () => {
      root.overflow = before.overflow
      root.scrollbarGutter = before.gutter
      if (d.open) {
        if (typeof d.close === 'function') d.close()
        else d.removeAttribute('open')
      }
      const back = returnTo?.current ?? opener.current
      if (back instanceof HTMLElement && document.contains(back)) back.focus({ preventScroll: true })
    }
  }, [open, returnTo])
  const keys =(e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
      return
    }
    if (e.key !== 'Tab') return
    const list = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null || el === document.activeElement)
    if (!list.length) return
    const [first, last] = [list[0]!, list[list.length - 1]!]
    const current = document.activeElement
    if (e.shiftKey && (current === first || current === e.currentTarget)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && current === last) {
      e.preventDefault()
      first.focus()
    }
  }
  return (
    <dialog
      ref={ref}
      id={id}
      className={s.sheet}
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={keys}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClose={() => open && onClose()}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {mounted && (
        <div className={s.inner}>
          <span className={s.grip} aria-hidden="true" />
          <div className={s.head}>
            <h2 id={titleId} className={s.title}>{title}</h2>
            <CloseButton onClick={onClose} label={T.t('ui.close')} />
          </div>
          <div className={s.body}>{children}</div>
          {footer && <div className={s.foot}>{footer}</div>}
        </div>
      )}
    </dialog>
  )
}
