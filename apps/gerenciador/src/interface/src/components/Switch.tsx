import s from './Switch.module.css'

interface Props {
  checked: boolean
  label: string
  onChange: () => void
  busy?: boolean
}

export function Switch({ checked, label, onChange, busy }: Props) {
  return (
    <button
      type="button"
      className={s.switch}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-busy={busy || undefined}
      disabled={busy}
      onClick={(e) => {
        e.stopPropagation()
        onChange()
      }}
    />
  )
}
