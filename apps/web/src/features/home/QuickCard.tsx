import type { ReactNode } from 'react'
import { Icon, type IconName } from '@/components/Icon'
import s from './QuickCard.module.css'

/** Square card on the home page (Find your pack, My PC, App). */
export function QuickCard({ icone, titulo, rotuloPara, children }: { icone: IconName; titulo: ReactNode; rotuloPara?: string; children: ReactNode }) {
  const Title = rotuloPara ? 'label' : 'div'
  return (
    <div className={s.cartao}>
      <Title className={s.titulo} htmlFor={rotuloPara}>
        <Icon nome={icone} />
        <span>{titulo}</span>
      </Title>
      {children}
    </div>
  )
}

export const quickClasses = s
