// Setup codes to share a selection: SA-<base64url of the comma-separated ids>.
// Also accepts the old PLUG- and PAC- codes. Works in the browser and in Node.
// The shared profile codes (SAP-<base64url of the JSON>) are at the end of the file.
export const CODE_PREFIX = 'SA-'
export const LEGACY_PREFIXES = ['PLUG-', 'PAC-'] as const

const CODE_RE = /^(SA|PLUG|PAC)-([A-Za-z0-9_+/-]+={0,2})$/i
const ITEM_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64(b64: string, { fatal = false }: { fatal?: boolean } = {}): string {
  const bin = atob(b64)
  return new TextDecoder('utf-8', { fatal }).decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)))
}

export function encodeSetup(ids: readonly string[], prefix: string = CODE_PREFIX): string {
  return prefix + toBase64Url(ids.join(','))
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
    text = fromBase64(s)
  } catch {
    return []
  }
  const ids = text.split(',').map((x) => x.trim()).filter(Boolean)
  if (!ids.length || !ids.every((x) => ITEM_RE.test(x))) return []
  return [...new Set(ids)]
}

// --- Shared profile codes: SAP-<base64url of the JSON>. A different prefix from SA-, so no list-of-items reader
// (decodeCode, isSetupCode, readLink) ever takes one for a list of ids.

export const PROFILE_PREFIX = 'SAP-'
/** The longest profile code read. */
export const PROFILE_CODE_MAX = 12000

/**
 * A context controller profile in a code. The keys are a wire format (the specialist-context library's
 * `SharedProfile` has the same ones): `ligados` are the catalog ids the profile keeps enabled, `guardados` the ones it
 * installs and leaves in the library, `nota` is the profile's description.
 */
export interface SharedProfile {
  versao: 1
  id: string
  nome: string
  nota: string
  palavras: string[]
  categorias: string[]
  ligados: string[]
  guardados: string[]
}

/** Why a profile code was not read: `shape` (anything wrong) or `version` (made by a newer program). */
export type ProfileCodeError = 'shape' | 'version'

/** The field of a shared profile that breaks the limits; `items` is `ligados` and `guardados` together. */
export type SharedProfileProblem = 'id' | 'nome' | 'nota' | 'palavras' | 'categorias' | 'items'

const PROFILE_CODE_RE = /^SAP-([A-Za-z0-9_+/-]+={0,2})$/i
const PROFILE_ID_RE = /^[a-z0-9][a-z0-9-]{0,31}$/
// Control characters (C0, DEL, C1) and line or paragraph separators break the printed line.
const CONTROL_RE = /[\p{Cc}\p{Zl}\p{Zp}]/gu
// Format characters (bidi marks and overrides, zero-width ones) can reorder or hide the printed text.
const FORMAT_RE = /\p{Cf}/gu
// A word or category: 1 to 24 characters, none of them a space, a control or a format character, so no escape
// sequence and no bidi override reaches the terminal through them.
const WORD_RE = /^[^\s\p{Cc}\p{Cf}]{1,24}$/u

/** A control character becomes a space, a format character is removed; the ends are trimmed. */
const cleanText = (s: string) => s.replace(CONTROL_RE, ' ').replace(FORMAT_RE, '').trim()
const length = (s: string) => [...s].length
const isTextList = (v: unknown, max: number) => Array.isArray(v) && v.length <= max && v.every((w) => typeof w === 'string' && WORD_RE.test(w))
const isIdList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string' && ITEM_RE.test(x))

/** The first field outside the limits of a code, or null when the profile fits. `nome` and `nota` are read cleaned. */
export function sharedProfileProblem(p: Partial<Record<keyof SharedProfile, unknown>>): SharedProfileProblem | null {
  if (typeof p.id !== 'string' || !PROFILE_ID_RE.test(p.id)) return 'id'
  if (typeof p.nome !== 'string' || length(cleanText(p.nome)) < 1 || length(cleanText(p.nome)) > 40) return 'nome'
  if (typeof p.nota !== 'string' || length(cleanText(p.nota)) < 1 || length(cleanText(p.nota)) > 280) return 'nota'
  if (!isTextList(p.palavras, 60)) return 'palavras'
  if (!isTextList(p.categorias, 20)) return 'categorias'
  if (!isIdList(p.ligados) || !isIdList(p.guardados)) return 'items'
  const all = [...p.ligados, ...p.guardados]
  if (all.length < 1 || all.length > 100 || new Set(all).size !== all.length) return 'items'
  return null
}

/** The profile in the code's key order, with only the known keys: the same profile always gives the same code. */
function inOrder(p: SharedProfile): SharedProfile {
  return {
    versao: 1,
    id: p.id,
    nome: cleanText(p.nome),
    nota: cleanText(p.nota),
    palavras: [...p.palavras],
    categorias: [...p.categorias],
    ligados: [...p.ligados],
    guardados: [...p.guardados],
  }
}

/** `SAP-` plus the base64url (without `=`) of the JSON, keys in order and no spaces. */
export function encodeProfile(p: SharedProfile): string {
  return PROFILE_PREFIX + toBase64Url(JSON.stringify(inOrder(p)))
}

/** Reads a `SAP-` code. Any field outside the limits invalidates the whole code; unknown fields are dropped. */
export function decodeProfile(code: unknown): SharedProfile | { error: ProfileCodeError } {
  const shape = { error: 'shape' } as const
  const text = String(code ?? '').trim()
  if (text.length > PROFILE_CODE_MAX) return shape
  const m = text.match(PROFILE_CODE_RE)
  if (!m) return shape
  let s = m[1]!.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '')
  while (s.length % 4) s += '='
  let raw: unknown
  try {
    raw = JSON.parse(fromBase64(s, { fatal: true }))
  } catch {
    return shape
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return shape
  const p = raw as Partial<Record<keyof SharedProfile, unknown>>
  if (typeof p.versao !== 'number' || !Number.isInteger(p.versao) || p.versao < 1) return shape
  if (p.versao > 1) return { error: 'version' }
  if (sharedProfileProblem(p)) return shape
  return inOrder(p as SharedProfile)
}
