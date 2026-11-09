'use client'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { linkLegal } from '@/lib/paginas'
import { Termo } from '../termo/Termo'
import { PorQueGerenciador } from '../umclique/PorQueGerenciador'
import s from './ComoFunciona.module.css'

const PASSOS = [
  ['cf.p1T', 'cf.p1D'],
  ['cf.p2T', 'cf.p2D'],
  ['cf.p3T', 'cf.p3D'],
  ['cf.p4T', 'cf.p4D'],
] as const

export function ComoFunciona() {
  const T = useT()
  return (
    <div className="tela">
      <div>
        <h1 className={s.titulo}>{T.t('cf.h')}</h1>
        <p className={s.lede}>{T.t('cf.lede')}</p>
      </div>
      <ol className={s.passos}>
        {PASSOS.map(([t, d]) => (
          <li key={t}>
            <b>{T.t(t)}</b>
            <span>{T.t(d)}</span>
          </li>
        ))}
      </ol>
      <PorQueGerenciador id="comoUmClique" />
      <div className={s.confianca}>
        <h2>{T.t('cf.trustH')}</h2>
        <p>{T.t('cf.trustD')}</p>
        <a className="link" href={linkLegal('seguranca', T.lang)}>
          {T.t('trust.link')}
        </a>
      </div>
      <details className={s.termo}>
        <summary>{T.t('termo.h')}</summary>
        <Termo />
      </details>
    </div>
  )
}
