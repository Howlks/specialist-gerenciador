// A private catalog next to the public one (core/private-catalog.md): the user's or the team's own Git repository, with
// items and packs in the catalog's format. Its content is untrusted: only known fields go through, every text is checked,
// and any problem leaves the whole private catalog out, with the public one untouched. Runs in the browser and in Node.
import { ID_RE, CODE_PREFIX_RE, normalizeCatalog, validateCatalog } from './catalog.ts'
import { connectorProblem } from './connector-items.ts'
import { githubRepoOf } from './github-repo.ts'
import { withNewer, withoutReferences } from './newer-types.ts'
import { norm } from './text.ts'
import type { Catalog, CatalogItem, Pack } from './types.ts'

/** A text a person reads, in both languages of the interface. */
export interface Bilingual {
  pt: string
  en: string
}

export const MAX_PRIVATE_ITEMS = 500
export const MAX_PRIVATE_PACKS = 200
const MAX_TEXT = 4000
const MAX_LINE = 600
const MAX_LIST = 200
const MAX_DEPTH = 6
const MAX_PROBLEMS = 50
const MAX_URL = 500

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const isList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')

/** Came from the private catalog: marked by `mergePrivateCatalog`, never by a file. */
export const isPrivate = (x: { private?: unknown } | null | undefined): boolean => x?.private === true

/**
 * Characters that change what a terminal or a window shows without being seen: control characters (terminal escapes),
 * zero-width and bidirectional marks, and tags. Ranges of code points, as numbers so this file has none of them.
 */
const HIDDEN: readonly (readonly [number, number])[] = [
  [0x00, 0x08], [0x0b, 0x1f], [0x7f, 0x9f], [0xad, 0xad], [0x61c, 0x61c], [0x200b, 0x200c], [0x200e, 0x200f],
  [0x2028, 0x202e], [0x2060, 0x206f], [0xfeff, 0xfeff], [0xfff9, 0xfffb], [0xe0000, 0xe007f],
]
/** With `line`, a line break, a tab and the zero-width joiner count too. */
export function hasHiddenChars(text: string, { line = false }: { line?: boolean } = {}): boolean {
  for (const ch of text) {
    const n = ch.codePointAt(0)!
    if (line && (n === 0x09 || n === 0x0a || n === 0x200d)) return true
    if (HIDDEN.some(([from, to]) => n >= from && n <= to)) return true
  }
  return false
}

/**
 * Characters that show as nothing or as a space: fillers, variation selectors, wide and narrow spaces and halves of a
 * character. A normal text may have them (an emoji does), so only `exact` counts them.
 */
const BLANK: readonly (readonly [number, number])[] = [
  [0xa0, 0xa0], [0x34f, 0x34f], [0x115f, 0x1160], [0x1680, 0x1680], [0x17b4, 0x17b5], [0x180b, 0x180f], [0x2000, 0x200a], [0x202f, 0x202f], [0x205f, 0x205f],
  [0x2800, 0x2800], [0x3000, 0x3000], [0x3164, 0x3164], [0xd800, 0xdfff], [0xfe00, 0xfe0f], [0xffa0, 0xffa0], [0xfff0, 0xfff8], [0x1d173, 0x1d17a], [0xe0100, 0xe01ef],
]
const isBlank = (ch: string) => BLANK.some(([from, to]) => ch.codePointAt(0)! >= from && ch.codePointAt(0)! <= to)

/** A piece of untrusted text inside a message: short, on one line and with no hidden character. */
export const quoteUntrusted = (v: unknown, max = 60): string => {
  const text = [...String(v)].filter((ch) => !hasHiddenChars(ch, { line: true })).join('')
  return text.length > max ? text.slice(0, max) + '...' : text
}

/**
 * Untrusted text as it is, with every hidden character shown as its code (`<U+202E>`): what the screen shows is what is
 * there. For text a person has to judge, such as a command; `quoteUntrusted` is for a short quote in a message.
 * `exact`: on one line, with the characters that only look like a space too.
 */
