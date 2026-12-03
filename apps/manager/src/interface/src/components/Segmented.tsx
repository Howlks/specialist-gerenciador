import s from './Segmented.module.css'

interface Props<T extends string | number> {
  label?: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}

/** Side-by-side buttons where only one stays selected. */
export function Segmented<T extends string | number>({ label, value, options, onChange }: Props<T>) {
  return (
    <div className={s.seg} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
