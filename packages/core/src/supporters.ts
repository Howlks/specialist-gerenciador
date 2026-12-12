// The public supporters list (docs/specs/site/supporters.md): data/supporters.json, kept by hand. A name only goes in
// after the person asks for it (an issue from the supporter form); amounts never do, so the file refuses any field it does
// not know (R2). The root test stops on any problem in the repository's file; the site reads the same file again with the
// same rule and keeps only the entries that pass (R3).

export type SupportChannel = 'pix' | 'sponsors' | 'other'

export interface Supporter {
  /** The name or nickname the person asked to show. */
  name: string
  /** Their own page, https, optional. Shown as a link with `rel="nofollow ugc noopener noreferrer"`. */
  url?: string
  /** The month the support started, `AAAA-MM`. */
  since: string
  /** How they support. */
  via: SupportChannel
}

/** The longest name, in characters (R1). */
export const SUPPORTER_NAME_MAX = 60

/** The longest link, in characters (R1). */
export const SUPPORTER_URL_MAX = 300

const FIELDS = new Set(['name', 'url', 'since', 'via'])
const VIA: readonly SupportChannel[] = ['pix', 'sponsors', 'other']
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/

/** An https address with a dotted host, no space, no user or password, at most SUPPORTER_URL_MAX characters; '' otherwise. */
export function supporterUrl(v: unknown): string {
  const s = text(v)
  if (!s || s.length > SUPPORTER_URL_MAX || /\s/.test(s)) return ''
  try {
    const u = new URL(s)
    if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.') || u.hostname.endsWith('.')) return ''
    return u.href
  } catch {
    return ''
  }
}

/** `AAAA-MM` from 2024-01 up to the month of `today` (`AAAA-MM-DD`). */
function validSince(v: unknown, today: string): boolean {
  const s = text(v)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) return false
  return s >= '2024-01' && s <= today.slice(0, 7)
}

function entryProblems(e: unknown, today: string): string[] {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return ['not an object']
  const o = e as Record<string, unknown>
  const out: string[] = []
  for (const k of Object.keys(o)) if (!FIELDS.has(k)) out.push(`"${k}" is not a known field (amounts never go in)`)
  const name = text(o.name)
  if (!name) out.push('"name" is missing')
  else if (name.length > SUPPORTER_NAME_MAX) out.push(`"name" is longer than ${SUPPORTER_NAME_MAX} characters`)
  else if (CONTROL.test(String(o.name))) out.push('"name" has a control character')
  if (o.url !== undefined && !supporterUrl(o.url)) out.push('"url" must be an https address with no space, user or password')
  if (!validSince(o.since, today)) out.push('"since" must be AAAA-MM, from 2024-01 up to this month')
  if (!VIA.includes(o.via as SupportChannel)) out.push('"via" must be "pix", "sponsors" or "other"')
  return out
}

const listOf = (data: unknown): unknown[] | null => {
  const d = data as { version?: unknown; supporters?: unknown } | null
  return d && typeof d === 'object' && !Array.isArray(d) && d.version === 1 && Array.isArray(d.supporters) ? d.supporters : null
}

/** Every problem of the file, each with the entry's position; [] when it is fine (R2). `today` is `AAAA-MM-DD`. */
export function supporterProblems(data: unknown, today: string): string[] {
  const list = listOf(data)
  if (!list) return ['the file must be { "version": 1, "supporters": [...] }']
  const out: string[] = []
  const seen = new Set<string>()
  list.forEach((e, i) => {
    for (const p of entryProblems(e, today)) out.push(`supporters[${i}]: ${p}`)
    const name = text((e as { name?: unknown } | null)?.name).toLowerCase()
    if (name && seen.has(name)) out.push(`supporters[${i}]: "name" repeats an earlier entry`)
    if (name) seen.add(name)
  })
  return out
}

/** The entries that pass, in the file's order, trimmed (R3). A bad file gives []. */
export function readSupporters(data: unknown, today: string): Supporter[] {
  const list = listOf(data)
  if (!list) return []
  const seen = new Set<string>()
  const out: Supporter[] = []
  for (const e of list) {
    if (entryProblems(e, today).length) continue
    const o = e as Record<string, unknown>
    const name = text(o.name)
    if (seen.has(name.toLowerCase())) continue
    seen.add(name.toLowerCase())
    const url = o.url === undefined ? '' : supporterUrl(o.url)
    out.push({ name, ...(url ? { url } : {}), since: text(o.since), via: o.via as SupportChannel })
  }
  return out
}
