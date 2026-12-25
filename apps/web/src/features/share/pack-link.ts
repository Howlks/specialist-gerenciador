// The link that opens a setup (SA-) or a profile (SAP-) with its preview: /pack?c=<code>, with an optional name the
// sender gave (?n=). Both live only in the address: no request and no storage (docs/specs/site/shared-pack.md R1, R12).

/** The longest name a link carries. */
export const LINK_NAME_MAX = 60

/** An address inside the name: the page shows the name as plain text, and a name is never a place to put a link. */
const ADDRESS = /:\/\/|www\.|@|\.(?:com|net|org|io|dev|app|br|xyz|co|me|link|top|site|online|shop|info|ru|cn)\b/i

/** The name as the page shows it: one line, no control or invisible characters, up to 60; empty when it has an address. */
export function cleanLinkName(raw: unknown): string {
  const text = (typeof raw === 'string' ? raw : '')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\p{Cf}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (ADDRESS.test(text)) return ''
  return [...text].slice(0, LINK_NAME_MAX).join('').trim()
}

/** `/pack?c=<code>`, plus `&n=<name>` when there is one. */
export function packPath(code: string, name = ''): string {
  const n = cleanLinkName(name)
  return `/pack?c=${encodeURIComponent(code)}${n ? `&n=${encodeURIComponent(n)}` : ''}`
}

/** The same address on the site's own origin. */
export const packLinkOf = (code: string, origin: string, name = '') => `${origin}${packPath(code, name)}`

/** The name in a page address, already cleaned. */
export const nameInUrl = (search: string): string => cleanLinkName(new URLSearchParams(search).get('n'))
