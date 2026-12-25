'use client'
// The compare bar (site/compare-items.md R3): at the bottom of every page but /compare while an item is marked, above the
// setup ruler. It writes its real height to --compare-h (none when hidden), so the page and what floats clear it.
import { useEffect, useRef } from 'react'
import { useSiteRoute } from '@/lib/i18n/site-path'
import { itemById } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Icon } from '@/components/Icon'
import { COMPARE_ROUTE, compareRoute, useCompareActions } from './compare-items'
import s from './Compare.module.css'

export function CompareBar() {
  const T = useT()
  const { compare } = useAppState()
  const { remove, clear } = useCompareActions()
  const route = useSiteRoute()
  const ref = useRef<HTMLElement>(null)
  const items = compare.flatMap((id) => itemById(id) ?? [])
  const shown = items.length > 0 && route !== COMPARE_ROUTE
  useEffect(() => {
    const el = ref.current
    if (!shown || !el) return
    const root = document.documentElement.style
    const write = () => root.setProperty('--compare-h', `${Math.round(el.getBoundingClientRect().height)}px`)
    write()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(write)
    ro?.observe(el)
    return () => {
      ro?.disconnect()
      root.removeProperty('--compare-h')
    }
  }, [shown])
  if (!shown) return null
  return (
    <section ref={ref} className={s.bar} aria-label={T.t('cmp.bar')}>
      <div className={`wrap ${s.barLine}`}>
        <ul className={s.chips}>
          {items.map((m) => (
            <li key={m.id} className={s.chip}>
              <span className={s.chipName} title={T.name(m)}>
                {T.name(m)}
              </span>
              <button type="button" className={s.chipX} aria-label={T.t('cmp.remove', { x: T.name(m) })} onClick={() => remove(m.id)}>
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ul>
        <div className={s.actions}>
          {items.length < 2 && <span className={s.more}>{T.t('cmp.more')}</span>}
          <button type="button" className={`link ${s.clear}`} aria-label={T.t('cmp.clearAria')} onClick={clear}>
            {T.t('cmp.clear')}
          </button>
          {items.length >= 2 && (
            <Button size="sm" variant="pri" icon="scale" href={compareRoute(items.map((m) => m.id))}>
              {T.t('cmp.go', { n: items.length })}
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}
