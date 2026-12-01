import { Icon } from './Icon'
import s from './CloseButton.module.css'

export function CloseButton({ aoClicar, rotulo, pequeno }: { aoClicar: () => void; rotulo: string; pequeno?: boolean }) {
  return (
    <button type="button" className={[s.x, pequeno && s.sm].filter(Boolean).join(' ')} onClick={aoClicar} aria-label={rotulo}>
      <Icon nome="x" />
    </button>
  )
}
