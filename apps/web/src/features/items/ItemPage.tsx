'use client'
// The page of one catalog item, /items/<id> (site/item-page.md): the drawer's header, tabs and panel on a page of its own,
// from the drawer's components. Its tab ids differ from the drawer's, so the drawer can still open over it (?item=).
import Link from 'next/link'
import { useState } from 'react'
import { itemById } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { ItemHeader, ItemPanel, ItemTabs, drawerTabs, shownTab, type DrawerTab } from '../drawer/ItemDrawer'
import s from './ItemPage.module.css'

const TAB_PREFIX = 'item-tab-'
const PANEL = 'item-panel'

export function ItemPage({ id }: { id: string }) {
  const T = useT()
  const [picked, setPicked] = useState<DrawerTab>('overview')
  const item = itemById(id)
  if (!item) return null
  const tab = shownTab(drawerTabs(item, T), picked)
  return (
    <article className={`screen ${s.page}`}>
      <nav className={s.trail} aria-label={T.t('ip.trail')}>
        <Link href="/explore">{T.t('nav.explore')}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{T.name(item)}</span>
      </nav>
      <header className={s.head}>
        <ItemHeader item={item} />
        <ItemTabs item={item} tab={tab} onPick={setPicked} idPrefix={TAB_PREFIX} panelId={PANEL} />
      </header>
      <ItemPanel item={item} tab={tab} idPrefix={TAB_PREFIX} panelId={PANEL} />
    </article>
  )
}
