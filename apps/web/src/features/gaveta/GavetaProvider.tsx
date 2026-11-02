'use client'
// Qual item está aberto na gaveta de detalhes.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { existeItem } from '@/lib/catalogo'

interface Valor {
  itemId: string | null
  abrirItem: (id: string) => void
  fecharItem: () => void
}

const Contexto = createContext<Valor>({ itemId: null, abrirItem: () => undefined, fecharItem: () => undefined })

export function GavetaProvider({ children }: { children: ReactNode }) {
  const [itemId, setItemId] = useState<string | null>(null)
  const abrirItem = useCallback((id: string) => {
    if (existeItem(id)) setItemId(id)
  }, [])
  const fecharItem = useCallback(() => setItemId(null), [])
  const valor = useMemo(() => ({ itemId, abrirItem, fecharItem }), [itemId, abrirItem, fecharItem])
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export const useGaveta = () => useContext(Contexto)
