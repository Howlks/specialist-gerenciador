'use client'
// What is installed, marked by hand ("Já tenho"). The manager on the computer shows the full list.
import { useCallback } from 'react'
import { useAppState } from '@/lib/state'

export interface InstalledInfo {
  src: 'app' | 'manual'
  st?: string
  on?: boolean
  v?: string
}

export function useInstalled(): (id: string) => InstalledInfo | null {
  const { have } = useAppState()
  return useCallback((id: string) => (have.includes(id) ? { src: 'manual' } : null), [have])
}
