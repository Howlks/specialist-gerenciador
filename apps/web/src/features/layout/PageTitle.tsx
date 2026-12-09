'use client'
// Tab title in the user's language. The generated HTML comes out in Portuguese (metadata of each page); in the browser,
// the title follows the chosen language, including with ?lang=en and after each page change.
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { itemById, packById } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Key } from '@/lib/i18n/texts'
import type { Translator } from '@/lib/i18n/translate'

const TITLES: Record<string, Key> = {
  '/explore': 'nav.explore',
  '/packs': 'nav.packs',
  '/pack': 'rp.title',
  '/account': 'account.page',
  '/community': 'nav.community',
  '/profiles': 'title.profiles',
  '/setup': 'nav.setup',
  '/how-it-works': 'nav.how',
  '/badge': 'title.seal',
  '/support': 'title.support',
}

/** "Explore · Specialist Agent"; an item or pack page uses its name; the home page and the routes without their own title keep only the brand. */
export function titleOf(route: string, T: Translator, brand: string): string {
  const path = route.replace(/\/+$/, '') || '/'
  const item = /^\/items\/([^/]+)$/.exec(path)?.[1]
  const m = item ? itemById(item) : undefined
  if (m) return `${T.name(m)} · ${brand}`
  // A pack page uses the pack name (site/pack-page.md R11).
  const packId = /^\/packs\/([^/]+)$/.exec(path)?.[1]
  const pack = packId ? packById(packId) : undefined
  if (pack) return `${T.tx(pack, 'name')} · ${brand}`
  const key = TITLES[path]
  return key ? `${T.t(key)} · ${brand}` : brand
}

export function PageTitle() {
  const T = useT()
  const route = usePathname() || '/'
  const { marca } = useConfig()
  useEffect(() => {
    const title = titleOf(route, T, marca.nome)
    const apply = () => {
      if (document.title !== title) document.title = title
    }
    apply()
    // Next replaces the <title> after navigation: goes back to the title in the right language.
    const obs = new MutationObserver(apply)
    obs.observe(document.head, { subtree: true, childList: true, characterData: true })
    return () => obs.disconnect()
  }, [route, T, marca.nome])
  return null
}
