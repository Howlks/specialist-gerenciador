'use client'
import { useSyncExternalStore } from 'react'

const nothing = () => () => undefined

/** false in the generated HTML and during hydration; true afterwards. To read the browser without a hydration mismatch. */
export const useMounted = () => useSyncExternalStore(nothing, () => true, () => false)
