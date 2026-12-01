'use client'
// Modal window with the native <dialog>: the browser handles focus, Esc and the dimmed backdrop.
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { BotaoFechar } from './BotaoFechar'
import s from './Dialogo.module.css'

interface Props {
  aberto: boolean
  aoFechar: () => void
  titulo: ReactNode
  largo?: boolean
  acoes?: ReactNode
  children: ReactNode
}

export function Dialogo({ aberto, aoFechar, titulo, largo, acoes, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const T = useT()
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (aberto && !d.open) d.showModal()
    else if (!aberto && d.open) d.close()
  }, [aberto])
  return (
    <dialog
      ref={ref}
      className={[s.dialogo, largo && s.largo].filter(Boolean).join(' ')}
      aria-labelledby={id}
      onClose={aoFechar}
      onClick={(e) => {
        if (e.target === e.currentTarget) aoFechar()
      }}
    >
      {aberto && (
        <div className={s.corpo}>
          <div className={s.topo}>
            <h2 id={id}>{titulo}</h2>
            <BotaoFechar aoClicar={aoFechar} rotulo={T.t('ui.close')} />
          </div>
          {children}
          {acoes && <div className={s.acoes}>{acoes}</div>}
        </div>
      )}
    </dialog>
  )
}
