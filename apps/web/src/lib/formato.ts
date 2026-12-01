// Formatting of numbers, dates and texts used on the site and in the scripts.
import type { Idioma } from './i18n/detectar'

const locale = (lang: Idioma) => (lang === 'en' ? 'en-US' : 'pt-BR')

/** Removes the accents and replaces dashes with hyphens. */
export const semAcento = (s: string) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[–—]/g, '-')

/** ASCII only, for the installer scripts: curly quotes become straight and the rest is dropped. */
export const ascii = (s: string) =>
  semAcento(s)
    .replace(/[‘’‚‛′“”„″]/g, "'")
    .replace(/…/g, '...')
    .replace(/→/g, '->')
    .replace(/[   ]/g, ' ')
    .replace(/[^\x00-\x7f]/g, '')

export function numeroCurto(n: number, lang: Idioma): string {
  try {
    return new Intl.NumberFormat(locale(lang), { notation: 'compact', maximumFractionDigits: 1 }).format(n)
  } catch {
    return String(n)
  }
}

const DIA = 864e5

export function tempoRelativo(iso: string | null | undefined, lang: Idioma, hoje: string, agora = Date.now()): string {
  const x = Date.parse(String(iso))
  if (!Number.isFinite(x)) return '—'
  const d = (x - agora) / DIA
  const a = Math.abs(d)
  if (a < 1) return hoje
  try {
    const rtf = new Intl.RelativeTimeFormat(locale(lang), { numeric: 'auto' })
    if (a < 45) return rtf.format(Math.round(d), 'day')
    if (a < 365) return rtf.format(Math.round(d / 30.4), 'month')
    return rtf.format(Math.round(d / 365), 'year')
  } catch {
    return '—'
  }
}

export const diasDesde = (iso: string | null | undefined, agora = Date.now()) => (agora - Date.parse(String(iso))) / DIA

/** "2 de novembro de 2026" or "November 2, 2026", from a YYYY-MM-DD date. */
export function dataLonga(iso: string, lang: Idioma): string {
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

export function dataCurta(lang: Idioma, quando = new Date()): string {
  try {
    return quando.toLocaleDateString(locale(lang))
  } catch {
    return ''
  }
}

export function hora(ms: number, lang: Idioma): string {
  try {
    return ms ? new Date(ms).toLocaleTimeString(locale(lang), { hour: '2-digit', minute: '2-digit' }) : '—'
  } catch {
    return '—'
  }
}
