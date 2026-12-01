// Setup codes to share a selection: SA-<base64url of the comma-separated ids>.
// Also accepts the old PLUG- and PAC- codes. Works in the browser and in Node.
export const CODE_PREFIX = 'SA-'
export const LEGACY_PREFIXES = ['PLUG-', 'PAC-'] as const

const CODE_RE = /^(SA|PLUG|PAC)-([A-Za-z0-9_+/-]+={0,2})$/i
const ITEM_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/

function paraBase64Url(texto: string): string {
  const bytes = new TextEncoder().encode(texto)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function deBase64(b64: string): string {
  const bin = atob(b64)
  return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)))
}

export function encodeSetup(ids: readonly string[], prefixo: string = CODE_PREFIX): string {
  return prefixo + paraBase64Url(ids.join(','))
}

export function isSetupCode(text: unknown): boolean {
  return CODE_RE.test(String(text || '').trim())
}

/** Returns the ids of the code, in order, without repeats. An invalid code returns []. */
export function decodeCode(code: unknown): string[] {
  const m = String(code || '').trim().match(CODE_RE)
  if (!m) return []
  let s = m[2]!.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  while (s.length % 4) s += '='
  let text: string
  try {
    text = deBase64(s)
  } catch {
    return []
  }
  const ids = text.split(',').map((x) => x.trim()).filter(Boolean)
  if (!ids.length || !ids.every((x) => ITEM_RE.test(x))) return []
  return [...new Set(ids)]
}
