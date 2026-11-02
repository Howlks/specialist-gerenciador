import type { ReactNode } from 'react'
import s from './Layout.module.css'

/** Título da tela, a linha de resumo e os botões da direita. */
export function TopBar({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <>
      <h1>{title}</h1>
      {sub !== undefined && <span className={s.sub}>{sub}</span>}
      {actions && <div className={s.act}>{actions}</div>}
    </>
  )
}
