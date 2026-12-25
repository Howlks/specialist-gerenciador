'use client'
// Ruler at the bottom of the screen: the "sockets" of what is plugged into the setup and the shortcut to install.
// It writes its real height to --ruler-h (0 when hidden), so what floats above it (back to top, the filter column) clears it.
import { useEffect, useRef, type CSSProperties } from 'react'
import { useSiteRoute } from '@/lib/i18n/site-path'
import { itemColor } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { setupItems } from '../setup/resolve'
import s from './Ruler.module.css'

export function Ruler() {
  const T = useT()
  const { setup } = useAppState()
  const route = useSiteRoute()
  const ref = useRef<HTMLDivElement>(null)
  const shown = setup.length > 0 && route !== '/setup'
  useEffect(() => {
    const el = ref.current
    if (!shown || !el) return
    const root = document.documentElement.style
    const write = () => root.setProperty('--ruler-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    write()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(write)
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      root.removeProperty('--ruler-h')
    }
  }, [shown])
  if (!shown) return null
  const list = setupItems(setup)
  return (
    <div ref={ref} className={s.ruler}>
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
