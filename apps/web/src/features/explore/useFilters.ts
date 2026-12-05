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
  /** The filter of the link (or the saved one) is already applied; before that, `f` is the empty filter of the generated HTML. */
  ready: boolean
}

interface Options {
  /** Stores the filter in this browser (Explore stores it; Packs only use the URL). */
  save?: boolean
  /** Drops what this screen does not offer, on open and on every change (default: the site rule).
   *  Returns the same object when nothing changes. Keep it a module-level function: it is an effect dependency. */
  normalize?: (f: Filter) => Filter
}

/** The filter the screen opens with: the URL's or, with none there, the saved one. `rewrite`: the URL must show it. */
function openingFilter(save: boolean, normalize: (f: Filter) => Filter): { f: Filter; rewrite: boolean } {
  const p = new URLSearchParams(location.search)
  const fromUrl = hasFilterInUrl(p)
  const read = fromUrl ? fromParams(p) : save ? fromSaved(readState().f) : emptyFilter()
  const f = normalize(read)
  return { f, rewrite: !fromUrl || f !== read }
}

/** The page was already hydrated once. The generated HTML only matters to the first render: a later mount (the router
 *  mounts the page again right after it opens, or a click from another page) starts with the filter, with no frame of the full list. */
let hydrated = false

export function useFilters({ save = true, normalize = forSite }: Options = {}): FiltersApi {
  const [f, setF] = useState<Filter>(() => (hydrated ? openingFilter(save, normalize).f : emptyFilter()))
  const [ready, setReady] = useState(hydrated)
  const current = useRef(f)
  useEffect(() => {
    hydrated = true
    const open = openingFilter(save, normalize)
    if (toParams(open.f).toString() !== toParams(current.current).toString()) {
      current.current = open.f
      setF(open.f)
    }
    setReady(true)
    // The saved filter also goes into the URL: the copied link shows what is on the screen.
    // A link with values this screen does not offer is rewritten without them.
    if (open.rewrite) writeUrl(open.f)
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
  return { f, change, clear, ready }
}
