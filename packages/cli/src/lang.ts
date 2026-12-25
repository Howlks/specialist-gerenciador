/** The language of the terminal: `SA_LANG` (`pt` or `en`), then the system's language; anything that is not Portuguese is English. */
export type Lang = 'pt' | 'en'

export function langOf(env: Record<string, string | undefined>, locale = () => Intl.DateTimeFormat().resolvedOptions().locale): Lang {
  const asked = env.SA_LANG || env.LC_ALL || env.LC_MESSAGES || env.LANG || locale()
  return /^pt/i.test(asked) ? 'pt' : 'en'
}

/** One screen text in both languages: `say('Nada instalado.', 'Nothing installed.')`. It reads the language at each call, so tests can switch it. */
export const say = (pt: string, en: string): string => (langOf(process.env) === 'pt' ? pt : en)
