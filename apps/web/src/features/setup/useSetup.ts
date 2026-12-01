'use client'
// Enabling and disabling My setup items, with the warnings.
import { useMemo } from 'react'
import { itemPorId } from '@/lib/catalogo'
import { mudarEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { useToast } from '@/components/Toast'

export function useAcoesSetup() {
  const T = useT()
  const avisar = useToast()
  return useMemo(() => {
    const alternar = (id: string) => {
      const m = itemPorId(id)
      if (!m) return
      mudarEstado((e) => {
        if (e.setup.includes(id)) {
          avisar(T.t('toast.out', { x: T.nome(m) }))
          return { ...e, setup: e.setup.filter((x) => x !== id) }
        }
        const extra = m.deps.filter((d) => !e.setup.includes(d)).flatMap((d) => itemPorId(d) ?? [])
        avisar(T.t('toast.in', { x: T.nome(m) }) + (extra.length ? T.t('toast.with', { x: extra.map((d) => T.nome(d)).join(T.t('ui.and')) }) : ''))
        return { ...e, setup: [...e.setup, id] }
      })
    }
    const adicionar = (ids: readonly string[], rotulo?: string) => {
      mudarEstado((e) => {
        const novos = ids.filter((id, ix) => itemPorId(id) && !e.setup.includes(id) && ids.indexOf(id) === ix)
        avisar(novos.length ? T.tn('toast.many', novos.length, { x: rotulo || T.t('toast.pack') }) : T.t('toast.already'))
        return novos.length ? { ...e, setup: [...e.setup, ...novos] } : e
      })
    }
    const trocarTudo = (ids: string[]) => mudarEstado((e) => ({ ...e, setup: ids }))
    return { alternar, adicionar, trocarTudo }
  }, [T, avisar])
}
