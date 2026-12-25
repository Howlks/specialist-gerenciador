'use client'
// Tab title in the user's language. The generated HTML comes out in English (metadata of each page); in the browser,
// the title follows the chosen language, including with ?lang=pt and after each page change.
import { useEffect, useSyncExternalStore } from 'react'
import { useSiteRoute } from '@/lib/i18n/site-path'
import { itemById, packById } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Key } from '@/lib/i18n/texts'
import type { Translator } from '@/lib/i18n/translate'
import { CALCULATOR_ROUTE, COMPARE_ROUTE, CREATE_SKILL_ROUTE, CREATORS_ROUTE, NEWSLETTER_ROUTE, RECOMMENDED_ROUTE, REPORT_ROUTE } from '@/lib/seo'
import { creatorBySlug } from '../community/creator-pages'
import { ownTitle, subscribeOwnTitle, type OwnTitle } from './page-title'

const TITLES: Record<string, Key> = {
  '/explore': 'nav.explore',
  '/packs': 'nav.packs',
  '/news': 'nav.news',
  '/pack': 'rp.title',
  [COMPARE_ROUTE]: 'cmp.title',
  '/account': 'account.page',
  '/community': 'nav.community',
  [CREATORS_ROUTE]: 'cr.title',
  '/profiles': 'title.profiles',
  '/setup': 'nav.setup',
  '/how-it-works': 'nav.how',
  '/badge': 'title.seal',
  [CREATE_SKILL_ROUTE]: 'cs.title',
  '/help': 'help.title',
  [CALCULATOR_ROUTE]: 'calc.title',
  '/support': 'title.support',
  [RECOMMENDED_ROUTE]: 'title.recommended',
  [NEWSLETTER_ROUTE]: 'nav.newsletter',
  [REPORT_ROUTE]: 'eco.title',
}

/**
 * "Explore · Specialist Agent"; an item or pack page uses its name; the home page and the routes without their own title
 * keep only the brand. A newsletter issue uses the title its page gave (`own`); until the page gives it the answer is
 * null, and the tab keeps the title of the HTML (site/newsletter.md R7).
 */
export function titleOf(route: string, T: Translator, brand: string, own: OwnTitle | null = null): string | null {
  const path = route.replace(/\/+$/, '') || '/'
  if (own?.route === path) return `${(T.en && own.en) || own.pt} · ${brand}`
  if (path.startsWith(`${NEWSLETTER_ROUTE}/`)) return null
  const item = /^\/items\/([^/]+)$/.exec(path)?.[1]
  const m = item ? itemById(item) : undefined
  if (m) return `${T.name(m)} · ${brand}`
  // A pack page uses the pack name (site/pack-page.md R11).
  const packId = /^\/packs\/([^/]+)$/.exec(path)?.[1]
  const pack = packId ? packById(packId) : undefined
  if (pack) return `${T.tx(pack, 'name')} · ${brand}`
  // A creator page uses the creator's name (site/creator-page.md R4).
  const creatorSlug = /^\/creators\/([^/]+)$/.exec(path)?.[1]
  const creator = creatorSlug ? creatorBySlug(creatorSlug) : undefined
  if (creator) return `${creator.creator.name} · ${brand}`
  // A quarter's report: the name of the page and the quarter (operations/ecosystem-report.md R7).
  const quarter = /^\/report\/(20\d{2}-Q[1-4])$/.exec(path)?.[1]
  if (quarter) return `${T.t('eco.title')} ${quarter} · ${brand}`
  const key = TITLES[path]
  return key ? `${T.t(key)} · ${brand}` : brand
}

export function PageTitle() {
  const T = useT()
  const route = useSiteRoute()
  const { brand } = useConfig()
  const own = useSyncExternalStore(subscribeOwnTitle, ownTitle, () => null)
  useEffect(() => {
    const title = titleOf(route, T, brand.name, own)
    if (title === null) return
    const apply = () => {
      if (document.title !== title) document.title = title
    }
    apply()
    // Next replaces the <title> after navigation: goes back to the title in the right language.
    const obs = new MutationObserver(apply)
    obs.observe(document.head, { subtree: true, childList: true, characterData: true })
    return () => obs.disconnect()
  }, [route, T, brand.name, own])
  return null
}
