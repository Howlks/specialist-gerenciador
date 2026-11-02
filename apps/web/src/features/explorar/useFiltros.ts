'use client'
// Filtros do Explorar, salvos no navegador (a busca não fica salva).
import { useCallback, useMemo } from 'react'
import { mudarEstado, useEstado } from '@/lib/estado'
import { FILTROS_PADRAO, limparFiltros, type Filtros } from './filtros'

export function useFiltros(): [Filtros, (mudanca: Partial<Filtros>) => void, () => void] {
  const { f } = useEstado()
  const filtros = useMemo(() => limparFiltros(f), [f])
  const mudar = useCallback((mudanca: Partial<Filtros>) => mudarEstado((e) => ({ ...e, f: { ...limparFiltros(e.f), ...mudanca, q: '' } })), [])
  const limpar = useCallback(() => mudarEstado((e) => ({ ...e, f: { ...FILTROS_PADRAO } })), [])
  return [filtros, mudar, limpar]
}
