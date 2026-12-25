'use client'
// On opening any page: detects the PC on the first visit, takes the old links (/#explorar) to the
// new pages and takes a shared link (?setup=SA-...) to the pack page.
import { useEffect, useRef } from 'react'
import { useLocalPath, useSiteRouter } from '@/lib/i18n/site-path'
import { plainRoute } from '@/lib/site-path'
import { itemExists, packById } from '@/lib/catalog'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { useDrawer } from '../drawer/DrawerProvider'
import { detectOnFirstVisit } from '../my-pc/usePC'

const OLD_ROUTES: Record<string, string> = {
  inicio: '/',
  explorar: '/explore',
  pacotes: '/packs',
  packs: '/packs',
  setup: '/setup',
  'como-funciona': '/how-it-works',
  cursos: '/',
}

/** "#explorar" -> "/explore"; a hash that is not from an old screen returns "". */
export function hashRoute(hash: string): string {
  const base = hash.replace(/^#/, '').split(/[#/]/)[0]
  return OLD_ROUTES[base] ?? ''
}

/** "/explore?lang=en&setup=SA-x" -> "/pack?c=SA-x&lang=en": the code goes as `c`, the other parameters go along. */
export function packAddress(u: URL): string {
  const p = new URLSearchParams({ c: u.searchParams.get('setup') ?? '' })
  for (const [k, v] of u.searchParams) if (k !== 'setup' && k !== 'c') p.append(k, v)
  return `/pack?${p}`
}

export function UrlEffects() {
  const router = useSiteRouter()
  const { ready } = useLanguage()
  const local = useLocalPath()
  const { openItem } = useDrawer()
  const done = useRef(false)
  // only on the first page open, after the language is known (the warning comes out in the right language)
  useEffect(() => {
    if (!ready || done.current) return
    done.current = true
    detectOnFirstVisit()
    const u = new URL(location.href)
    // A shared link (?setup=) adds nothing by itself: it opens the pack page, which shows the items and asks (shared-pack.md R6).
    const code = u.searchParams.get('setup')
    if (code) {
      const target = packAddress(u)
      if (plainRoute(u.pathname.replace(/\/+$/, '')) === '/pack') history.replaceState(history.state, '', local(target))
      else router.replace(target)
      return
    }
    // Seal links: ?item=<id> opens the item drawer; ?pack=<id> scrolls to the pack card.
    const item = u.searchParams.get('item')
    if (item && itemExists(item)) openItem(item)
    const pack = u.searchParams.get('pack')
    if (pack && packById(pack)) setTimeout(() => document.getElementById(`pack-${pack}`)?.scrollIntoView({ block: 'center' }), 300)
    const destination = hashRoute(u.hash)
    if (destination) router.replace(destination + u.search)
  }, [ready, router, local, openItem])
  return null
}
