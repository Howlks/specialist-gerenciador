import type { ReactNode } from 'react'
import { Tag } from '../../components/Badges'
import { Icon, type IconName } from '../../components/Icon'
import s from './Plan.module.css'

export interface PlanLine {
  key: string
  icon: IconName
  tone: 'ok' | 'no' | 'slow' | 'info'
  name: ReactNode
  /** The AI it goes into. */
  to?: string
  note?: ReactNode
}

/** Short list with a colored icon, the name and a remark. */
export function PlanItems({ items }: { items: PlanLine[] }) {
  return (
    <div className={s.items}>
      {items.map((i) => (
        <div key={i.key}>
          <span className={s[i.tone]}>
            <Icon name={i.icon} />
          </span>
          <b>{i.name}</b>
          {i.to && <Tag>{i.to}</Tag>}
          {i.note && <small>{i.note}</small>}
        </div>
      ))}
    </div>
  )
}
