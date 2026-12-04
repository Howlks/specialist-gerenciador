'use client'
// Catalog highlights on the home page: most starred, new and already popular, and mods, one tab at a time.
import Link from 'next/link'
import { useRef, useState, type KeyboardEvent } from 'react'
import { emptyFilter, toParams } from '@specialist-agent/core/filters'
import { ITEMS, STAR_THRESHOLD, type Item } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Key } from '@/lib/i18n/texts'
import { Section } from '@/components/Section'
import { ItemCard, ItemGrid } from '../catalog/ItemCard'
import s from './Highlights.module.css'

const SIZE = 6
const byStars = [...ITEMS].sort((a, b) => b.gh.estrelas - a.gh.estrelas)
const created = (m: Item) => Date.parse(String(m.gh.criado)) || 0

interface Tab {
  id: 'top' | 'new' | 'mods'
  label: Key
  sub: Key
  all: Key
  href: string
  items: readonly Item[]
}

export const TABS: readonly Tab[] = [
  {
    id: 'top',
    label: 'home.topH',
    sub: 'home.topSub',
    all: 'home.topAll',
    href: '/explore',
    items: byStars.filter((m, i, l) => l.findIndex((x) => x.repo === m.repo) === i).slice(0, SIZE),
  },
  {
    id: 'new',
    label: 'home.newH',
    sub: 'home.newSub',
    all: 'home.newAll',
    href: `/explore?${toParams({ ...emptyFilter(), order: 'newest' })}`,
    items: ITEMS.filter((m) => m.gh.estrelas >= STAR_THRESHOLD).sort((a, b) => created(b) - created(a)).slice(0, SIZE),
  },
  {
    id: 'mods',
    label: 'home.modsH',
    sub: 'home.modsSub',
    all: 'home.modsAll',
    href: `/explore?${toParams({ ...emptyFilter(), f: { kind: ['mod'] }, newProjects: true })}`,
    items: byStars.filter((m) => m.kind === 'mod').slice(0, SIZE),
  },
]

export function Highlights() {
  const T = useT()
  const [active, setActive] = useState(0)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])
  const tabs = TABS.filter((t) => t.items.length)
  const tab = tabs[active] ?? tabs[0]
  if (!tab) return null
  // Arrow keys move between the tabs (WAI-ARIA tabs pattern, automatic activation).
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : step ? (active + step + tabs.length) % tabs.length : -1
    if (to < 0) return
    e.preventDefault()
    setActive(to)
    buttons.current[to]?.focus()
  }
  return (
    <Section id="homeHighlights" title={T.t('home.hlH')} action={<Link className="link" href={tab.href}>{T.t(tab.all)}</Link>}>
      <div className={s.tabs} role="tablist" aria-labelledby="homeHighlights" onKeyDown={onKey}>
        {tabs.map((t, i) => (
          <button
            key={t.id}
            ref={(b) => {
              buttons.current[i] = b
            }}
            id={`hl-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={t === tab}
            aria-controls="hl-panel"
            tabIndex={t === tab ? 0 : -1}
            onClick={() => setActive(i)}
          >
            {T.t(t.label)}
          </button>
        ))}
      </div>
      <div id="hl-panel" role="tabpanel" aria-labelledby={`hl-tab-${tab.id}`} className={s.panel}>
        <p className="note">{T.t(tab.sub)}</p>
        <ItemGrid>{tab.items.map((m) => <ItemCard key={m.id} item={m} />)}</ItemGrid>
      </div>
    </Section>
  )
}
