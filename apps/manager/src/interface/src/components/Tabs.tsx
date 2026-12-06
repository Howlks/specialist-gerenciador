// WAI-ARIA tabs with automatic activation, the keyboard of the Instalados tabs (installed-screen.md R30): only the
// selected tab is in the Tab order; the left and right arrows (wrapping), Home and End move and select.
import { useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cx } from '../lib/format'
import s from './Tabs.module.css'

export interface TabItem<T extends string> {
  id: T
  label: ReactNode
  /** A number next to the name (the videos of an item). */
  count?: number
}

interface Props<T extends string> {
  label: string
  tabs: readonly TabItem<T>[]
  active: T
  onPick: (id: T) => void
  /** Element id of each tab: `${idPrefix}${id}`. */
  idPrefix: string
  panelId: string
  className?: string
}

export function Tabs<T extends string>({ label, tabs, active, onPick, idPrefix, panelId, className }: Props<T>) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const at = Math.max(0, tabs.findIndex((t) => t.id === active))
  const pick = (i: number, focus: boolean) => {
    const t = tabs[i]
    if (!t) return
    onPick(t.id)
    const b = buttons.current[i]
    if (focus) b?.focus()
    b?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }
  const onKey = (e: KeyboardEvent) => {
    const n = tabs.length
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : step ? (at + step + n) % n : -1
    if (to < 0) return
    e.preventDefault()
    pick(to, true)
  }
  return (
    <div role="tablist" aria-label={label} className={cx(s.tabs, className)} onKeyDown={onKey}>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={(b) => {
            buttons.current[i] = b
          }}
          id={`${idPrefix}${t.id}`}
          type="button"
          role="tab"
          aria-selected={i === at}
          aria-controls={panelId}
          tabIndex={i === at ? 0 : -1}
          onClick={() => pick(i, false)}
        >
          {t.label}
          {t.count != null && (
            <>
              {' '}
              <span className={s.count}>{t.count}</span>
            </>
          )}
        </button>
      ))}
    </div>
  )
}
