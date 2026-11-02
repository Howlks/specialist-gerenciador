'use client'
import { useCallback } from 'react'
import type { Item } from '@/lib/catalogo'
import { mudarEstado, useEstado, type PC } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { autodetectar } from './deteccao'
import { veredito, type Veredito } from './veredito'

export const usePC = () => useEstado().pc

/** Veredito de cada item para o computador atual, no idioma da página. */
export function useVeredito(): (m: Item) => Veredito {
  const pc = usePC()
  const T = useT()
  return useCallback((m: Item) => veredito(m, pc, T), [pc, T])
}

export function salvarPC(pc: PC): void {
  mudarEstado((e) => ({ ...e, pc, os: pc.os === 'mac' || pc.os === 'win' ? pc.os : e.os }))
}

/** Na primeira visita, detecta o computador sozinho e escolhe o sistema dos scripts. */
export function detectarNaPrimeiraVisita(): void {
  mudarEstado((e) => {
    let pc = e.pc
    if (!pc.src) {
      const d = autodetectar()
      pc = { ...d, src: d.brand ? 'auto' : '' }
    }
    const os = e.os || (pc.os === 'mac' ? 'mac' : 'win')
    return pc === e.pc && os === e.os ? e : { ...e, pc, os }
  })
}
