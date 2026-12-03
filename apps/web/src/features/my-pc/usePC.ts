'use client'
import { useCallback } from 'react'
import type { Item } from '@/lib/catalog'
import { changeState, useAppState, type PC } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { autodetect } from './detection'
import { verdict, type Verdict } from './verdict'

export const usePC = () => useAppState().pc

/** Verdict of each item for the current computer, in the page language. */
export function useVerdict(): (m: Item) => Verdict {
  const pc = usePC()
  const T = useT()
  return useCallback((m: Item) => verdict(m, pc, T), [pc, T])
}

export function savePC(pc: PC): void {
  changeState((e) => ({ ...e, pc, os: pc.os === 'mac' || pc.os === 'win' ? pc.os : e.os }))
}

/**
 * On the first visit, detects the computer on its own and picks the scripts' system. On Linux it picks none: there is
 * no Linux script, and the scripts box says so instead of offering the Windows one.
 */
export function detectOnFirstVisit(): void {
  changeState((e) => {
    let pc = e.pc
    if (!pc.src) {
      const d = autodetect()
      pc = { ...d, src: d.brand ? 'auto' : '' }
    }
    const os = e.os || (pc.os === 'mac' ? 'mac' : pc.os === 'linux' ? '' : 'win')
    return pc === e.pc && os === e.os ? e : { ...e, pc, os }
  })
}
