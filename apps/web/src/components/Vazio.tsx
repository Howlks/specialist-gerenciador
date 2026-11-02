import type { ReactNode } from 'react'
import s from './Vazio.module.css'

export function Vazio({ titulo, children }: { titulo?: ReactNode; children?: ReactNode }) {
  return (
    <div className={s.vazio}>
      {titulo && <h2>{titulo}</h2>}
      {children}
    </div>
  )
}
