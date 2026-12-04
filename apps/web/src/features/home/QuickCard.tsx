import type { ReactNode } from 'react'
import { Icon, type IconName } from '@/components/Icon'
import s from './QuickCard.module.css'

/** Square card on the home page (My PC, App). */
export function QuickCard({ icon, title, labelFor, children }: { icon: IconName; title: ReactNode; labelFor?: string; children: ReactNode }) {
  const Title = labelFor ? 'label' : 'div'
  return (
    <div className={s.cartao}>
      <Title className={s.titulo} htmlFor={labelFor}>
        <Icon name={icon} />
        <span>{title}</span>
      </Title>
      {children}
    </div>
  )
}

export const quickClasses = s
