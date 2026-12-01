import type { ReactNode } from 'react'
import { Switch } from '../../components/Switch'
import s from './Settings.module.css'

export function SettingsList({ children }: { children: ReactNode }) {
  return <div className={s.set}>{children}</div>
}

/** Settings row: title, explanation and the control on the right. */
export function SettingRow({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className={s.row}>
      <div className={s.text}>
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </div>
      {children}
    </div>
  )
}

export function SwitchRow({ title, sub, checked, onChange }: { title: string; sub: ReactNode; checked: boolean; onChange: () => void }) {
  return (
    <SettingRow title={title} sub={sub}>
      <Switch checked={checked} label={title} onChange={onChange} />
    </SettingRow>
  )
}

export const legalClass = s.legal
