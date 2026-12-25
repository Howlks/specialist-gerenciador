// Metadata of the pages with no data of their own, one entry per route, for the page in English and its twin under /pt
// (site/language.md R17).
import type { Metadata } from 'next'
import { publicConfig } from '@/lib/data.server'
import type { Language } from '@/lib/i18n/detect'
import type { Key } from '@/lib/i18n/texts'
import { CALCULATOR_ROUTE, COMPARE_ROUTE, CREATE_SKILL_ROUTE, CREATORS_ROUTE, HELP_ROUTE, NEWS_ROUTE, pageTitle, RECOMMENDED_ROUTE, routeMetadata } from '@/lib/seo'

interface Page {
  title: Key
  description?: Readonly<Record<Language, string>>
  /** Filled in the browser, from the address or the saved state: nothing of its own to index, and out of the sitemap. */
  noindex?: boolean
}

const text = (key: Key) => ({ en: pageTitle(key), pt: pageTitle(key, 'pt') })

const PAGES = {
  // The account state lives in the browser (site/account-page.md R1).
  '/account': { title: 'account.page', noindex: true },
  '/badge': { title: 'title.seal' },
  '/community': { title: 'nav.community' },
  // The items come from the query, read in the browser: ?items= (site/compare-items.md R4).
  [COMPARE_ROUTE]: { title: 'cmp.title', noindex: true },
  [CREATORS_ROUTE]: { title: 'cr.title' },
  [CREATE_SKILL_ROUTE]: { title: 'cs.title' },
  [CALCULATOR_ROUTE]: { title: 'calc.title' },
  '/explore': { title: 'nav.explore' },
  [HELP_ROUTE]: { title: 'help.title' },
  '/how-it-works': { title: 'nav.how' },
  [NEWS_ROUTE]: { title: 'nav.news', description: text('news.sub') },
  // The code is read in the browser: ?c= (site/shared-pack.md R9).
  '/pack': { title: 'rp.title', noindex: true },
  '/packs': { title: 'nav.packs' },
  '/profiles': {
    title: 'title.profiles',
    description: {
      en: 'Profiles by task for Claude Code: what stays enabled, what stays stashed and how much it weighs in the context.',
      pt: 'Perfis por tarefa para o Claude Code: o que fica ligado, o que fica guardado e quanto isso pesa no contexto.',
    },
  },
  [RECOMMENDED_ROUTE]: { title: 'title.recommended' },
  '/setup': { title: 'nav.setup' },
  '/support': { title: 'title.support' },
} satisfies Record<string, Page>

export function pageMetadata(route: keyof typeof PAGES, lang: Language): Metadata {
  const page: Page = PAGES[route]
  const m = routeMetadata(publicConfig().brand, route, pageTitle(page.title, lang), page.description?.[lang], undefined, lang)
  return page.noindex ? { ...m, robots: { index: false, follow: true } } : m
}
