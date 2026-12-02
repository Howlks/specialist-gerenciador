'use client'
// Windows any screen can open: My PC, Support, Terms and App.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

export type WindowId = 'pc' | 'apoio' | 'termo' | 'app'

interface Value {
  janela: WindowId | null
  abrir: (j: WindowId) => void
  fechar: () => void
}

const Context = createContext<Value>({ janela: null, abrir: () => undefined, fechar: () => undefined })

export function WindowsProvider({ children }: { children: ReactNode }) {
  const [janela, setWindow] = useState<WindowId | null>(null)
  const value = useMemo(() => ({ janela, abrir: setWindow, fechar: () => setWindow(null) }), [janela])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export const useWindows = () => useContext(Context)
