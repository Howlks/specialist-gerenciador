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
    <div className={s.ruler}>
      <div className={`wrap ${s.line}`}>
        <div className={s.left}>
          <div className={s.sockets} aria-hidden="true">
            {list.slice(0, 12).map((m) => (
              <span key={m.id} className={s.socket} style={{ '--c': itemColor(m) } as CSSProperties} title={T.name(m)}>
                <i />
              </span>
            ))}
            {list.length > 12 && <span className={s.more}>+{list.length - 12}</span>}
          </div>
          <b>{T.tn('ruler.n', list.length)}</b>
        </div>
        <Button size="sm" href="/setup" className={s.button}>
          {T.t('ruler.btn')}
        </Button>
      </div>
    </div>
  )
}
