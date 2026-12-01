import { Icon } from './Icon'
import s from './Minis.module.css'

export interface Mini {
  key: string
  label: string
  done?: boolean
}

/** List of names in clickable pills; the checked ones turn green, with a check mark. */
export function Minis({ items, onPick }: { items: Mini[]; onPick: (key: string) => void }) {
  return (
    <div className={s.minis}>
      {items.map((m) => (
        <button key={m.key} type="button" className={m.done ? s.have : undefined} onClick={() => onPick(m.key)}>
          {m.done && <Icon name="check" />}
          {m.label}
        </button>
      ))}
    </div>
  )
}
