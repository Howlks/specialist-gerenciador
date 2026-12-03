'use client'
// Which item is open in the details drawer. The URL follows it as `?item=<id>` (a shareable link that
// a reload reopens), replaced without a history step and keeping the other parameters.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { itemExists } from '@/lib/catalog'

interface Value {
  itemId: string | null
  abrirItem: (id: string) => void
  fecharItem: () => void
}

const Context = createContext<Value>({ itemId: null, abrirItem: () => undefined, fecharItem: () => undefined })

function writeItemUrl(id: string | null) {
  try {
    const u = new URL(location.href)
    if (u.searchParams.get('item') === id) return
    if (id) u.searchParams.set('item', id)
    else u.searchParams.delete('item')
    history.replaceState(history.state, '', u.pathname + u.search + u.hash)
  } catch {
    // no history: the drawer still opens and closes
  }
}

export function DrawerProvider({ children }: { children: ReactNode }) {
  const [itemId, setItemId] = useState<string | null>(null)
  const abrirItem = useCallback((id: string) => {
    if (!itemExists(id)) return
    setItemId(id)
    writeItemUrl(id)
  }, [])
  const fecharItem = useCallback(() => {
    setItemId(null)
    writeItemUrl(null)
  }, [])
  const value = useMemo(() => ({ itemId, abrirItem, fecharItem }), [itemId, abrirItem, fecharItem])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useDrawer = () => useContext(Context)
