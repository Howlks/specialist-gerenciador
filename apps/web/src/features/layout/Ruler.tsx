'use client'
// Ruler at the bottom of the screen: the "sockets" of what is plugged into the setup and the shortcut to install.
import type { CSSProperties } from 'react'
import { usePathname } from 'next/navigation'
import { itemColor } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { setupItems } from '../setup/resolve'
import s from './Ruler.module.css'

export function Ruler() {
  const T = useT()
  const { setup } = useAppState()
  const route = usePathname()
  if (!setup.length || route === '/setup') return null
  const list = setupItems(setup)
  return (
    <div className={s.regua}>
      <div className={`wrap ${s.linha}`}>
        <div className={s.esq}>
          <div className={s.tomadas} aria-hidden="true">
            {list.slice(0, 12).map((m) => (
              <span key={m.id} className={s.tomada} style={{ '--c': itemColor(m) } as CSSProperties} title={T.nome(m)}>
                <i />
              </span>
            ))}
            {list.length > 12 && <span className={s.mais}>+{list.length - 12}</span>}
          </div>
          <b>{T.tn('regua.n', list.length)}</b>
        </div>
        <Button tamanho="sm" href="/setup" className={s.botao}>
          {T.t('regua.btn')}
        </Button>
      </div>
    </div>
  )
}
