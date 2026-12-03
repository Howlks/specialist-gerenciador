import type { ReactNode } from 'react'
import { Icon, type IconName } from '../../components/Icon'
import s from './Plan.module.css'

export interface PlanLine {
  key: string
  icon: IconName
  tone: 'ok' | 'no' | 'slow' | 'info'
  name: ReactNode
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
          {i.note && <small>{i.note}</small>}
        </div>
      ))}
    </div>
  )
}
