// Numbers, sizes and dates in the window language.
import type { Lang } from '../../../shared/types'

const DAY = 864e5

export const localeOf = (lang: Lang) => (lang === 'en' ? 'en' : 'pt-BR')

export function fmtSize(n: number, lang: Lang): string {
  if (n >= 1048576) return (n / 1048576).toFixed(1).replace('.', lang === 'en' ? '.' : ',') + ' MB'
  return Math.max(1, Math.round((n || 0) / 1024)) + ' KB'
}

export const fmtNum = (n: unknown, lang: Lang) =>
  new Intl.NumberFormat(localeOf(lang), { notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0)

/** "agora", "há 3 horas", "em 2 dias". A clock on the screen may be some seconds behind what just happened: that is "agora" too, never "em 1 segundo". */
export function rel(iso: string | null | undefined, lang: Lang, now = Date.now()): string {
  const d = Date.parse(iso || '')
  if (!d) return ''
  const diff = (d - now) / 1000
  const rtf = new Intl.RelativeTimeFormat(localeOf(lang), { numeric: 'auto' })
  const abs = Math.abs(diff)
  if (abs < 10 || (diff > 0 && abs < 60)) return rtf.format(0, 'second')
  if (abs < 60) return rtf.format(Math.round(diff), 'second')
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  if (abs < 86400 * 45) return rtf.format(Math.round(diff / 86400), 'day')
  if (abs < 86400 * 400) return rtf.format(Math.round(diff / (86400 * 30)), 'month')
  return rtf.format(Math.round(diff / (86400 * 365)), 'year')
}

/** Day (2026-11-01) in words: today, yesterday, 3 days ago. */
export function relDay(day: string | null | undefined, lang: Lang, nowDate = new Date()): string {
  if (!day) return ''
  const today = Date.UTC(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate())
  const [y, mo, d] = String(day).slice(0, 10).split('-').map(Number)
  const diff = Math.round((today - Date.UTC(y ?? 0, (mo ?? 1) - 1, d)) / DAY)
  if (Number.isNaN(diff)) return ''
  if (Math.abs(diff) < 45) return new Intl.RelativeTimeFormat(localeOf(lang), { numeric: 'auto' }).format(-diff, 'day')
  return rel(day + 'T12:00:00', lang, nowDate.getTime())
}

/** A day (2026-11-01, or the day of an ISO time) as a date: "1 de novembro de 2026", "November 1, 2026". */
export function fmtDay(day: string | null | undefined, lang: Lang): string {
  const t = Date.parse(String(day || '').slice(0, 10) + 'T00:00:00Z')
  return Number.isNaN(t) ? '' : new Intl.DateTimeFormat(localeOf(lang), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(t)
}

/** Local day in the 2026-11-01 format. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const lastDays = (n: number, now = Date.now()) => Array.from({ length: n }, (_, i) => dayKey(new Date(now - (n - 1 - i) * DAY)))

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')
