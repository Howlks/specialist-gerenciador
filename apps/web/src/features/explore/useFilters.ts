'use client'
// Screen filter in the page address (for sharing) and, in Explore, also saved in this browser.
// On open: the URL rules; with no filter in the URL, the saved one applies. Each change replaces the URL without adding a history step.
import { useCallback, useEffect, useRef, useState } from 'react'
import { fromParams, emptyFilter, toParams, hasFilterInUrl, type Filter } from '@specialist-agent/core/filters'
import { readState, changeState } from '@/lib/state'
import { forSite, fromSaved, toSave } from './filters'

function writeUrl(f: Filter) {
  try {
    const u = new URL(location.href)
    const p = toParams(f, u.searchParams).toString()
    history.replaceState(history.state, '', u.pathname + (p ? `?${p}` : '') + u.hash)
  } catch {
    // no history: the filter only applies on this screen
  }
}

export interface FiltersApi {
  f: Filter
  change: (update: Filter | ((f: Filter) => Filter)) => void
  clear: () => void
}

interface Options {
  /** Stores the filter in this browser (Explore stores it; Packs only use the URL). */
  save?: boolean
  /** Drops what this screen does not offer, on open and on every change (default: the site rule).
   *  Returns the same object when nothing changes. Keep it a module-level function: it is an effect dependency. */
  normalize?: (f: Filter) => Filter
}

export function useFilters({ save = true, normalize = forSite }: Options = {}): FiltersApi {
  const [f, setF] = useState<Filter>(emptyFilter)
  const current = useRef(f)
  useEffect(() => {
    const p = new URLSearchParams(location.search)
    const fromUrl = hasFilterInUrl(p)
    const read = fromUrl ? fromParams(p) : save ? fromSaved(readState().f) : emptyFilter()
    current.current = normalize(read)
    setF(current.current)
    // The saved filter also goes into the URL: the copied link shows what is on the screen.
    // A link with values this screen does not offer is rewritten without them.
    if (!fromUrl || current.current !== read) writeUrl(current.current)
  }, [save, normalize])
  const change = useCallback(
    (update: Filter | ((f: Filter) => Filter)) => {
      const next = normalize(typeof update === 'function' ? update(current.current) : update)
      current.current = next
      setF(next)
      writeUrl(next)
      // The search is not saved: typing does not rewrite the state.
      const saved = toSave(next)
      if (save && readState().f?.p !== saved.p) changeState((e) => ({ ...e, f: saved }))
    },
    [save, normalize],
  )
  // Clears the search and all filters; the chosen order stays.
  const clear = useCallback(() => change((a) => ({ ...emptyFilter(), order: a.order })), [change])
  return { f, change, clear }
}
