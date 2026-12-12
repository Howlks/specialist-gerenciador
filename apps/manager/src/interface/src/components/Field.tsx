import type { ReactNode, Ref } from 'react'
import { cx } from '../lib/format'
import { Icon } from './Icon'
import s from './Field.module.css'

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className={s.toolbar}>{children}</div>
}

interface SearchProps {
  label: string
  placeholder: string
  value: string
  onChange: (v: string) => void
  grow?: boolean
  /** To give the focus back to the field (for example, after a button that hides itself). */
  inputRef?: Ref<HTMLInputElement>
}

/** Search field; Ctrl/Cmd+F moves the focus to it. */
export function SearchField({ label, placeholder, value, onChange, grow, inputRef }: SearchProps) {
  return (
    <label className={cx(s.search, grow && s.grow)}>
      <Icon name="search" />
      <span className={s.sr}>{label}</span>
      <input ref={inputRef} type="search" data-search placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

interface SelectProps {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}

interface NumberProps {
  label: string
  value: string
  onChange: (v: string) => void
  /** The unit shown in the empty field (for example, "GB"). */
  placeholder?: string
  invalid?: boolean
  /** The id of the text that says why the value is refused. */
  describedBy?: string
}

/** Short number field (for example, GB). The value stays as text so the user can clear it. */
export function NumberField({ label, value, onChange, placeholder, invalid, describedBy }: NumberProps) {
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      className={cx(s.sel, s.num)}
      aria-label={label}
      placeholder={placeholder}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}

export function Select({ label, value, onChange, options }: SelectProps) {
  return (
    <select className={s.sel} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}
