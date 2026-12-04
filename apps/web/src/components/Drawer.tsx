'use client'
// Side drawer: takes focus when it opens, traps Tab inside it, closes with Esc or a click outside
// and gives focus back to whoever opened it.
import { useEffect, useRef, type ReactNode } from 'react'
import s from './Drawer.module.css'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex]:not([tabindex="-1"])'

function trapTab(e: KeyboardEvent, box: HTMLElement | null) {
  if (e.key !== 'Tab' || !box) return
  const list = Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE))
  if (!list.length) return
  const [first, last] = [list[0], list[list.length - 1]]
  const current = document.activeElement
  if (e.shiftKey && (current === first || current === box)) {
    e.preventDefault()
    last.focus()
  } else if (!e.shiftKey && current === last) {
    e.preventDefault()
    first.focus()
  }
}

interface Props {
  open: boolean
  onClose: () => void
  label: string
  /** Changes when the content changes (another item), to scroll back to the top. */
  contentKey?: string
  children: ReactNode
}

export function Drawer({ open, onClose, label, contentKey, children }: Props) {
  const ref = useRef<HTMLElement>(null)
  const opener = useRef<Element | null>(null)
  useEffect(() => {
    if (!open) return
    opener.current = document.activeElement
    document.body.style.overflow = 'hidden'
    const esc = (e: KeyboardEvent) => {
      // A window (native <dialog>) open over the drawer handles its own Esc and Tab.
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape') onClose()
      else trapTab(e, ref.current)
    }
    document.addEventListener('keydown', esc)
    return () => {
      document.body.style.overflow = ''
      document.removeEventListener('keydown', esc)
      const before = opener.current
      if (before instanceof HTMLElement && document.contains(before)) before.focus()
    }
  }, [open, onClose])
  useEffect(() => {
    const g = ref.current
    if (open && g) {
      g.scrollTop = 0
      g.focus()
    }
  }, [open, contentKey])
  if (!open) return null
  return (
    <>
      <div className={s.backdrop} onClick={onClose} aria-hidden="true" />
      <aside ref={ref} className={s.drawer} tabIndex={-1} aria-label={label} role="dialog" aria-modal="true">
        {children}
      </aside>
    </>
  )
}
