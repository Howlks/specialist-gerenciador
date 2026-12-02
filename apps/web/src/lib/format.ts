// Formatting of numbers, dates and texts used on the site and in the scripts.
import type { Language } from './i18n/detect'

const locale = (lang: Language) => (lang === 'en' ? 'en-US' : 'pt-BR')

/** Removes the accents and replaces dashes with hyphens. */
export const withoutAccents = (s: string) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[–—]/g, '-')

/** ASCII only, for the installer scripts: curly quotes become straight and the rest is dropped. */
export const ascii = (s: string) =>
  withoutAccents(s)
    .replace(/[‘’‚‛′“”„″]/g, "'")
    .replace(/…/g, '...')
    .replace(/→/g, '->')
    .replace(/[   ]/g, ' ')
    .replace(/[^\x00-\x7f]/g, '')

export function shortNumber(n: number, lang: Language): string {
  try {
    return new Intl.NumberFormat(locale(lang), { notation: 'compact', maximumFractionDigits: 1 }).format(n)
  } catch {
    return String(n)
  }
}

const DAY = 864e5

export function relativeTime(iso: string | null | undefined, lang: Language, today: string, now = Date.now()): string {
  const x = Date.parse(String(iso))
  if (!Number.isFinite(x)) return '—'
  const d = (x - now) / DAY
  const a = Math.abs(d)
  if (a < 1) return today
  try {
    const rtf = new Intl.RelativeTimeFormat(locale(lang), { numeric: 'auto' })
    if (a < 45) return rtf.format(Math.round(d), 'day')
    if (a < 365) return rtf.format(Math.round(d / 30.4), 'month')
    return rtf.format(Math.round(d / 365), 'year')
  } catch {
    return '—'
  }
}

export const daysSince = (iso: string | null | undefined, now = Date.now()) => (now - Date.parse(String(iso))) / DAY

/** "2 de novembro de 2026" or "November 2, 2026", from a YYYY-MM-DD date. */
export function longDate(iso: string, lang: Language): string {
  try {
    return new Date(iso.slice(0, 10) + 'T12:00:00Z').toLocaleDateString(locale(lang), {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    })
  } catch {
    return iso.slice(0, 10)
  }
}

export function shortDate(lang: Language, when = new Date()): string {
  try {
    return when.toLocaleDateString(locale(lang))
  } catch {
    return ''
  }
}

export function time(ms: number, lang: Language): string {
  try {
    return ms ? new Date(ms).toLocaleTimeString(locale(lang), { hour: '2-digit', minute: '2-digit' }) : '—'
  } catch {
    return '—'
  }
}
