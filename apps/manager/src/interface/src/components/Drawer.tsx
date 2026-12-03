import { useRef, type ReactNode } from 'react'
import { IconButton } from './Button'
import { useDialogFocus } from './useDialogFocus'
import s from './Drawer.module.css'

interface DrawerProps {
  title: string
  tags: ReactNode
  closeLabel: string
  onClose: () => void
  children: ReactNode
}

/** Details drawer that slides in from the right. */
export function Drawer({ title, tags, closeLabel, onClose, children }: DrawerProps) {
  const ref = useRef<HTMLElement>(null)
  useDialogFocus(ref)
  return (
    <>
      <div className={s.scrim} onClick={onClose} />
      <aside ref={ref} className={s.drawer} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
        <div className={s.head}>
          <div>
            <h2>{title}</h2>
            <div className={s.tags}>{tags}</div>
          </div>
          <IconButton icon="x" label={closeLabel} className={s.close} onClick={onClose} />
        </div>
        <div className={s.body}>{children}</div>
      </aside>
    </>
  )
}
