'use client'
// Screen filter in the page address (for sharing) and, in Explore, also saved in this browser.
// On open: the URL rules; with no filter in the URL, the saved one applies. Each change replaces the URL without adding a history step.
import { useCallback, useEffect, useRef, useState } from 'react'
import { deParams, filtroVazio, paraParams, temFiltroNaUrl, type Filtro } from '@specialist-agent/core/filtros'
import { lerEstado, mudarEstado } from '@/lib/estado'
import { doSalvo, paraSalvar } from './filtros'

function gravarUrl(f: Filtro) {
  try {
    const u = new URL(location.href)
    const p = paraParams(f, u.searchParams).toString()
    history.replaceState(history.state, '', u.pathname + (p ? `?${p}` : '') + u.hash)
  } catch {
    // no history: the filter only applies on this screen
  }
}

export interface UsoFiltro {
  f: Filtro
  mudar: (novo: Filtro | ((f: Filtro) => Filtro)) => void
  limpar: () => void
}

/** salvar: stores the filter in this browser (Explore stores it; Packs only use the URL). */
export function useFiltros({ salvar = true }: { salvar?: boolean } = {}): UsoFiltro {
  const [f, setF] = useState<Filtro>(filtroVazio)
  const atual = useRef(f)
  useEffect(() => {
    const p = new URLSearchParams(location.search)
    const daUrl = temFiltroNaUrl(p)
    atual.current = daUrl ? deParams(p) : salvar ? doSalvo(lerEstado().f) : filtroVazio()
    setF(atual.current)
    // The saved filter also goes into the URL: the copied link shows what is on the screen.
    if (!daUrl) gravarUrl(atual.current)
  }, [salvar])
  const mudar = useCallback(
    (novo: Filtro | ((f: Filtro) => Filtro)) => {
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
  const limpar = useCallback(() => mudar((a) => ({ ...filtroVazio(), ordem: a.ordem })), [mudar])
  return { f, mudar, limpar }
}
