'use client'
// The numbers band under the hero: four big figures that say what the product delivers, all from the catalog of this
// build (projects, as the hero counts them; GitHub stars, in the short form; packs) except the checks, which the security
// texts also count as 8.
import { ITEMS, PACKS, totalStars } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Key } from '@/lib/i18n/texts'
import s from './Numbers.module.css'

function homeNumbers(num: (n: number) => string): readonly (readonly [string, Key])[] {
  return [
    [String(ITEMS.length), 'nums.items'],
    [num(totalStars()), 'nums.stars'],
    ['8', 'nums.checks'],
    [String(PACKS.length), 'nums.packs'],
  ]
}

export function Numbers() {
  const T = useT()
  return (
    <section className={s.band} aria-labelledby="homeNumbers">
      <h2 id="homeNumbers" className="sr">
        {T.t('nums.h')}
      </h2>
      <ul className={s.list}>
        {homeNumbers(T.num).map(([n, label]) => (
          <li key={label}>
            {/* The space keeps the figure and its line apart for screen readers that read the item as one line. */}
            <b>{n}</b> <span>{T.t(label)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
