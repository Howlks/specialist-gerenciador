'use client'
// Quick toast at the bottom of the screen, read by the screen reader.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import s from './Toast.module.css'

type Notify = (message: string, ms?: number) => void
const Context = createContext<Notify>(() => undefined)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState('')
  const [visible, setVisible] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const notify = useCallback<Notify>((message, ms = 2600) => {
    setMsg(message)
    setVisible(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setVisible(false), ms)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <Context.Provider value={notify}>
      {children}
      <div className={[s.toast, visible && s.visivel].filter(Boolean).join(' ')} role="status" aria-live="polite">
        {msg}
      </div>
    </Context.Provider>
  )
}

export const useToast = () => useContext(Context)
