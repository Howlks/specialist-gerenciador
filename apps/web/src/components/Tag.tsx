import type { CSSProperties, ReactNode } from 'react'
import s from './Tag.module.css'

export function Tag({ kind, children }: { kind?: 'oficial' | 'novo' | 'casa' | 'avancado'; children: ReactNode }) {
  return <span className={[s.tag, kind && s[kind]].filter(Boolean).join(' ')}>{children}</span>
}

export function ThemeTag({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className={`${s.tag} ${s.tema}`} style={{ '--c': color } as CSSProperties}>
      <i className={s.ponto} />
      {children}
    </span>
  )
}
