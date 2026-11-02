'use client'
// O que está instalado, marcado à mão ("Já tenho"). O gerenciador no computador mostra a lista completa.
import { useCallback } from 'react'
import { useEstado } from '@/lib/estado'

export interface InfoInstalado {
  src: 'app' | 'manual'
  st?: string
  on?: boolean
  v?: string
}

export function useInstalados(): (id: string) => InfoInstalado | null {
  const { have } = useEstado()
  return useCallback((id: string) => (have.includes(id) ? { src: 'manual' } : null), [have])
}
