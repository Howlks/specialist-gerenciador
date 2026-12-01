'use client'
// Screen filter in the page address (for sharing) and, in Explore, also saved in this browser.
// On open: the URL rules; with no filter in the URL, the saved one applies. Each change replaces the URL without adding a history step.
import { useCallback, useEffect, useRef, useState } from 'react'
import { fromParams, emptyFilter, toParams, hasFilterInUrl, type Filter } from '@specialist-agent/core/filters'
import { readState, changeState } from '@/lib/state'
import { fromSaved, toSave } from './filters'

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
  mudar: (update: Filter | ((f: Filter) => Filter)) => void
  limpar: () => void
}

/** salvar: stores the filter in this browser (Explore stores it; Packs only use the URL). */
export function useFilters({ salvar = true }: { salvar?: boolean } = {}): FiltersApi {
  const [f, setF] = useState<Filter>(emptyFilter)
  const current = useRef(f)
  useEffect(() => {
    const p = new URLSearchParams(location.search)
    const fromUrl = hasFilterInUrl(p)
    current.current = fromUrl ? fromParams(p) : salvar ? fromSaved(readState().f) : emptyFilter()
    setF(current.current)
    // The saved filter also goes into the URL: the copied link shows what is on the screen.
    if (!fromUrl) writeUrl(current.current)
  }, [salvar])
  const mudar = useCallback(
    (update: Filter | ((f: Filter) => Filter)) => {
      const next = typeof update === 'function' ? update(current.current) : update
      current.current = next
      setF(next)
      writeUrl(next)
      // The search is not saved: typing does not rewrite the state.
      const saved = toSave(next)
      if (salvar && readState().f?.p !== saved.p) changeState((e) => ({ ...e, f: saved }))
    },
    [salvar],
  )
  // Clears the search and all filters; the chosen order stays.
  const limpar = useCallback(() => mudar((a) => ({ ...emptyFilter(), ordem: a.ordem })), [mudar])
  return { f, mudar, limpar }
}
