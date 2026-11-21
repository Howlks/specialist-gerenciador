import type { ReactNode } from 'react'
import s from './Vazio.module.css'

/** principal: o título é o da página (h1), como no Meu setup vazio. */
export function Vazio({ titulo, principal, children }: { titulo?: ReactNode; principal?: boolean; children?: ReactNode }) {
  const Titulo = principal ? 'h1' : 'h2'
  return (
    <div className={s.vazio}>
      {titulo && <Titulo className={s.titulo}>{titulo}</Titulo>}
      {children}
    </div>
  )
}
