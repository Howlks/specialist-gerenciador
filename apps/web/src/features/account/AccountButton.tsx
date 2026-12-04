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

export function AccountButton({ className }: { className?: string }) {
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
  if (!account.ligada) return null
  const u = account.usuario
  if (!u) {
    return (
      <Button tamanho="sm" icone="entrar" className={className} onClick={account.entrar} aria-label={T.t('account.entrar')}>
        <span className={s.longo}>{T.t('account.entrar')}</span>
        <span className={s.curto}>{T.t('account.entrarCurto')}</span>
      </Button>
    )
  }
  return (
    <div ref={box} className={[s.conta, className].filter(Boolean).join(' ')}>
      {!account.ativa && (
        <Button tamanho="sm" icone="refresh" onClick={account.entrar} aria-label={T.t('account.vencidoAria')}>
          {T.t('account.vencido')}
        </Button>
      )}
      <button type="button" className={[s.avatar, !account.ativa && s.vencida].filter(Boolean).join(' ')} aria-expanded={open} aria-controls={id} aria-label={T.t('account.menuAria', { x: u.email })} onClick={() => setOpen((a) => !a)}>
        {u.foto ? <img src={u.foto} alt="" referrerPolicy="no-referrer" /> : (u.nome || u.email).charAt(0).toUpperCase()}
      </button>
      {open && <AccountMenu id={id} fechar={() => setOpen(false)} verComputadores={() => (setOpen(false), setPcs(true))} />}
      <ComputersDialog aberto={pcs} fechar={() => setPcs(false)} />
    </div>
  )
}
