'use client'
import { useSyncExternalStore } from 'react'

const nada = () => () => undefined

/** false in the generated HTML and during hydration; true afterwards. To read the browser without a hydration mismatch. */
export const useMontado = () => useSyncExternalStore(nada, () => true, () => false)
