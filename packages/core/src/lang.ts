export type CoreLang = 'pt' | 'en'

/** Picks between the two texts. The core has no access to the environment: whoever calls says the language (default: Portuguese). */
export const textsIn = (lang: CoreLang) => (pt: string, en: string): string => (lang === 'en' ? en : pt)
