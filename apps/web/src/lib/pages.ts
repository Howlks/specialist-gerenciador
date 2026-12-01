// Address of each legal page in each language. The build uses it for the links, the hreflang and the sitemap.
import type { Language } from './i18n/detect'

export const PAGINAS = {
  termos: { pt: 'termos', en: 'terms' },
  privacidade: { pt: 'privacidade', en: 'privacy' },
  transparencia: { pt: 'transparencia', en: 'transparency' },
  seguranca: { pt: 'seguranca', en: 'security' },
} as const

export type LegalPage = keyof typeof PAGINAS
export const PAGE_ORDER: readonly LegalPage[] = ['termos', 'privacidade', 'transparencia', 'seguranca']
export const legalLink = (p: LegalPage, lang: Language) => `/${PAGINAS[p][lang]}`
