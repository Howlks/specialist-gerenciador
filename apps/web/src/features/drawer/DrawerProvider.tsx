'use client'
// Which item is open in the details drawer.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { itemExists } from '@/lib/catalog'

interface Value {
  itemId: string | null
  abrirItem: (id: string) => void
  fecharItem: () => void
}

const Context = createContext<Value>({ itemId: null, abrirItem: () => undefined, fecharItem: () => undefined })

export function DrawerProvider({ children }: { children: ReactNode }) {
  const [itemId, setItemId] = useState<string | null>(null)
  const abrirItem = useCallback((id: string) => {
    if (itemExists(id)) setItemId(id)
  }, [])
  const fecharItem = useCallback(() => setItemId(null), [])
  const value = useMemo(() => ({ itemId, abrirItem, fecharItem }), [itemId, abrirItem, fecharItem])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useDrawer = () => useContext(Context)
