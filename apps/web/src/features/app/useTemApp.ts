'use client'
import { useConfig } from '@/lib/config-contexto'
import { useEstado } from '@/lib/estado'
import { useMontado } from '@/lib/useMontado'
import { sistemaDoNavegador } from '../meu-pc/deteccao'
import { temAgente } from './links'

/** O Specialist Agent aparece no site quando o pacote do agente já está publicado. */
export function useTemApp(): boolean {
  return temAgente(useConfig().app)
}

/** Sistema do comando de instalação: o do Meu PC, senão o do navegador, senão Windows. */
export function sistemaDoComando(pcOs: string, navegador: string): 'win' | 'mac' | 'linux' {
  for (const o of [pcOs, navegador]) if (o === 'win' || o === 'mac' || o === 'linux') return o
  return 'win'
}

/** No celular não tem gerenciador: o endereço local só existe no computador. */
export function useNoCelular(): boolean {
  const { pc } = useEstado()
  const montado = useMontado()
  return pc.os === 'mobile' || (montado && sistemaDoNavegador() === 'mobile')
}
