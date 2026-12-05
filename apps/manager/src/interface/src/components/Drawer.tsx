import { useEffect, useRef, type HTMLAttributes, type ReactNode } from 'react'
import { IconButton } from './Button'
import { useDialogFocus } from './useDialogFocus'
import s from './Drawer.module.css'

interface DrawerProps {
  title: string
  tags: ReactNode
  closeLabel: string
  onClose: () => void
  /** Below the title, still in the fixed header: the tab list. */
  nav?: ReactNode
  /** Attributes of the body, the only part that scrolls (with tabs, it is the `tabpanel`). */
  bodyProps?: HTMLAttributes<HTMLDivElement> & { id?: string }
  /** A change (another tab) scrolls the body back to the top. */
  scrollKey?: string
  children: ReactNode
}

/** Details drawer that slides in from the right: a fixed header and a body that scrolls. */
export function Drawer({ title, tags, closeLabel, onClose, nav, bodyProps, scrollKey, children }: DrawerProps) {
  const ref = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  useDialogFocus(ref)
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0
  }, [scrollKey])
  return (
    <>
      <div className={s.scrim} onClick={onClose} />
      <aside ref={ref} className={s.drawer} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className={s.top}>
          <div className={s.head}>
            <div>
              <h2>{title}</h2>
              <div className={s.tags}>{tags}</div>
            </div>
            <IconButton icon="x" label={closeLabel} className={s.close} onClick={onClose} />
          </div>
          {nav && <div className={s.nav}>{nav}</div>}
        </div>
        <div ref={body} {...bodyProps} className={s.body}>
          {children}
        </div>
      </aside>
    </>
  )
}
