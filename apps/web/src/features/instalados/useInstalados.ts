'use client'
// O que está instalado: informado pelo app conectado ou marcado à mão ("Já tenho").
import { useCallback } from 'react'
import { useEstado } from '@/lib/estado'
import { usePonte } from '../app-ponte/PonteProvider'

export interface InfoInstalado {
  src: 'app' | 'manual'
  st?: string
  on?: boolean
  v?: string
}

export function useInstalados(): (id: string) => InfoInstalado | null {
  const { have } = useEstado()
  const ponte = usePonte()
  return useCallback(
    (id: string) => {
      const a = ponte.on ? ponte.itens[id] : undefined
      if (a) return { src: 'app', st: a.status, on: a.ativo, v: a.versao }
      return have.includes(id) ? { src: 'manual' } : null
    },
    [have, ponte.on, ponte.itens],
  )
}
