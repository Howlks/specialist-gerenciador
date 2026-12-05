'use client'
// At the top: "Entrar com Google" or the account photo with the menu. With expired access, a discreet "Sincronizar".
// Hidden when sign-in is not configured.
import { useEffect, useId, useRef, useState } from 'react'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useAccount } from './AccountProvider'
import { ComputersDialog } from './ComputersDialog'
import { AccountMenu } from './AccountMenu'
import s from './AccountButton.module.css'

/** `short`: always the short label ("Entrar"), for the header row, where the space is counted; the name stays the full one. */
export function AccountButton({ className, short = false }: { className?: string; short?: boolean }) {
  const T = useT()
  const account = useAccount()
  const [open, setOpen] = useState(false)
  const [pcs, setPcs] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const outside = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', esc)
    }
  }, [open])
  if (!account.enabled) return null
  const u = account.user
  if (!u) {
    return (
      <Button size="sm" icon="enter" className={className} onClick={account.signIn} aria-label={T.t('account.signIn')} title={short ? T.t('account.signIn') : undefined}>
        {!short && <span className={s.long}>{T.t('account.signIn')}</span>}
        <span className={short ? undefined : s.short}>{T.t('account.signInShort')}</span>
      </Button>
    )
  }
  return (
    <div ref={box} className={[s.account, className].filter(Boolean).join(' ')}>
      {!account.active && (
        <Button size="sm" icon="refresh" onClick={account.signIn} aria-label={T.t('account.expiredAria')}>
          {T.t('account.expired')}
        </Button>
      )}
      <button type="button" className={[s.avatar, !account.active && s.expired].filter(Boolean).join(' ')} aria-expanded={open} aria-controls={id} aria-label={T.t('account.menuAria', { x: u.email })} onClick={() => setOpen((a) => !a)}>
        {u.foto ? <img src={u.foto} alt="" referrerPolicy="no-referrer" /> : (u.nome || u.email).charAt(0).toUpperCase()}
      </button>
      {open && <AccountMenu id={id} close={() => setOpen(false)} showComputers={() => (setOpen(false), setPcs(true))} />}
      <ComputersDialog open={pcs} close={() => setPcs(false)} />
    </div>
  )
}
