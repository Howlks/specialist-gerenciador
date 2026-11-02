import { Icone } from './Icone'
import s from './BotaoFechar.module.css'

export function BotaoFechar({ aoClicar, rotulo, pequeno }: { aoClicar: () => void; rotulo: string; pequeno?: boolean }) {
  return (
    <button type="button" className={[s.x, pequeno && s.sm].filter(Boolean).join(' ')} onClick={aoClicar} aria-label={rotulo}>
      <Icone nome="x" />
    </button>
  )
}
