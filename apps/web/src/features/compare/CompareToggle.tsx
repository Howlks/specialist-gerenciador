'use client'
// "Comparar" on an item card: marks or unmarks the item to compare side by side (site/compare-items.md R1, R2).
import type { Item } from '@/lib/catalog'
import { useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Icon } from '@/components/Icon'
import { useCompareActions } from './compare-items'
import s from './Compare.module.css'

export function CompareToggle({ item }: { item: Item }) {
  const T = useT()
  const { compare } = useAppState()
  const { toggle } = useCompareActions()
  const on = compare.includes(item.id)
  return (
    <button
      type="button"
      className={s.toggle}
      aria-pressed={on}
      aria-label={T.t('cmp.toggleAria', { x: T.name(item) })}
      onClick={(e) => {
        e.stopPropagation()
        toggle(item.id)
      }}
    >
      <Icon name={on ? 'check' : 'scale'} />
      {T.t('cmp.toggle')}
    </button>
  )
}
