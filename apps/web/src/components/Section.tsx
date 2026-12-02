import type { ReactNode } from 'react'
import s from './Section.module.css'

interface Props {
  titulo: ReactNode
  sub?: ReactNode
  acao?: ReactNode
  /** Uses h1 for the title (page heading). */
  principal?: boolean
  id?: string
  children?: ReactNode
}

export function Section({ titulo, sub, acao, principal, id, children }: Props) {
  const Title = principal ? 'h1' : 'h2'
  return (
    <section className={s.secao} aria-labelledby={id}>
      <div className={s.cab}>
        <div>
          <Title id={id}>{titulo}</Title>
          {sub && <p>{sub}</p>}
        </div>
        {acao}
      </div>
      {children}
    </section>
  )
}

export function SectionHeader({ titulo, sub, principal }: { titulo: ReactNode; sub?: ReactNode; principal?: boolean }) {
  const Title = principal ? 'h1' : 'h2'
  return (
    <div className={s.cab}>
      <div>
        <Title>{titulo}</Title>
        {sub && <p>{sub}</p>}
      </div>
    </div>
  )
}
