'use client'
// The two tabs of Explore: the projects (/explore) and the packs (/packs), each with how many the catalog has
// (site/explore-and-filters.md R35). Links, not buttons: each tab is its own page with its own address, and the one of
// this page has aria-current.
import Link from '@/components/SiteLink'
import { ITEMS, PACKS } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import s from './ExploreTabs.module.css'

export function ExploreTabs({ current }: { current: 'items' | 'packs' }) {
  const T = useT()
  const tab = (href: string, on: boolean, label: string, n: number) => (
    <Link href={href} className={s.tab} aria-current={on ? 'page' : undefined}>
      {label}
      <span className={s.n}>{n}</span>
    </Link>
  )
  return (
    <nav className={s.tabs} aria-label={T.t('ex.tabs')}>
      {tab('/explore', current === 'items', T.t('ex.tabItems'), ITEMS.length)}
      {tab('/packs', current === 'packs', T.t('ex.tabPacks'), PACKS.length)}
    </nav>
  )
}