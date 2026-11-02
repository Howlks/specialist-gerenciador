'use client'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { linkLegal } from '@/lib/paginas'
import { Icone, type NomeIcone } from '@/components/Icone'
import { Secao } from '@/components/Secao'
import s from './PorQueConfiar.module.css'

const PONTOS: [string, NomeIcone][] = [['1', 'shield'], ['2', 'eye'], ['3', 'code'], ['4', 'scale']]

export function PorQueConfiar() {
  const T = useT()
  return (
    <Secao id="confiar" titulo={T.t('trust.h')} sub={T.t('trust.sub')} acao={<a className="link" href={linkLegal('seguranca', T.lang)}>{T.t('trust.link')}</a>}>
      <ul className={s.grade}>
        {PONTOS.map(([n, icone]) => (
          <li key={n}>
            <Icone nome={icone} />
            <b>{T.t(`trust.${n}T` as 'trust.1T')}</b>
            <span>{T.t(`trust.${n}D` as 'trust.1D')}</span>
          </li>
        ))}
      </ul>
    </Secao>
  )
}
