import type { ReactNode } from 'react'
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
}

/** Campo de busca; Ctrl/Cmd+F leva o foco para ele. */
export function SearchField({ label, placeholder, value, onChange, grow }: SearchProps) {
  return (
    <label className={cx(s.search, grow && s.grow)}>
      <Icon name="search" />
      <span className={s.sr}>{label}</span>
      <input type="search" data-search placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

interface SelectProps {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}

/** Campo de número curto (por exemplo, GB). O valor fica em texto para a pessoa poder apagar. */
export function NumberField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <input type="number" inputMode="decimal" min={0} className={cx(s.sel, s.num)} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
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
