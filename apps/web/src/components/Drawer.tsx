'use client'
// Side drawer: takes focus when it opens, traps Tab inside it, closes with Esc or a click outside
// and gives focus back to whoever opened it. An optional header stays put while the body scrolls.
import { useEffect, useRef, type ReactNode } from 'react'
import s from './Drawer.module.css'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex]:not([tabindex="-1"])'

function trapTab(e: KeyboardEvent, box: HTMLElement | null) {
  if (e.key !== 'Tab' || !box) return
  // Roving tab lists keep their other tabs out of the Tab order (tabindex -1): they are not the first or the last stop.
  const list = Array.from(box.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.tabIndex >= 0)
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
  /** Changes when the content changes (another item): back to the top, with the focus on the drawer. */
  contentKey?: string
  /** Changes when only the body changes (another tab): the body goes back to the top and the focus stays. */
  scrollKey?: string
  /** Fixed part above the scrolling body (name, main action, tabs). */
  header?: ReactNode
  children: ReactNode
}

export function Drawer({ open, onClose, label, contentKey, scrollKey, header, children }: Props) {
  const ref = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const opener = useRef<Element | null>(null)
  useEffect(() => {
    if (!open) return
    opener.current = document.activeElement
    document.body.style.overflow = 'hidden'
    const esc = (e: KeyboardEvent) => {
      // A window (native <dialog>) open over the drawer handles its own Esc and Tab, and a key it already handled
      // (a lightbox closing on Esc) is not the drawer's.
      if (e.defaultPrevented || document.querySelector('dialog[open]')) return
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
      if (body.current) body.current.scrollTop = 0
      g.focus()
    }
  }, [open, contentKey])
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [scrollKey])
  if (!open) return null
  return (
    <>
      <div className={s.backdrop} onClick={onClose} aria-hidden="true" />
      <aside ref={ref} className={s.drawer} tabIndex={-1} aria-label={label} role="dialog" aria-modal="true">
        {header && <div className={s.head}>{header}</div>}
        <div ref={body} className={s.body}>
          {children}
        </div>
      </aside>
    </>
  )
}
