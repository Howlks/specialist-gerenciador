import type { ReactNode } from 'react'
import s from './Notice.module.css'

export function Notice({ kind, children }: { kind?: 'no' | 'house' | 'ok'; children: ReactNode }) {
  return <div className={[s.notice, kind && s[kind]].filter(Boolean).join(' ')}>{children}</div>
}
