'use client'
import { createContext, useContext, type ReactNode } from 'react'
import { buildPublicConfig, type PublicConfig } from './config'

const Context = createContext<PublicConfig>(buildPublicConfig({}))

export function ConfigProvider({ config, children }: { config: PublicConfig; children: ReactNode }) {
  return <Context.Provider value={config}>{children}</Context.Provider>
}

export const useConfig = () => useContext(Context)
