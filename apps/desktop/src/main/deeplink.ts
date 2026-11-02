// Links specialist-agent://install?ids=a,b e specialist-agent://setup/SA-... vindos do site.
import { decodeCode, isSetupCode } from '@specialist-agent/core/codes'

export const PROTOCOL = 'specialist-agent'

export function parseDeepLink(url: string): string[] | null {
  try {
    const u = new URL(url)
    if (u.protocol !== PROTOCOL + ':') return null
    const where = (u.hostname || '') + u.pathname
    if (/^install\/?$/.test(where))
      return (u.searchParams.get('ids') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    const m = /^setup\/(.+)$/.exec(where)
    const code = m ? decodeURIComponent(m[1]!) : ''
    if (code && isSetupCode(code)) return decodeCode(code)
  } catch {
    // link quebrado: ignora
  }
  return null
}

export const linkFrom = (argv: readonly string[]) => argv.find((a) => typeof a === 'string' && a.startsWith(PROTOCOL + '://'))
