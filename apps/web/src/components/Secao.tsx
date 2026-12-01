import type { ReactNode } from 'react'
import s from './Secao.module.css'

interface Props {
  titulo: ReactNode
  sub?: ReactNode
  acao?: ReactNode
  /** Uses h1 for the title (page heading). */
  principal?: boolean
  id?: string
  children?: ReactNode
}

export function Secao({ titulo, sub, acao, principal, id, children }: Props) {
  const Titulo = principal ? 'h1' : 'h2'
  return (
    <section className={s.secao} aria-labelledby={id}>
      <div className={s.cab}>
        <div>
          <Titulo id={id}>{titulo}</Titulo>
          {sub && <p>{sub}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  )
}

export function CabecalhoSecao({ titulo, sub, principal }: { titulo: ReactNode; sub?: ReactNode; principal?: boolean }) {
  const Titulo = principal ? 'h1' : 'h2'
  return (
    <div className={s.cab}>
      <div>
        <Titulo>{titulo}</Titulo>
        {sub && <p>{sub}</p>}
      </div>
    </div>
  )
}
