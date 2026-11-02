'use client'
// Janelas que qualquer tela pode abrir: Meu PC, Apoio, Termo e App.
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'

export type Janela = 'pc' | 'apoio' | 'termo' | 'app'

interface Valor {
  janela: Janela | null
  abrir: (j: Janela) => void
  fechar: () => void
}

const Contexto = createContext<Valor>({ janela: null, abrir: () => undefined, fechar: () => undefined })

export function JanelasProvider({ children }: { children: ReactNode }) {
  const [janela, setJanela] = useState<Janela | null>(null)
  const valor = useMemo(() => ({ janela, abrir: setJanela, fechar: () => setJanela(null) }), [janela])
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export const useJanelas = () => useContext(Contexto)
