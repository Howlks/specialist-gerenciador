'use client'
// Filtro da tela no endereço da página (para compartilhar) e, no Explorar, também salvo neste navegador.
// Ao abrir: a URL manda; sem filtro na URL, vale o salvo. Cada mudança troca a URL sem criar um passo no histórico.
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
    // sem history: o filtro vale só nesta tela
  }
}

export interface UsoFiltro {
  f: Filtro
  mudar: (novo: Filtro | ((f: Filtro) => Filtro)) => void
  limpar: () => void
}

/** salvar: guarda o filtro neste navegador (o Explorar guarda; os Packs só usam a URL). */
export function useFiltros({ salvar = true }: { salvar?: boolean } = {}): UsoFiltro {
  const [f, setF] = useState<Filtro>(filtroVazio)
  const atual = useRef(f)
  useEffect(() => {
    const p = new URLSearchParams(location.search)
    const daUrl = temFiltroNaUrl(p)
    atual.current = daUrl ? deParams(p) : salvar ? doSalvo(lerEstado().f) : filtroVazio()
    setF(atual.current)
    // O filtro salvo também vai para a URL: o link copiado mostra o que está na tela.
    if (!daUrl) gravarUrl(atual.current)
  }, [salvar])
  const mudar = useCallback(
    (novo: Filtro | ((f: Filtro) => Filtro)) => {
      const prox = typeof novo === 'function' ? novo(atual.current) : novo
      atual.current = prox
      setF(prox)
      gravarUrl(prox)
      // A busca não fica salva: digitar não regrava o estado.
      const salvo = paraSalvar(prox)
      if (salvar && lerEstado().f?.p !== salvo.p) mudarEstado((e) => ({ ...e, f: salvo }))
    },
    [salvar],
  )
  // Limpa a busca e todos os filtros; a ordem escolhida fica.
  const limpar = useCallback(() => mudar((a) => ({ ...filtroVazio(), ordem: a.ordem })), [mudar])
  return { f, mudar, limpar }
}
