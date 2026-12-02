import type { ReactNode } from 'react'
import s from './Empty.module.css'

/** principal: the title is the page title (h1), as in the empty My setup. */
export function Empty({ titulo, principal, children }: { titulo?: ReactNode; principal?: boolean; children?: ReactNode }) {
  const Title = principal ? 'h1' : 'h2'
  return (
    <div className={s.vazio}>
      {titulo && <Title className={s.titulo}>{titulo}</Title>}
      {children}
    </div>
  )
}
