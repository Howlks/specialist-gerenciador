import type { CSSProperties, ReactNode } from 'react'
import s from './Tag.module.css'

export function Tag({ tipo, children }: { tipo?: 'oficial' | 'novo' | 'casa' | 'avancado'; children: ReactNode }) {
  return <span className={[s.tag, tipo && s[tipo]].filter(Boolean).join(' ')}>{children}</span>
}

export function ThemeTag({ cor, children }: { cor: string; children: ReactNode }) {
  return (
    <span className={`${s.tag} ${s.tema}`} style={{ '--c': cor } as CSSProperties}>
      <i className={s.ponto} />
      {children}
    </span>
  )
}
