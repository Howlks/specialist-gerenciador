// Address of each legal page in each language. The build uses it for the links, the hreflang and the sitemap.
import type { Idioma } from './i18n/detectar'

export const PAGINAS = {
  termos: { pt: 'termos', en: 'terms' },
  privacidade: { pt: 'privacidade', en: 'privacy' },
  transparencia: { pt: 'transparencia', en: 'transparency' },
  seguranca: { pt: 'seguranca', en: 'security' },
} as const

export type PaginaLegal = keyof typeof PAGINAS
export const ORDEM_PAGINAS: readonly PaginaLegal[] = ['termos', 'privacidade', 'transparencia', 'seguranca']
export const linkLegal = (p: PaginaLegal, lang: Idioma) => `/${PAGINAS[p][lang]}`
