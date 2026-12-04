'use client'
// "Cabos": where each item works (browser, Claude Code on the web, on the PC, program on the PC).
import type { CSSProperties } from 'react'
import { ENVIRONMENT_COLOR, ENVIRONMENT_ORDER, THREE_CLAUDES, type Environment } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import s from './Cables.module.css'

export function Cables({ env }: { env: readonly Environment[] }) {
  const T = useT()
  const all = THREE_CLAUDES.every((e) => env.includes(e))
  const rest = ENVIRONMENT_ORDER.filter((e) => env.includes(e) && !(all && THREE_CLAUDES.includes(e)))
  return (
    <div className={s.cables}>
      {all && (
        <span className={`${s.cable} ${s.todos}`} title={T.t('env.allTitle')}>
          <i />
          {T.t('env.all')}
        </span>
      )}
      {rest.map((e) => (
        <span key={e} className={s.cable} style={{ '--c': ENVIRONMENT_COLOR[e] } as CSSProperties} title={T.envL(e, 'nome')}>
          <i />
          {T.envL(e, 'curto')}
        </span>
      ))}
    </div>
  )
}
