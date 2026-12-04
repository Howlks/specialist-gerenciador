'use client'
// Windows any screen can open: My PC, Support, Terms and App.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

export type WindowId = 'pc' | 'support' | 'terms' | 'app'

interface Value {
  current: WindowId | null
  open: (j: WindowId) => void
  close: () => void
}

const Context = createContext<Value>({ current: null, open: () => undefined, close: () => undefined })

export function WindowsProvider({ children }: { children: ReactNode }) {
  const [current, setWindow] = useState<WindowId | null>(null)
  const value = useMemo(() => ({ current, open: setWindow, close: () => setWindow(null) }), [current])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useWindows = () => useContext(Context)
