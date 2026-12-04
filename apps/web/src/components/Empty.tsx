import type { ReactNode } from 'react'
import s from './Empty.module.css'

/** principal: the title is the page title (h1), as in the empty My setup. */
export function Empty({ title, primary, children }: { title?: ReactNode; primary?: boolean; children?: ReactNode }) {
  const Title = primary ? 'h1' : 'h2'
  return (
    <div className={s.vazio}>
      {title && <Title className={s.titulo}>{title}</Title>}
      {children}
    </div>
  )
}
