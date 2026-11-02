'use client'
import { useConfig } from '@/lib/config-contexto'
import { temDownload } from './links'
import { usePonte } from './PonteProvider'

/** O app aparece no site quando há instalador publicado ou quando ele já está conectado. */
export function useTemApp(): boolean {
  const { app } = useConfig()
  const ponte = usePonte()
  return ponte.on || temDownload(app.downloads)
}

/** Sistema para o botão de download: o do Meu PC, senão o do navegador, senão Windows. */
export function sistemaDownload(pcOs: string, navegador: string): 'win' | 'mac' | 'linux' {
  for (const o of [pcOs, navegador]) if (o === 'win' || o === 'mac' || o === 'linux') return o
  return 'win'
}
