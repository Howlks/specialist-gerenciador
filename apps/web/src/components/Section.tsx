import type { ReactNode } from 'react'
import s from './Section.module.css'

interface Props {
  title: ReactNode
  sub?: ReactNode
  action?: ReactNode
  /** Uses h1 for the title (page heading). */
  primary?: boolean
  id?: string
  children?: ReactNode
}

export function Section({ title, sub, action, primary, id, children }: Props) {
  const Title = primary ? 'h1' : 'h2'
  return (
    <section className={s.section} aria-labelledby={id}>
      <div className={s.cab}>
        <div>
          <Title id={id}>{title}</Title>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function SectionHeader({ title, sub, primary }: { title: ReactNode; sub?: ReactNode; primary?: boolean }) {
  const Title = primary ? 'h1' : 'h2'
  return (
    <div className={s.cab}>
      <div>
        <Title>{title}</Title>
        {sub && <p>{sub}</p>}
      </div>
    </div>
  )
}
