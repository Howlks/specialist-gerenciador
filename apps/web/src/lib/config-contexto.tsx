'use client'
import { createContext, useContext, type ReactNode } from 'react'
import { montarConfigPublica, type ConfigPublica } from './config'

const Contexto = createContext<ConfigPublica>(montarConfigPublica({}))

export function ConfigProvider({ config, children }: { config: ConfigPublica; children: ReactNode }) {
  return <Contexto.Provider value={config}>{children}</Contexto.Provider>
}

export const useConfig = () => useContext(Contexto)
