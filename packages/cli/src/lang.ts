/**
 * The language of the terminal and of the MCP connector: `SA_LANG` (`--lang` sets it), then the first locale variable
 * set (LC_ALL, LC_MESSAGES, LANG, the POSIX order), then the system's locale, then a Brazilian time zone. Anything that
 * is not Portuguese is English.
 */
export type Lang = 'pt' | 'en'

export const LANGS: readonly Lang[] = ['pt', 'en']

export const BR = /^America\/(Sao_Paulo|Rio_Branco|Manaus|Cuiaba|Campo_Grande|Belem|Fortaleza|Recife|Maceio|Bahia|Araguaina|Santarem|Porto_Velho|Boa_Vista|Eirunepe|Noronha)$/

type Place = { locale: string; timeZone: string }

export function langOf(env: Record<string, string | undefined> = process.env, intl: () => Place = () => Intl.DateTimeFormat().resolvedOptions()): Lang {
  const asked = env.SA_LANG || env.LC_ALL || env.LC_MESSAGES || env.LANG
  if (asked) return /^pt/i.test(asked) ? 'pt' : 'en'
  try {
    const here = intl()
    return /^pt/i.test(here.locale) || BR.test(here.timeZone) ? 'pt' : 'en'
  } catch {
    // no full Intl: English
    return 'en'
  }
}

/** The text in the terminal's language, read when it is shown: `--lang` can still change it. */
export const say = (pt: string, en: string): string => (langOf() === 'pt' ? pt : en)

/** Takes a valid `--lang pt|en` out of the arguments. An invalid one stays, for the parser to refuse. */
export function takeLang(argv: readonly string[]): { lang: Lang | null; rest: string[] } {
  const rest: string[] = []
  let lang: Lang | null = null
  for (let i = 0; i < argv.length; i++) {
    const a = String(argv[i])
    if (a === '--') return { lang, rest: [...rest, ...argv.slice(i).map(String)] }
    const eq = /^--lang=(.*)$/i.exec(a)
    const value = eq ? eq[1] : /^--lang$/i.test(a) ? argv[i + 1] : undefined
    const found = LANGS.find((l) => l === String(value).toLowerCase())
    if (!found) {
      rest.push(a)
      continue
    }
    lang = found
    if (!eq) i++
  }
  return { lang, rest }
}
