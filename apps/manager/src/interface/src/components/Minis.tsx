import { Icon } from './Icon'
import s from './Minis.module.css'

export interface Mini {
  key: string
  label: string
  done?: boolean
}

/** List of names in clickable pills; the checked ones turn green, with a check mark; the screen reader hears the name and `doneLabel` ("Alfa (Instalado)"). */
export function Minis({ items, doneLabel, onPick }: { items: Mini[]; doneLabel?: string; onPick: (key: string) => void }) {
  return (
    <div className={s.minis}>
      {items.map((m) => (
        <button
          key={m.key}
          type="button"
          className={m.done ? s.have : undefined}
          aria-label={m.done && doneLabel ? `${m.label} (${doneLabel})` : undefined}
          onClick={() => onPick(m.key)}
        >
          {m.done && <Icon name="check" />}
          {m.label}
        </button>
      ))}
    </div>
  )
}
