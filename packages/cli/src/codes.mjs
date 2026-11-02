// Códigos de setup para compartilhar uma seleção: SA-<base64url dos ids separados por vírgula>.
// Também aceita os códigos antigos PLUG- e PAC-.
export const CODE_PREFIX = 'SA-'
export const LEGACY_PREFIXES = ['PLUG-', 'PAC-']

const CODE_RE = /^(SA|PLUG|PAC)-([A-Za-z0-9_+/-]+={0,2})$/i
const ITEM_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/

export function encodeSetup(ids) {
  return CODE_PREFIX + Buffer.from(ids.join(','), 'utf8').toString('base64url')
}

export function isSetupCode(text) {
  return CODE_RE.test(String(text || '').trim())
}

// Devolve os ids do código, na ordem, sem repetir. Código inválido devolve [].
export function decodeCode(code) {
  const m = String(code || '').trim().match(CODE_RE)
  if (!m) return []
  let s = m[2].replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  while (s.length % 4) s += '='
  const text = Buffer.from(s, 'base64').toString('utf8')
  const ids = text.split(',').map((x) => x.trim()).filter(Boolean)
  if (!ids.length || !ids.every((x) => ITEM_RE.test(x))) return []
  return [...new Set(ids)]
}
