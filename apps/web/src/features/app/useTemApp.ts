'use client'
import { useConfig } from '@/lib/config-contexto'
import { useEstado } from '@/lib/estado'
import { useMontado } from '@/lib/useMontado'
import { sistemaDoNavegador } from '../meu-pc/deteccao'
import { temAgente } from './links'

/** Specialist Agent shows on the site when the agent package is already published. */
export function useTemApp(): boolean {
  return temAgente(useConfig().app)
}

/** System for the install command: the one from My PC, otherwise the browser's, otherwise Windows. */
export function sistemaDoComando(pcOs: string, navegador: string): 'win' | 'mac' | 'linux' {
  for (const o of [pcOs, navegador]) if (o === 'win' || o === 'mac' || o === 'linux') return o
  return 'win'
}

/** On a phone there is no manager: the local address only exists on the computer. */
export function useNoCelular(): boolean {
  const { pc } = useEstado()
  const montado = useMontado()
  return pc.os === 'mobile' || (montado && sistemaDoNavegador() === 'mobile')
}
