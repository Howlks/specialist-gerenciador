'use client'
import { useConfig } from '@/lib/config-context'
import { useAppState } from '@/lib/state'
import { useMounted } from '@/lib/useMounted'
import { browserSystem } from '../my-pc/detection'
import { hasAgent } from './links'

/** Specialist Agent shows on the site when the agent package is already published. */
export function useHasApp(): boolean {
  return hasAgent(useConfig().app)
}

/** System for the install command: the one from My PC, otherwise the browser's, otherwise Windows. */
export function commandSystem(pcOs: string, browser: string): 'win' | 'mac' | 'linux' {
  for (const o of [pcOs, browser]) if (o === 'win' || o === 'mac' || o === 'linux') return o
  return 'win'
}

/** On a phone there is no manager: the local address only exists on the computer. */
export function useOnPhone(): boolean {
  const { pc } = useAppState()
  const mounted = useMounted()
  return pc.os === 'mobile' || (mounted && browserSystem() === 'mobile')
}
