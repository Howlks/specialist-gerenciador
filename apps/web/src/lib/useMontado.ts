'use client'
import { useSyncExternalStore } from 'react'

const nada = () => () => undefined

/** false no HTML gerado e durante a hidratação; true depois. Para ler o navegador sem diferença na hidratação. */
export const useMontado = () => useSyncExternalStore(nada, () => true, () => false)
