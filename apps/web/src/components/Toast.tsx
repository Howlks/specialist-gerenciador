'use client'
// Quick toast at the bottom of the screen, read by the screen reader. It may carry one link (the account toast after a
// sign-in, site/account-page.md R13); while it shows, the link can be clicked and reached by keyboard.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from '@/components/SiteLink'
import s from './Toast.module.css'

export interface ToastLink {
  href: string
  label: string
}

type Notify = (message: string, ms?: number, link?: ToastLink) => void
const Context = createContext<Notify>(() => undefined)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState('')
  const [link, setLink] = useState<ToastLink | null>(null)
  const [visible, setVisible] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const notify = useCallback<Notify>((message, ms = 2600, to) => {
    setMsg(message)
    setLink(to ?? null)
    setVisible(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setVisible(false), ms)
  }, [])
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <Context.Provider value={notify}>
      {children}
      <div className={[s.toast, visible && s.visible, visible && link && s.withLink].filter(Boolean).join(' ')} role="status" aria-live="polite">
        {msg}
        {visible && link && (
          <>
            {' '}
            <Link href={link.href} className={s.link} onClick={() => setVisible(false)}>
              {link.label}
            </Link>
          </>
        )}
      </div>
    </Context.Provider>
  )
}

export const useToast = () => useContext(Context)
