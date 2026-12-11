// Address of each legal page in each language. The build uses it for the links, the hreflang and the sitemap.
// Addresses are English; the Portuguese version lives under /pt/ (site/routes-and-static-export.md R2).
import type { Language } from './i18n/detect'

export const PAGES = {
  terms: { pt: 'pt/terms', en: 'terms' },
  privacy: { pt: 'pt/privacy', en: 'privacy' },
  transparency: { pt: 'pt/transparency', en: 'transparency' },
  security: { pt: 'pt/security', en: 'security' },
} as const

export type LegalPage = keyof typeof PAGES
export const PAGE_ORDER: readonly LegalPage[] = ['terms', 'privacy', 'transparency', 'security']
export const legalLink = (p: LegalPage, lang: Language) => `/${PAGES[p][lang]}`
/** The report of one item, under the security page (site/security-and-seals.md R20). */
export const reportLink = (id: string, lang: Language) => `${legalLink('security', lang)}/${id}`
