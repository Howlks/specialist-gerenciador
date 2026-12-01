import type { ReactNode } from 'react'
import { Icone, type NomeIcone } from '@/components/Icone'
import s from './CartaoRapido.module.css'

/** Square card on the home page (Find your pack, My PC, App). */
export function CartaoRapido({ icone, titulo, rotuloPara, children }: { icone: NomeIcone; titulo: ReactNode; rotuloPara?: string; children: ReactNode }) {
  const Titulo = rotuloPara ? 'label' : 'div'
  return (
    <div className={s.cartao}>
      <Titulo className={s.titulo} htmlFor={rotuloPara}>
        <Icone nome={icone} />
        <span>{titulo}</span>
      </Titulo>
      {children}
    </div>
  )
}

export const classesRapido = s
