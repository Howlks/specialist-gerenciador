import type { ReactNode } from 'react'
import s from './Layout.module.css'

/** Title of the screen, the summary line and the buttons on the right. */
export function TopBar({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <>
      <h1>{title}</h1>
      {sub !== undefined && <span className={s.sub}>{sub}</span>}
      {actions && <div className={s.act}>{actions}</div>}
    </>
  )
}
