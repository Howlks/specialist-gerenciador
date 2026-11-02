'use client'
// Conta Google (opcional): só existe quando o config tem o client ID do site.
import { createContext, useContext, type ReactNode } from 'react'

interface ValorConta {
  ligada: boolean
  /** Nomes dos computadores da conta que têm o item instalado. */
  computadoresCom: (id: string) => string[]
}

const Contexto = createContext<ValorConta>({ ligada: false, computadoresCom: () => [] })

export function ContaProvider({ children }: { children: ReactNode }) {
  return <Contexto.Provider value={{ ligada: false, computadoresCom: () => [] }}>{children}</Contexto.Provider>
}

export const useConta = () => useContext(Contexto)
