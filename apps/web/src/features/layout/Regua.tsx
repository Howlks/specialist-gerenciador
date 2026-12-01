'use client'
// Ruler at the bottom of the screen: the "sockets" of what is plugged into the setup and the shortcut to install.
import type { CSSProperties } from 'react'
import { usePathname } from 'next/navigation'
import { corItem } from '@/lib/catalogo'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { itensDoSetup } from '../setup/resolver'
import s from './Regua.module.css'

export function Regua() {
  const T = useT()
  const { setup } = useEstado()
  const rota = usePathname()
  if (!setup.length || rota === '/setup') return null
  const lista = itensDoSetup(setup)
  return (
    <div className={s.regua}>
      <div className={`wrap ${s.linha}`}>
        <div className={s.esq}>
          <div className={s.tomadas} aria-hidden="true">
            {lista.slice(0, 12).map((m) => (
              <span key={m.id} className={s.tomada} style={{ '--c': corItem(m) } as CSSProperties} title={T.nome(m)}>
                <i />
              </span>
            ))}
            {lista.length > 12 && <span className={s.mais}>+{lista.length - 12}</span>}
          </div>
          <b>{T.tn('regua.n', lista.length)}</b>
        </div>
        <Botao tamanho="sm" href="/setup" className={s.botao}>
          {T.t('regua.btn')}
        </Botao>
      </div>
    </div>
  )
}
