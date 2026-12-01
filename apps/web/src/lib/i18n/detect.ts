// Page language: ?lang= in the URL, then the saved choice, then automatic
// (Portuguese if the browser has any pt language or if the time zone is Brazil's; otherwise, English).
export type Language = 'pt' | 'en'

export const BRAZIL_TIME_ZONES = [
  'America/Sao_Paulo', 'America/Rio_Branco', 'America/Manaus', 'America/Cuiaba', 'America/Campo_Grande',
  'America/Belem', 'America/Fortaleza', 'America/Recife', 'America/Maceio', 'America/Bahia',
  'America/Araguaina', 'America/Santarem', 'America/Porto_Velho', 'America/Boa_Vista', 'America/Eirunepe',
  'America/Noronha',
] as const

export function normLang(v: unknown): Language | '' {
  const s = String(v ?? '').trim().toLowerCase().slice(0, 2)
  return s === 'pt' || s === 'en' ? s : ''
}

export interface LanguageHints {
  param?: string | null
  saved?: string | null
  languages?: readonly string[]
  timeZone?: string
}

export function detectLang(o: LanguageHints = {}): Language {
  const p = normLang(o.param)
  if (p) return p
  const s = normLang(o.saved)
  if (s) return s
  const ls = Array.isArray(o.languages) ? o.languages : []
  if (ls.some((l) => String(l || '').trim().toLowerCase().slice(0, 2) === 'pt')) return 'pt'
  if ((BRAZIL_TIME_ZONES as readonly string[]).includes(String(o.timeZone || ''))) return 'pt'
  return 'en'
}

/** Hints from the current browser (empty outside the browser). */
export function browserHints(): LanguageHints {
  const o: LanguageHints = { param: '', languages: [], timeZone: '' }
  try {
    if (location.search) o.param = new URLSearchParams(location.search).get('lang') || ''
  } catch {
    // no location
  }
  try {
    const ls = navigator.languages
    o.languages = ls && ls.length ? Array.from(ls) : navigator.language ? [navigator.language] : []
  } catch {
    // no navigator
  }
  try {
    o.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''
  } catch {
    // no Intl
  }
  return o
}
