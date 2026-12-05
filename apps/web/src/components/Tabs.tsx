'use client'
// WAI-ARIA tabs (automatic activation), the same keyboard as the home tabs: only the selected tab is in the Tab order;
// the arrows (wrapping), Home and End move and select. The picked tab scrolls into view when the list scrolls sideways.
import { useRef, type KeyboardEvent, type ReactNode } from 'react'

export interface TabItem<T extends string> {
  id: T
  label: ReactNode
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
    <div role="tablist" aria-label={label} className={className} onKeyDown={onKey}>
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
        </button>
      ))}
    </div>
  )
}
