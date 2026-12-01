'use client'
// Screen filter in the page address (for sharing) and, in Explore, also saved in this browser.
// On open: the URL rules; with no filter in the URL, the saved one applies. Each change replaces the URL without adding a history step.
import { useCallback, useEffect, useRef, useState } from 'react'
import { fromParams, emptyFilter, toParams, hasFilterInUrl, type Filter } from '@specialist-agent/core/filters'
import { lerEstado, mudarEstado } from '@/lib/estado'
import { doSalvo, paraSalvar } from './filtros'

function gravarUrl(f: Filter) {
  try {
    const u = new URL(location.href)
    const p = toParams(f, u.searchParams).toString()
    history.replaceState(history.state, '', u.pathname + (p ? `?${p}` : '') + u.hash)
  } catch {
    // no history: the filter only applies on this screen
  }
}

export interface UsoFiltro {
  f: Filter
  mudar: (novo: Filter | ((f: Filter) => Filter)) => void
  limpar: () => void
}

/** salvar: stores the filter in this browser (Explore stores it; Packs only use the URL). */
export function useFiltros({ salvar = true }: { salvar?: boolean } = {}): UsoFiltro {
  const [f, setF] = useState<Filter>(emptyFilter)
  const atual = useRef(f)
  useEffect(() => {
    const p = new URLSearchParams(location.search)
    const daUrl = hasFilterInUrl(p)
    atual.current = daUrl ? fromParams(p) : salvar ? doSalvo(lerEstado().f) : emptyFilter()
    setF(atual.current)
    // The saved filter also goes into the URL: the copied link shows what is on the screen.
    if (!daUrl) gravarUrl(atual.current)
  }, [salvar])
  const mudar = useCallback(
    (novo: Filter | ((f: Filter) => Filter)) => {
      const prox = typeof novo === 'function' ? novo(atual.current) : novo
      atual.current = prox
      setF(prox)
      gravarUrl(prox)
      // The search is not saved: typing does not rewrite the state.
      const salvo = paraSalvar(prox)
      if (salvar && lerEstado().f?.p !== salvo.p) mudarEstado((e) => ({ ...e, f: salvo }))
    },
    [salvar],
  )
  // Clears the search and all filters; the chosen order stays.
  const limpar = useCallback(() => mudar((a) => ({ ...emptyFilter(), ordem: a.ordem })), [mudar])
  return { f, mudar, limpar }
}
