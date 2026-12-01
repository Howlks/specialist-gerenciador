'use client'
// Quick toast at the bottom of the screen, read by the screen reader.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import s from './Toast.module.css'

type Avisar = (mensagem: string, ms?: number) => void
const Contexto = createContext<Avisar>(() => undefined)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState('')
  const [visivel, setVisivel] = useState(false)
  const tempo = useRef<ReturnType<typeof setTimeout>>(undefined)
  const avisar = useCallback<Avisar>((mensagem, ms = 2600) => {
    setMsg(mensagem)
    setVisivel(true)
    clearTimeout(tempo.current)
    tempo.current = setTimeout(() => setVisivel(false), ms)
  }, [])
  useEffect(() => () => clearTimeout(tempo.current), [])
  return (
    <Contexto.Provider value={avisar}>
      {children}
      <div className={[s.toast, visivel && s.visivel].filter(Boolean).join(' ')} role="status" aria-live="polite">
        {msg}
      </div>
    </Contexto.Provider>
  )
}

export const useToast = () => useContext(Contexto)
