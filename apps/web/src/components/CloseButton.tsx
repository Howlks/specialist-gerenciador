import { Icon } from './Icon'
import s from './CloseButton.module.css'

export function CloseButton({ onClick, label, small }: { onClick: () => void; label: string; small?: boolean }) {
  return (
    <button type="button" className={[s.x, small && s.sm].filter(Boolean).join(' ')} onClick={onClick} aria-label={label}>
      <Icon name="x" />
    </button>
  )
}
