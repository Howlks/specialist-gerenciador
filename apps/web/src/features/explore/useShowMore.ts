'use client'
// How many cards the Explore list shows (site/explore-and-filters.md R38). The generated HTML has the whole list, for
// search engines and for whoever has no JavaScript; the CSS hides the cards past the first page before the first paint
// (html.js), and after hydration only the shown ones are rendered. The number lives in the history entry, with the
// filter it belongs to: the back button and a reload find the list as tall as it was, and another filter starts again.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

/** Cards on open, and how many each "Mostrar mais" adds. The CSS rule in Explore.module.css has the same number. */
export const PAGE_SIZE = 24
const STATE = 'saShown'

interface Shown {
  key: string
  n: number
}

function fromHistory(): Shown | null {
  const x = (history.state as Record<string, unknown> | null)?.[STATE] as Partial<Shown> | undefined
  return x && typeof x.key === 'string' && Number.isInteger(x.n) && Number(x.n) > PAGE_SIZE ? { key: x.key, n: Number(x.n) } : null
}

export interface ShowMore {
  /** How many cards to render: every one until the page is hydrated. */
  shown: number
  more: () => void
  /** Goes on the element around the cards: the focus moves to the first new one. */
  grid: RefObject<HTMLDivElement | null>
}

/** `key` names the list on the screen (the filter); `ready` is false in the generated HTML and in the hydration. */
export function useShowMore(key: string, total: number, ready: boolean): ShowMore {
  const [saved, setSaved] = useState<Shown | null>(null)
  const grid = useRef<HTMLDivElement>(null)
  const focusAt = useRef(-1)
  // Before the paint, so the browser finds the height it needs to go back to the old scroll position.
  useLayoutEffect(() => setSaved(fromHistory()), [])
  const n = saved?.key === key ? saved.n : PAGE_SIZE
  const more = useCallback(() => {
    focusAt.current = n
    const next = { key, n: n + PAGE_SIZE }
    setSaved(next)
    try {
      history.replaceState({ ...(history.state as object | null), [STATE]: next }, '')
    } catch {
      // no history: the number lasts while the page is open
    }
  }, [key, n])
  useEffect(() => {
    if (focusAt.current < 0) return
    grid.current?.querySelectorAll('article')[focusAt.current]?.querySelector<HTMLElement>('button[data-open]')?.focus()
    focusAt.current = -1
  }, [n])
  return { shown: ready ? Math.min(n, total) : total, more, grid }
}
