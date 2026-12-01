import type { ReactNode } from 'react'
import s from './Notice.module.css'

export function Notice({ tipo, children }: { tipo?: 'no' | 'casa' | 'ok'; children: ReactNode }) {
  return <div className={[s.aviso, tipo && s[tipo]].filter(Boolean).join(' ')}>{children}</div>
}
