import type { CSSProperties, ReactNode } from 'react'
import s from './Tag.module.css'

export function Tag({ kind, children }: { kind?: 'official' | 'new' | 'house' | 'advanced'; children: ReactNode }) {
  return <span className={[s.tag, kind && s[kind]].filter(Boolean).join(' ')}>{children}</span>
}

export function ThemeTag({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className={`${s.tag} ${s.theme}`} style={{ '--c': color } as CSSProperties}>
      <i className={s.dot} />
      {children}
    </span>
  )
}
