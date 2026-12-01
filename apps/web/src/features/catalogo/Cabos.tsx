'use client'
// "Cabos": where each item works (browser, Claude Code on the web, on the PC, program on the PC).
import type { CSSProperties } from 'react'
import { COR_AMBIENTE, ORDEM_AMBIENTES, TRES_CLAUDES, type Ambiente } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import s from './Cabos.module.css'

export function Cabos({ env }: { env: readonly Ambiente[] }) {
  const T = useT()
  const todos = TRES_CLAUDES.every((e) => env.includes(e))
  const resto = ORDEM_AMBIENTES.filter((e) => env.includes(e) && !(todos && TRES_CLAUDES.includes(e)))
  return (
    <div className={s.cabos}>
      {todos && (
        <span className={`${s.cabo} ${s.todos}`} title={T.t('env.allTitle')}>
          <i />
          {T.t('env.all')}
        </span>
      )}
      {resto.map((e) => (
        <span key={e} className={s.cabo} style={{ '--c': COR_AMBIENTE[e] } as CSSProperties} title={T.envL(e, 'nome')}>
          <i />
          {T.envL(e, 'curto')}
        </span>
      ))}
    </div>
  )
}
