import type { ReactNode } from 'react'
import s from './Vazio.module.css'

/** principal: the title is the page title (h1), as in the empty My setup. */
export function Vazio({ titulo, principal, children }: { titulo?: ReactNode; principal?: boolean; children?: ReactNode }) {
  const Titulo = principal ? 'h1' : 'h2'
  return (
    <div className={s.vazio}>
      {titulo && <Titulo className={s.titulo}>{titulo}</Titulo>}
      {children}
    </div>
  )
}
