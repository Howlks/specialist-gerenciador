// Address of each legal page in each language. The build uses it for the links, the hreflang and the sitemap.
// Addresses are English; the Portuguese version lives under /pt/ (site/routes-and-static-export.md R2).
import type { Language } from './i18n/detect'

export const PAGES = {
  termos: { pt: 'pt/terms', en: 'terms' },
  privacidade: { pt: 'pt/privacy', en: 'privacy' },
  transparencia: { pt: 'pt/transparency', en: 'transparency' },
  seguranca: { pt: 'pt/security', en: 'security' },
} as const

export type LegalPage = keyof typeof PAGES
export const PAGE_ORDER: readonly LegalPage[] = ['termos', 'privacidade', 'transparencia', 'seguranca']
export const legalLink = (p: LegalPage, lang: Language) => `/${PAGES[p][lang]}`