export const showHidden = (text: string, { line = false, exact = false }: { line?: boolean; exact?: boolean } = {}): string => [...text].map((ch) => (hasHiddenChars(ch, { line: line || exact }) || (exact && isBlank(ch)) ? `<U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}>` : ch)).join('')

export type PrivateUrlProblem = 'credentials' | 'address'

/** The address of the repository: only `https://host/path`, with no user, password, `?` or `#`. Null when it is fine. */
export function privateUrlProblem(url: unknown): PrivateUrlProblem | null {
  if (typeof url !== 'string') return 'address'
  const authority = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]*)/i.exec(url)?.[1]
  if (authority?.includes('@')) return 'credentials'
  if (url.length > MAX_URL || !/^https:\/\/[^/]/i.test(url) || /[\s\\?#"'`<>|]/.test(url) || /%0[0ad]/i.test(url) || hasHiddenChars(url, { line: true })) return 'address'
  try {
    const u = new URL(url)
    if (u.username || u.password) return 'credentials'
    return u.protocol === 'https:' && u.hostname && u.pathname.length > 1 ? null : 'address'
  } catch {
    return 'address'
  }
}

/** Fields the private file may carry. Anything else (`security`, `official`, `house`, `gh`, `claim`, `detect`...) is dropped. */
const ITEM_FIELDS = ['id', 'name', 'repo', 'kind', 'env', 'sub', 'what', 'note', 'run', 'models', 'os', 'deps', 'need', 'cats', 'req', 'lvl', 'i', 'plugin', 'mcp', 'connector', 'skills', 'advanced', 'risk', 'network', 'en']
const PACK_FIELDS = ['id', 'name', 'mods', 'theme', 'goal', 'pitch', 'summary', 'advanced', 'risk', 'en']
const INSTALL_FIELDS = ['t', 'c', 'win', 'mac', 'msg', 'msgWin', 'msgMac', 'dir', 'pkgs', 'url', 'all', 'venv', 'pipLocal']
const REQ_FIELDS = ['v', 'r', 'ram', 'gpu', 'cpu', 'cpuFast', 'from']
const OS_FIELDS = ['win', 'mac', 'linux']
const EN_FIELDS = ['name', 'sub', 'what', 'note', 'run', 'risk', 'network', 'goal', 'pitch', 'summary', 'msg', 'msgWin', 'msgMac']
/** Fields shown wrapped, where a line break is only a space. */
const PROSE = new Set(['what', 'note', 'run', 'risk', 'network', 'pitch', 'summary', 'msg', 'msgWin', 'msgMac'])
const TEXT_FIELDS = ['sub', 'what', 'note', 'run', 'risk', 'network', 'goal', 'pitch', 'summary', 'lvl']
const FLAG_FIELDS = ['advanced', 'models']

const pick = (src: Obj, keys: readonly string[]): Obj => Object.fromEntries(keys.filter((k) => Object.hasOwn(src, k)).map((k) => [k, src[k]]))
const nested = (o: Obj, field: string, keys: readonly string[]) => {
  if (isObj(o[field])) o[field] = pick(o[field], keys)
}

function cleanItem(raw: Obj): Obj {
  const m = pick(raw, ITEM_FIELDS)
  nested(m, 'i', INSTALL_FIELDS)
  nested(m, 'req', REQ_FIELDS)
  nested(m, 'os', OS_FIELDS)
  nested(m, 'en', EN_FIELDS)
  return m
}
function cleanPack(raw: Obj): Obj {
  const p = pick(raw, PACK_FIELDS)
  nested(p, 'en', EN_FIELDS)
  return p
}

/** The first text or list that is too long, too deep or has a hidden character; null when every one is fine. */
function textProblem(v: unknown, field: string, depth = 0): Bilingual | null {
  const at = quoteUntrusted(field, 30)
  if (depth > MAX_DEPTH) return { pt: `"${at}" tem níveis demais`, en: `"${at}" is nested too deep` }
  if (typeof v === 'string') {
    const line = !PROSE.has(field)
    const max = line ? MAX_LINE : MAX_TEXT
    if (v.length > max) return { pt: `"${at}" passa de ${max} caracteres`, en: `"${at}" is longer than ${max} characters` }
    if (hasHiddenChars(v, { line })) return { pt: `"${at}" tem caractere invisível ou de controle`, en: `"${at}" has an invisible or control character` }
    return null
  }
  if (!v || typeof v !== 'object') return null
  const entries: [string, unknown][] = Array.isArray(v) ? v.slice(0, MAX_LIST + 1).map((x) => [field, x]) : Object.entries(v)
  if (entries.length > MAX_LIST) return { pt: `"${at}" tem mais de ${MAX_LIST} valores`, en: `"${at}" has more than ${MAX_LIST} values` }
  for (const [k, x] of entries) {
    const p = textProblem(x, k, depth + 1)
    if (p) return p
  }
  return null
}

/** A folder name every system takes: no leading `-` (a git flag), no trailing dot, no Windows device name. */
const safeFolder = (d: string) => /^[A-Za-z0-9_][A-Za-z0-9._-]{0,63}$/.test(d) && !d.endsWith('.') && !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(d)

const httpsPage = (v: unknown): boolean => {
  try {
    const u = new URL(String(v))
    return u.protocol === 'https:' && !u.username && !u.password
  } catch {
    return false
  }
}

function installProblem(i: unknown): Bilingual | null {
  if (!isObj(i)) return { pt: 'falta o jeito de instalar ("i")', en: 'the install recipe ("i") is missing' }
  if ((i.t === 'repo' || i.t === 'skilldir') && privateUrlProblem(i.url)) {
    return { pt: '"i.url" precisa ser https://host/caminho, sem usuário, senha, "?" ou "#"', en: '"i.url" must be https://host/path, with no user, password, "?" or "#"' }
  }
  if (i.t === 'rulefile') {
    return { pt: 'uma regra só entra no catálogo público, que confere o texto; instale o arquivo com rules install <arquivo.md>', en: 'a rule is only for the public catalog, which checks its text; install the file with rules install <file.md>' }
  }
  if (i.t === 'open' && [i.win, i.mac].some((u) => u && !httpsPage(u))) {
    return { pt: 'a página de "open" precisa ser um endereço https, sem usuário ou senha', en: 'the "open" page must be an https address, with no user or password' }
  }
  if (['pip', 'repo', 'skilldir'].includes(String(i.t)) && !(typeof i.dir === 'string' && safeFolder(i.dir))) {
    return { pt: '"i.dir" precisa ser um nome de pasta simples', en: '"i.dir" must be a plain folder name' }
  }
  for (const k of ['msg', 'msgWin', 'msgMac', 'pkgs', 'win', 'mac']) {
    if (i[k] != null && typeof i[k] !== 'string') return { pt: `"i.${k}" precisa ser um texto`, en: `"i.${k}" must be a text` }
  }
  return null
}

function shapeProblems(o: Obj): Bilingual[] {
  const out: Bilingual[] = []
  for (const k of TEXT_FIELDS) if (o[k] !== undefined && typeof o[k] !== 'string') out.push({ pt: `"${k}" precisa ser um texto`, en: `"${k}" must be a text` })
  for (const k of FLAG_FIELDS) if (o[k] !== undefined && typeof o[k] !== 'number' && typeof o[k] !== 'boolean') out.push({ pt: `"${k}" precisa ser 1, 0, true ou false`, en: `"${k}" must be 1, 0, true or false` })
  if (o.en !== undefined && !(isObj(o.en) && Object.values(o.en).every((v) => typeof v === 'string'))) out.push({ pt: '"en" precisa ser um objeto de textos', en: '"en" must be an object of texts' })
  const req = o.req
  if (isObj(req)) {
    const number = (v: unknown) => v === undefined || (typeof v === 'number' && Number.isFinite(v) && v >= 0)
    const flag = (v: unknown) => v === undefined || typeof v === 'boolean' || v === 0 || v === 1
    if (![req.v, req.r, req.ram].every(number) || ![req.cpu, req.cpuFast].every(flag) || (req.gpu !== undefined && !['any', 'nvidia', 'nv+apple'].includes(String(req.gpu))) || (req.from !== undefined && typeof req.from !== 'string')) {
      out.push({ pt: '"req" inválido', en: '"req" is invalid' })
    }
  }
  if (o.connector !== undefined && connectorProblem(o.connector)) out.push({ pt: '"connector" inválido', en: '"connector" is invalid' })
  if (isObj(o.os) && !Object.values(o.os).every((v) => typeof v === 'boolean' || typeof v === 'number')) out.push({ pt: '"os" inválido', en: '"os" is invalid' })
  return out
}

/** Ids and names without separators, so `claude_code` does not pass for `claude-code`. */
const squash = (s: unknown) => norm(s).replace(/[^a-z0-9]+/g, '')
const repoKey = (s: unknown) => String(s ?? '').toLowerCase()

/** What the public catalog already uses: a private id, name, repository or install folder can never be one of these. */
function publicNames(cat: Catalog) {
  // Also what only a newer app installs: a private item never takes its place.
  const items = withNewer(cat).items
  const ids = new Set([...items, ...cat.packs].map((x) => squash(x.id)))
  const names = new Set([...items, ...cat.packs].flatMap((x) => [x.name, (x.en as Obj | undefined)?.name]).filter(Boolean).map(squash))
  const repos = new Set(items.map((m) => repoKey(m.repo)))
  const skillDirs = new Set(items.flatMap((m) => [m.id, ...(m.i.t === 'skilldir' && m.i.dir ? [m.i.dir.toLowerCase()] : [])]))
  const baseDirs = new Set(items.flatMap((m) => ((m.i.t === 'repo' || m.i.t === 'pip') && m.i.dir ? [m.i.dir.toLowerCase()] : [])))
  return { ids, names, repos, skillDirs, baseDirs }
}

export interface PrivateMerge {
  /** The public catalog plus the private items and packs at the end; the public one as it came when there is a problem. */
  catalog: Catalog
  items: number
  packs: number
  /** Why the private catalog was left out (empty: it is in). */
  problems: Bilingual[]
}

/**
 * Joins a private catalog (its JSON, already parsed) to the public one. The public objects are never changed. Kinds,
 * places, prerequisites, categories and themes come only from the public one.
 */
export function mergePrivateCatalog(cat: Catalog, data: unknown): PrivateMerge {
  const problems: Bilingual[] = []
  const out = (): PrivateMerge => ({ catalog: cat, items: 0, packs: 0, problems: problems.slice(0, MAX_PROBLEMS) })
  const add = (pt: string, en: string) => void problems.push({ pt, en })
  if (!isObj(data)) return add('o arquivo não é um objeto JSON', 'the file is not a JSON object'), out()
  if (data.version !== 1) add('"version" precisa ser 1', '"version" must be 1')
  for (const [k, max] of [['items', MAX_PRIVATE_ITEMS], ['packs', MAX_PRIVATE_PACKS]] as const) {
    const list = data[k]
    if (list !== undefined && !Array.isArray(list)) add(`"${k}" precisa ser uma lista`, `"${k}" must be a list`)
    else if (Array.isArray(list) && list.length > max) add(`"${k}" passa de ${max}`, `"${k}" has more than ${max}`)
  }
  if (problems.length) return out()
  const rawItems = (data.items ?? []) as unknown[]
  const rawPacks = (data.packs ?? []) as unknown[]
  if (!rawItems.length && !rawPacks.length) return add('não há nenhum item nem pack', 'there is no item and no pack'), out()

  const taken = publicNames(cat)
  const ids = new Set<string>()
  /** The checks an item and a pack share; returns the cleaned object, or null when it cannot be read. */
  const common = (raw: unknown, n: number, kind: 'item' | 'pack'): { o: Obj; at: (p: Bilingual) => void } | null => {
    const id = isObj(raw) && typeof raw.id === 'string' && ID_RE.test(raw.id) ? raw.id : null
    const where = `${kind} ${n + 1}${id ? ` (${id})` : ''}`
    const at = (p: Bilingual) => add(`${where}: ${p.pt}`, `${where}: ${p.en}`)
    if (!isObj(raw)) return at({ pt: 'não é um objeto', en: 'is not an object' }), null
    const o = kind === 'item' ? cleanItem(raw) : cleanPack(raw)
    const text = textProblem(o, kind)
    if (text) return at(text), null
    if (!id || id in Object.prototype) at({ pt: 'id inválido', en: 'invalid id' })
    else if (CODE_PREFIX_RE.test(id)) at({ pt: 'o id começa como um código (sa-, sap-, pac-, plug-)', en: 'the id starts like a code (sa-, sap-, pac-, plug-)' })
    else if (taken.ids.has(squash(id))) at({ pt: 'o id é igual ou parecido demais com um do catálogo público', en: 'the id equals, or looks too much like, one in the public catalog' })
    else if (ids.has(squash(id))) at({ pt: 'id repetido', en: 'repeated id' })
    else ids.add(squash(id))
    const names = [o.name, isObj(o.en) ? o.en.name : undefined].filter((x) => x !== undefined)
    if (typeof o.name !== 'string' || !o.name.trim()) at({ pt: 'falta o nome', en: 'the name is missing' })
    else if (names.some((x) => taken.names.has(squash(x)) && squash(x))) at({ pt: 'o nome é igual ao de um item ou pack do catálogo público', en: 'the name equals one in the public catalog' })
    shapeProblems(o).forEach(at)
    return { o, at }
  }

  const items: Obj[] = []
  rawItems.forEach((raw, n) => {
    const r = common(raw, n, 'item')
    if (!r) return
    const { o, at } = r
    if (typeof o.kind !== 'string' || !Object.hasOwn(cat.kinds, o.kind)) at({ pt: '"kind" desconhecido', en: 'unknown "kind"' })
    if (!isList(o.env) || !o.env.length || o.env.some((e) => !Object.hasOwn(cat.environments, e))) at({ pt: '"env" inválido', en: '"env" is invalid' })
    if (isList(o.need) && o.need.some((x) => !Object.hasOwn(cat.prerequisites, x))) at({ pt: '"need" tem um pré-requisito desconhecido', en: '"need" has an unknown prerequisite' })
    const install = installProblem(o.i)
    if (install) at(install)
    const i = (isObj(o.i) ? o.i : {}) as unknown as CatalogItem['i']
    const installed = typeof i.url === 'string' ? githubRepoOf(i.url) : null
    if (taken.repos.has(repoKey(o.repo)) || (installed && taken.repos.has(repoKey(installed)))) {
      at({ pt: 'o repositório já é de um item do catálogo público: use o id público', en: 'the repository already belongs to a public item: use the public id' })
    }
    const dir = typeof i.dir === 'string' ? i.dir.toLowerCase() : ''
    if (dir && (i.t === 'skilldir' ? taken.skillDirs : taken.baseDirs).has(dir)) at({ pt: 'a pasta "i.dir" já é de um item do catálogo público', en: 'the folder "i.dir" already belongs to a public item' })
    items.push({ ...o, private: true })
  })
  const packs: Obj[] = []
  rawPacks.forEach((raw, n) => {
    const r = common(raw, n, 'pack')
    if (r) packs.push({ ...r.o, private: true })
  })
  if (problems.length) return out()

  // The same check as the public catalog, on the joined one: `deps`, `req.from` and `mods` may name a public item.
  // An item only a newer app installs is still there to be named (catalog-validate-download.md R24): it leaves after the check.
  const known = withNewer(cat)
  const joinedWith = (from: Catalog, i: readonly CatalogItem[], p: readonly Pack[]): Catalog => ({ ...from, items: [...from.items, ...i], packs: [...from.packs, ...p] })
  const own = { items: items as unknown as CatalogItem[], packs: packs as unknown as Pack[] }
  for (const p of validateCatalog(joinedWith(known, own.items, own.packs))) {
    const text = quoteUntrusted(p, 200)
    add(text, text)
  }
  if (problems.length) return out()
  normalizeCatalog({ ...cat, items: own.items, packs: own.packs })
  const kept = cat.newer?.length ? withoutReferences(own.items, own.packs, cat.newer, cat.items) : own
  return { catalog: joinedWith(cat, kept.items, kept.packs), items: kept.items.length, packs: kept.packs.length, problems: [] }
}
