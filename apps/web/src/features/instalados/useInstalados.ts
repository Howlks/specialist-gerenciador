'use client'
// What is installed, marked by hand ("Já tenho"). The manager on the computer shows the full list.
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
