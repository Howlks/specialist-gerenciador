// Catalog filters, search and sort: the same rule on the site (Explore and Packs) and in the manager (Discover).
// Each attribute comes from the catalog data. What cannot be known stays "?" (not stated), never made up.
import type { Catalog, CatalogItem, OS, Pack } from './types.ts'
import { noAccents } from './text.ts'

/** Value of an attribute that the catalog does not provide. */
export const UNKNOWN = '?'

/** Which AI it works with. */
export const TARGETS = ['claude-code', 'claude-app', 'cursor', 'codex', 'chatgpt', 'outra'] as const
/** What it is for. */
export const USES = ['codigo', 'web', 'video', 'imagem', 'audio', 'dados', 'jogos', 'local', 'seguranca', 'automacao'] as const
/** GPU that accelerates the item; "cpu" runs without a GPU (slower), "nenhuma" does not need a GPU. */
export const GPUS = ['nvidia', 'amd', 'intel', 'apple', 'cpu', 'nenhuma'] as const
export const SYSTEMS = ['win', 'mac', 'linux'] as const
export const SECURITY_LEVELS = ['ok', 'atencao', 'risco'] as const
export const MEDIA_TYPES = ['video', 'video-pt', 'video-en', 'previa'] as const
/** Needs internet or works without it. */
export const NETWORKS = ['online', 'offline'] as const
/** livre: no account at all; claude: only the Claude account; conta: another account; chave: an API key; pago: a paid program. */
export const ACCESS_TYPES = ['livre', 'claude', 'conta', 'chave', 'pago'] as const
/** Download size: up to 10 MB, up to 100 MB, up to 1 GB and over 1 GB. */
export const SIZES = ['ate10', 'ate100', 'ate1g', 'mais1g'] as const
export const STATUSES = ['instalado', 'nao', 'atualizar'] as const
export const SORT_ORDERS = ['relevancia', 'estrelas', 'atualizado', 'tamanho', 'nome', 'contrib', 'novos'] as const
/** Updated in the last N days. */
export const DAY_STEPS = [0, 7, 30, 90, 180, 365] as const
export const STAR_STEPS = [0, 100, 500, 1000, 5000, 10000, 25000, 50000, 100000] as const
export const CONTRIB_STEPS = [0, 5, 20, 50, 100, 300] as const

export type SortOrder = (typeof SORT_ORDERS)[number]

/** Value groups (several values in the same group add up; different groups intersect). */
export const FACETS = ['tipo', 'alvo', 'uso', 'cat', 'env', 'so', 'gpu', 'licenca', 'seg', 'midia', 'linguagem', 'tamanho', 'rede', 'acesso', 'estado'] as const
export type Facet = (typeof FACETS)[number]

/** Fixed values of each group. The others (type, category, environment, license, language) come from the catalog. */
export const FIXED_VALUES: Partial<Record<Facet, readonly string[]>> = {
  alvo: TARGETS, uso: USES, so: SYSTEMS, gpu: GPUS, seg: SECURITY_LEVELS, midia: MEDIA_TYPES, rede: NETWORKS, acesso: ACCESS_TYPES, tamanho: SIZES, estado: STATUSES,
}

const CATEGORY_USES: Record<string, readonly string[]> = {
  codigo: ['codigo'], mods: ['codigo'], sites: ['web'], design: ['web'], video: ['video'], avatar: ['video'], youtube: ['video'], legenda: ['video'],
  dub: ['video', 'audio'], img: ['imagem'], voz: ['audio'], musica: ['audio'], jogos: ['jogos'], local: ['local'], docs: ['dados'], auto: ['automacao'],
}

const KIND_ORDER = ['plugin', 'mod', 'skill', 'mcp', 'app', 'cli', 'lib']

/** The attributes of an item or pack that the filters use. Lists: an item can have several values. */
export interface Attributes {
  tipo: string[]
  alvo: string[]
  uso: string[]
  cat: string[]
  env: string[]
  so: string[]
  gpu: string[]
  licenca: string[]
  seg: string[]
  midia: string[]
  linguagem: string[]
  tamanho: string[]
  rede: string[]
  acesso: string[]
  estrelas: number
  contribuidores: number
  /** Last push (ms), 0 if not provided. */
  push: number
  /** Repository creation (ms), 0 if not provided. */
  criado: number
  /** Megabytes to download and install, or null if it cannot be known. */
  tamanhoMb: number | null
  apoio: boolean
}

/** An item or pack ready to filter: attributes and the search words. */
export interface Entry {
  id: string
  /** Pack (attributes summed from the items) or item. */
  pack: boolean
  /** Name in Portuguese and in English (sort by name). */
  nome: string
  nomeEn: string
  atr: Attributes
  /** Ids of the items (the item itself or the pack items): installed, fits on the PC. */
  itens: string[]
  busca: SearchFields
}

export interface SearchFields {
  nome: string[]
  tags: string[]
  texto: string[]
}

/** Catalog fields beyond the base type: the ones the filters read (all optional). */
type FilterableItem = CatalogItem & {
  usos?: unknown
  alvos?: unknown
  acesso?: unknown
  offline?: unknown
  disco?: unknown
  videos?: { idioma?: string }[]
  previa?: unknown
  seg?: { nivel?: string; revisado?: { nivel?: string } }
  en?: Record<string, unknown>
  poderes?: unknown
  models?: unknown
  official?: unknown
}

const toList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const uniq = (xs: string[]) => [...new Set(xs)]
const toTime = (iso: unknown) => Date.parse(String(iso || '')) || 0

/** Uses Claude (browser, Code on the web or on the PC): needs the account and internet. */
const usesClaude = (m: CatalogItem) => m.env.some((e) => e === 'chat' || e === 'ccweb' || e === 'ccpc')
const commandsOf = (m: CatalogItem) => (m.i?.c || []).join(' && ')

/** What the install downloads is the repository itself (clone, plugin marketplace or skills installer). */
function downloadsRepository(m: CatalogItem): boolean {
  if (m.i?.t === 'repo' || m.i?.t === 'skilldir') return true
  return m.i?.t === 'cmd' && /claude plugin (marketplace add|install)|skills(@latest)? add|git clone/.test(commandsOf(m))
}

export function sizeBand(mb: number | null): string {
  if (mb == null || !Number.isFinite(mb)) return UNKNOWN
  return mb <= 10 ? 'ate10' : mb <= 100 ? 'ate100' : mb <= 1024 ? 'ate1g' : 'mais1g'
}

/** Packs of the "reversa" theme (reverse engineering and security) that have the item, when it is in no other one. */
function onlyInSecurityPacks(id: string, packs: readonly Pack[]): boolean {
  const containing = packs.filter((p) => p.mods.includes(id))
  return containing.length > 0 && containing.every((p) => p.tema === 'reversa')
}

function gpusOf(m: CatalogItem, byId: Record<string, CatalogItem>, seen = new Set<string>()): string[] {
  const r = m.req || {}
  if (r.from && byId[r.from] && !seen.has(r.from)) return gpusOf(byId[r.from]!, byId, seen.add(m.id))
  if (!m.env.includes('app') || (!r.v && !r.r)) return ['nenhuma']
  const vendors = r.gpu === 'nvidia' ? ['nvidia'] : r.gpu === 'nv+apple' ? ['nvidia', 'apple'] : r.gpu === 'any' ? ['nvidia', 'amd', 'intel', 'apple'] : []
  const out = r.cpu ? [...vendors, 'cpu'] : vendors
  return out.length ? out : [UNKNOWN]
}

/** Attributes of an item, only with what the catalog provides. */
export function itemAttributes(item: CatalogItem, cat: Pick<Catalog, 'pacotes'>, byId: Record<string, CatalogItem> = {}): Attributes {
  const m = item as FilterableItem
  const gh = m.gh || ({} as CatalogItem['gh'])
  const claude = usesClaude(m)
  const hasModels = !!m.models
  const runsLocally = m.env.includes('app') && (hasModels || m.cats.includes('local'))

  const target: string[] = []
  if (m.env.includes('ccpc') || m.env.includes('ccweb')) target.push('claude-code')
  if (m.env.includes('chat')) target.push('claude-app')
  // MCP connector is an open protocol: it works in any agent that accepts MCP. A remote server (https) also in ChatGPT.
  if (m.kind === 'mcp') target.push('cursor', 'codex')
  if (m.kind === 'mcp' && /--transport (http|sse) \S+ https:\/\//.test(commandsOf(m))) target.push('chatgpt')
  if (m.env.includes('app')) target.push('outra')
  target.push(...toList(m.alvos).filter((a) => (TARGETS as readonly string[]).includes(a)))

  const uses = m.cats.flatMap((c) => CATEGORY_USES[c] || [])
  if (hasModels) uses.push('local')
  if (onlyInSecurityPacks(m.id, cat.pacotes)) uses.push('seguranca')
  uses.push(...toList(m.usos).filter((u) => (USES as readonly string[]).includes(u)))

  const level = m.seg?.revisado?.nivel || m.seg?.nivel
  const midia: string[] = []
  const videos = Array.isArray(m.videos) ? m.videos : []
  if (videos.length) midia.push('video')
  for (const v of videos) if (v.idioma === 'pt' || v.idioma === 'en') midia.push(`video-${v.idioma}`)
  if (m.previa) midia.push('previa')

  // Size: the free space the item asks for (with models), or the repository when it is the only thing downloaded.
  const disk = typeof m.disco === 'number' && m.disco > 0 ? m.disco * 1024 : null
  const repoKb = typeof gh.tamanho === 'number' && gh.tamanho >= 0 ? gh.tamanho : null
  const tamanhoMb = disk ?? (!hasModels && repoKb != null && downloadsRepository(m) ? Math.max(0.01, repoKb / 1024) : null)

  const offline = m.offline === 1 || m.offline === true ? true : m.offline === 0 || m.offline === false ? false : null
  const network = offline === true ? 'offline' : offline === false || claude ? 'online' : runsLocally ? 'offline' : UNKNOWN

  const explicitAccess = typeof m.acesso === 'string' && (ACCESS_TYPES as readonly string[]).includes(m.acesso) ? m.acesso : null
  const access = explicitAccess ?? (claude ? 'claude' : runsLocally ? 'livre' : UNKNOWN)

  return {
    tipo: [m.kind],
    alvo: uniq(target),
    uso: uniq(uses),
    cat: [...m.cats],
    env: [...m.env],
    so: SYSTEMS.filter((o) => !m.os || m.os[o as OS]),
    gpu: gpusOf(m, byId),
    licenca: [gh.licenca || UNKNOWN],
    seg: [level || UNKNOWN],
    midia,
    linguagem: [typeof gh.linguagem === 'string' && gh.linguagem ? gh.linguagem : UNKNOWN],
    tamanho: [sizeBand(tamanhoMb)],
    rede: [network],
    acesso: [access],
    estrelas: gh.estrelas || 0,
    contribuidores: gh.contribuidores || 0,
    push: toTime(gh.push),
    criado: toTime(gh.criado),
    tamanhoMb,
    apoio: !!gh.apoio,
  }
}

const SECURITY_WORST_FIRST = ['risco', 'atencao', UNKNOWN, 'ok']
const ACCESS_WORST_FIRST = ['pago', 'chave', 'conta', UNKNOWN, 'claude', 'livre']

/**
 * Attributes of a pack from its items: what it has (types, uses, licenses...) adds up; where it runs (system,
 * GPU) is what all items accept; security and access take the worst item; stars add up.
 */
export function packAttributes(items: readonly Attributes[], pack?: { videos?: unknown; previa?: unknown }): Attributes {
  const union = (k: keyof Attributes) => uniq(items.flatMap((a) => a[k] as string[]))
  const inAll = (k: 'so') => SYSTEMS.filter((o) => items.every((a) => a[k].includes(o)))
  const ANY_GPU = ['nvidia', 'amd', 'intel', 'apple', 'cpu', 'nenhuma']
  const gpu = items.length ? ANY_GPU.filter((g) => items.every((a) => a.gpu.includes('nenhuma') || a.gpu.includes(g))) : []
  const worst = (k: 'seg' | 'acesso', order: string[]) => {
    const vs = union(k)
    return [order.find((v) => vs.includes(v)) || UNKNOWN]
  }
  const networks = union('rede')
  const midia = union('midia')
  if (Array.isArray(pack?.videos) && pack.videos.length && !midia.includes('video')) midia.push('video')
  if (pack?.previa && !midia.includes('previa')) midia.push('previa')
  const sizes = items.map((a) => a.tamanhoMb)
  const tamanhoMb = sizes.length && sizes.every((t) => t != null) ? sizes.reduce((n: number, t) => n + (t as number), 0) : null
  return {
    tipo: union('tipo'),
    alvo: union('alvo'),
    uso: union('uso'),
    cat: union('cat'),
    env: union('env'),
    so: inAll('so'),
    gpu: gpu.includes('nenhuma') ? gpu : gpu.length ? gpu : [UNKNOWN],
    licenca: union('licenca'),
    seg: worst('seg', SECURITY_WORST_FIRST),
    midia,
    linguagem: union('linguagem'),
    tamanho: [sizeBand(tamanhoMb)],
    rede: [networks.includes('online') ? 'online' : networks.length && networks.every((r) => r === 'offline') ? 'offline' : UNKNOWN],
    acesso: worst('acesso', ACCESS_WORST_FIRST),
    estrelas: items.reduce((n, a) => n + a.estrelas, 0),
    contribuidores: items.reduce((n, a) => n + a.contribuidores, 0),
    push: Math.max(0, ...items.map((a) => a.push)),
    criado: Math.max(0, ...items.map((a) => a.criado)),
    tamanhoMb,
    apoio: items.some((a) => a.apoio),
  }
}

// ---------- typo-tolerant search ----------

const wordsOf = (...texts: unknown[]): string[] =>
  uniq(
    texts
      .flat(2)
      .map((t) => noAccents(t).toLowerCase())
      .join(' ')
      .split(/[^a-z0-9+#]+/)
      .filter(Boolean),
  )

/** Edit distance (with swap of two adjacent letters), stopping early above the limit. */
export function distance(a: string, b: string, limit = 2): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1
  const d: number[][] = []
  for (let i = 0; i <= a.length; i++) d.push(new Array<number>(b.length + 1).fill(0))
  for (let i = 0; i <= a.length; i++) d[i]![0] = i
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1)
      d[i]![j] = v
      if (v < rowMin) rowMin = v
    }
    if (rowMin > limit) return limit + 1
  }
  return d[a.length]![b.length]!
}

/** How much a search word matches a word of the text (0 = no match). */
function matchScore(term: string, word: string): number {
  if (word === term) return 1
  if (word.startsWith(term)) return term.length >= 2 ? 0.9 : 0.5
  if (term.length >= 3 && word.includes(term)) return 0.7
  if (term.length < 4) return 0
  const limit = term.length >= 8 ? 2 : 1
  // Typo in the whole word or in its beginning (someone still typing).
  if (distance(term, word, limit) <= limit) return 0.6
  if (word.length > term.length && distance(term, word.slice(0, term.length), limit) <= limit) return 0.5
  return 0
}

const WEIGHTS: [keyof SearchFields, number][] = [['nome', 3], ['tags', 2], ['texto', 1]]

/**
 * Scorer for a search: compares each typed word only once with each known word (the vocabulary of
 * all entries) and then only looks up the table. So the search with typos stays fast on every key press.
 */
export function createScorer(q: string): (fields: SearchFields) => number {
  const terms = wordsOf(q)
  if (!terms.length) return () => 1
  const tables = terms.map(() => new Map<string, number>())
  const score = (i: number, p: string) => {
    const t = tables[i]!
    let v = t.get(p)
    if (v === undefined) t.set(p, (v = matchScore(terms[i]!, p)))
    return v
  }
  return (fields) => {
    let total = 0
    for (let i = 0; i < terms.length; i++) {
      let best = 0
      for (const [field, weight] of WEIGHTS) for (const p of fields[field]) {
        const v = score(i, p) * weight
        if (v > best) best = v
      }
      if (!best) return 0
      total += best
    }
    return total
  }
}

/** Search points: each word needs to match in some field (name counts more). 0 = does not pass. */
export const scoreSearch = (fields: SearchFields, q: string): number => createScorer(q)(fields)

type Labels = Partial<Record<'categorias' | 'tipos' | 'temas', Record<string, string>>>
const labelsOf = (cat: Catalog, en: Labels) => (group: keyof Labels, id: string) => [String((cat[group] as Record<string, string> | undefined)?.[id] || ''), String(en[group]?.[id] || '')]

/** Catalog items ready to filter. */
export function itemEntries(cat: Catalog): Entry[] {
  const byId = Object.fromEntries(cat.itens.map((m) => [m.id, m]))
  const en = ((cat as { en?: Labels }).en || {}) as Labels
  const label = labelsOf(cat, en)
  return cat.itens.map((item) => {
    const m = item as FilterableItem
    const atr = itemAttributes(item, cat, byId)
    const e = (m.en || {}) as Record<string, unknown>
    return {
      id: m.id,
      pack: false,
      nome: m.name,
      nomeEn: typeof e.name === 'string' && e.name ? e.name : m.name,
      atr,
      itens: [m.id],
      busca: {
        nome: wordsOf(m.name, e.name, m.id, m.repo.split('/')),
        tags: wordsOf(m.cats.map((c) => label('categorias', c)), label('tipos', m.kind), m.kind, atr.uso, atr.linguagem.filter((l) => l !== UNKNOWN)),
        texto: wordsOf(m.sub, m.what, e.sub, e.what, toList(m.poderes), toList(e.poderes)),
      },
    }
  })
}

/** Catalog packs ready to filter, with the attributes summed from the items. */
export function packEntries(cat: Catalog, items: readonly Entry[] = itemEntries(cat)): Entry[] {
  const byId = new Map(items.map((x) => [x.id, x]))
  const en = ((cat as { en?: Labels }).en || {}) as Labels
  const label = labelsOf(cat, en)
  return cat.pacotes.map((p) => {
    const members = p.mods.flatMap((id) => byId.get(id) ?? [])
    const e = ((p as { en?: Record<string, unknown> }).en || {}) as Record<string, unknown>
    const x = p as Pack & { goal?: string; pitch?: string; videos?: unknown; previa?: unknown }
    return {
      id: p.id,
      pack: true,
      nome: p.name,
      nomeEn: typeof e.name === 'string' && e.name ? e.name : p.name,
      atr: packAttributes(members.map((d) => d.atr), x),
      itens: members.map((d) => d.id),
      busca: {
        nome: wordsOf(p.name, e.name, p.id),
        tags: wordsOf(label('temas', String(p.tema || '')), members.map((d) => d.busca.nome), members.flatMap((d) => d.busca.tags)),
        texto: wordsOf(x.goal, x.pitch, e.goal, e.pitch),
      },
    }
  })
}

// ---------- filter ----------

export interface Filter {
  q: string
  /** Per group, the chosen values (they add up within the group). */
  f: Partial<Record<Facet, string[]>>
  /** Stars: minimum and maximum (0 = no limit). */
  estrelasMin: number
  estrelasMax: number
  contrib: number
  /** Updated in the last N days (0 = any date). */
  dias: number
  /** Only what runs on this PC (memory, GPU and disk). */
  cabe: boolean
  /** Also shows the new projects (below the star threshold). */
  novos: boolean
  /** Only projects that accept support. */
  apoio: boolean
  ordem: SortOrder
}

export const emptyFilter = (): Filter => ({ q: '', f: {}, estrelasMin: 0, estrelasMax: 0, contrib: 0, dias: 0, cabe: false, novos: false, apoio: false, ordem: 'relevancia' })

export interface FilterContext {
  agora: number
  /** Projects with fewer stars stay hidden until "novos" is enabled. 0 = shows all. */
  limiteEstrelas?: number
  /** The item does not run on this PC (memory, GPU or disk). Without PC info, nothing is left out. */
  naoCabe?: (id: string) => boolean
  /** Status on the computer: installed, with an update, or null (not installed). */
  estado?: (id: string) => 'instalado' | 'atualizar' | null
  /** Sort by name in the page language. */
  lang?: 'pt' | 'en'
}

type Rule = Facet | 'q' | 'estrelas' | 'contrib' | 'dias' | 'cabe' | 'novos' | 'apoio'

/** Status of an entry: instalado (all items), atualizar (some has an update) or nao. */
function statusOf(e: Entry, c: FilterContext): string[] {
  if (!c.estado) return []
  const st = e.itens.map((id) => c.estado!(id))
  if (st.some((s) => s === 'atualizar')) return ['atualizar', 'instalado']
  return st.length && st.every((s) => s) ? ['instalado'] : ['nao']
}

const valuesOf = (e: Entry, k: Facet, c: FilterContext): string[] => (k === 'estado' ? statusOf(e, c) : e.atr[k])

/** Rules the entry does not meet (empty = passes). */
function failedRules(e: Entry, f: Filter, c: FilterContext, points: number): Rule[] {
  const out: Rule[] = []
  const a = e.atr
  if (f.q.trim() && !points) out.push('q')
  for (const k of FACETS) {
    const wanted = f.f[k]
    if (wanted?.length && !valuesOf(e, k, c).some((v) => wanted.includes(v))) out.push(k)
  }
  if ((f.estrelasMin && a.estrelas < f.estrelasMin) || (f.estrelasMax && a.estrelas > f.estrelasMax)) out.push('estrelas')
  if (f.contrib && a.contribuidores < f.contrib) out.push('contrib')
  if (f.dias && (!a.push || c.agora - a.push > f.dias * 864e5)) out.push('dias')
  if (f.cabe && c.naoCabe && e.itens.some((id) => c.naoCabe!(id))) out.push('cabe')
  if (!f.novos && c.limiteEstrelas && !e.pack && a.estrelas < c.limiteEstrelas) out.push('novos')
  if (f.apoio && !a.apoio) out.push('apoio')
  return out
}

export interface Counts {
  /** Per group and value: how many show up when that value is checked, with all the other filters. */
  f: Record<Facet, Record<string, number>>
  cabe: number
  apoio: number
  /** Hidden new projects that would show up when showing the new ones. */
  novos: number
  dias: Record<number, number>
  estrelas: Record<number, number>
}

export interface FilterResult {
  lista: Entry[]
  contagens: Counts
  /** Search points of each entry in the list (for the sort by relevance). */
  pontos: Map<string, number>
}

const comparator = (order: SortOrder, points: Map<string, number>, c: FilterContext) => {
  const en = c.lang === 'en'
  const name = (e: Entry) => (en ? e.nomeEn : e.nome)
  const size = (e: Entry) => e.atr.tamanhoMb ?? Infinity
  const byStars = (a: Entry, b: Entry) => b.atr.estrelas - a.atr.estrelas
  const table: Record<SortOrder, (a: Entry, b: Entry) => number> = {
    relevancia: (a, b) => (points.get(b.id) ?? 0) - (points.get(a.id) ?? 0) || byStars(a, b),
    estrelas: byStars,
    atualizado: (a, b) => b.atr.push - a.atr.push || byStars(a, b),
    tamanho: (a, b) => size(a) - size(b) || byStars(a, b),
    nome: (a, b) => name(a).localeCompare(name(b), en ? 'en' : 'pt-BR'),
    contrib: (a, b) => b.atr.contribuidores - a.atr.contribuidores || byStars(a, b),
    novos: (a, b) => b.atr.criado - a.atr.criado || byStars(a, b),
  }
  return table[order] || table.relevancia
}

/** Filters, counts each value of each group and sorts. */
export function filterEntries(entries: readonly Entry[], f: Filter, c: FilterContext): FilterResult {
  const contagens: Counts = {
    f: Object.fromEntries(FACETS.map((k) => [k, {}])) as Record<Facet, Record<string, number>>,
    cabe: 0, apoio: 0, novos: 0,
    dias: Object.fromEntries(DAY_STEPS.map((d) => [d, 0])),
    estrelas: Object.fromEntries(STAR_STEPS.map((d) => [d, 0])),
  }
  const pontos = new Map<string, number>()
  const lista: Entry[] = []
  const countValues = (k: Facet, e: Entry) => {
    for (const v of valuesOf(e, k, c)) contagens.f[k][v] = (contagens.f[k][v] || 0) + 1
  }
  const scorer = createScorer(f.q)
  for (const e of entries) {
    const p = scorer(e.busca)
    const failed = failedRules(e, f, c, p)
    if (!failed.length) {
      lista.push(e)
      pontos.set(e.id, p)
    }
    // Count for a value: the entries that only fail (if they fail) in that value's own group.
    const onlyFailure = failed.length === 1 ? failed[0] : failed.length ? null : undefined
    for (const k of FACETS) if (onlyFailure === undefined || onlyFailure === k) countValues(k, e)
    if (onlyFailure === undefined || onlyFailure === 'cabe') if (!c.naoCabe || !e.itens.some((id) => c.naoCabe!(id))) contagens.cabe++
    if ((onlyFailure === undefined || onlyFailure === 'apoio') && e.atr.apoio) contagens.apoio++
    if (onlyFailure === 'novos') contagens.novos++
    if (onlyFailure === undefined || onlyFailure === 'dias') for (const d of DAY_STEPS) if (!d || (e.atr.push && c.agora - e.atr.push <= d * 864e5)) contagens.dias[d]!++
    if (onlyFailure === undefined || onlyFailure === 'estrelas') for (const s of STAR_STEPS) if (e.atr.estrelas >= s && (!f.estrelasMax || e.atr.estrelas <= f.estrelasMax)) contagens.estrelas[s]!++
  }
  lista.sort(comparator(f.ordem, pontos, c))
  return { lista, contagens, pontos }
}

/** How many filters are on (the search and the sort do not count). */
export function activeFilterCount(f: Filter): number {
  const groups = FACETS.reduce((n, k) => n + (f.f[k]?.length || 0), 0)
  return groups + (f.estrelasMin ? 1 : 0) + (f.estrelasMax ? 1 : 0) + (f.contrib ? 1 : 0) + (f.dias ? 1 : 0) + (f.cabe ? 1 : 0) + (f.novos ? 1 : 0) + (f.apoio ? 1 : 0)
}

/** Values of a group that exist in the catalog, in display order. */
export function facetValues(k: Facet, entries: readonly Entry[], cat?: { tipos?: object; categorias?: object; ambientes?: object }): string[] {
  if (k === 'estado') return [...STATUSES]
  const fixed = FIXED_VALUES[k]
  if (fixed) return !entries.some((e) => e.atr[k].includes(UNKNOWN)) ? [...fixed] : [...fixed, UNKNOWN]
  if (k === 'tipo') {
    const kinds = Object.keys(cat?.tipos || {})
    return cat ? [...KIND_ORDER.filter((t) => kinds.includes(t)), ...kinds.filter((t) => !KIND_ORDER.includes(t))] : [...KIND_ORDER]
  }
  if (k === 'cat') return Object.keys(cat?.categorias || {})
  if (k === 'env') return Object.keys(cat?.ambientes || {})
  const tally = new Map<string, number>()
  for (const e of entries) for (const v of e.atr[k]) tally.set(v, (tally.get(v) || 0) + 1)
  // License and language: the most common first, "não informado" at the end.
  return [...tally.entries()].sort((a, b) => (a[0] === UNKNOWN ? 1 : b[0] === UNKNOWN ? -1 : b[1] - a[1] || a[0].localeCompare(b[0]))).map(([v]) => v)
}

// ---------- address (URL) ----------

const URL_KEYS: Record<Facet, string> = {
  tipo: 'tipo', alvo: 'ia', uso: 'uso', cat: 'cat', env: 'onde', so: 'so', gpu: 'placa', licenca: 'lic', seg: 'seg', midia: 'midia', linguagem: 'ling', tamanho: 'tam', rede: 'rede', acesso: 'conta', estado: 'estado',
}
const URL_VALUE = /^[\w.+#?-]{1,40}$/

/** Filter for the URL: only what differs from the default, values separated by commas. */
export function toParams(f: Filter, base?: URLSearchParams): URLSearchParams {
  const p = new URLSearchParams(base)
  for (const k of ['q', 'ordem', 'emin', 'emax', 'contrib', 'dias', 'cabe', 'novos', 'apoio', ...Object.values(URL_KEYS)]) p.delete(k)
  if (f.q.trim()) p.set('q', f.q.trim())
  for (const k of FACETS) if (f.f[k]?.length) p.set(URL_KEYS[k], f.f[k]!.join(','))
  if (f.estrelasMin) p.set('emin', String(f.estrelasMin))
  if (f.estrelasMax) p.set('emax', String(f.estrelasMax))
  if (f.contrib) p.set('contrib', String(f.contrib))
  if (f.dias) p.set('dias', String(f.dias))
  if (f.cabe) p.set('cabe', '1')
  if (f.novos) p.set('novos', '1')
  if (f.apoio) p.set('apoio', '1')
  if (f.ordem !== 'relevancia') p.set('ordem', f.ordem)
  return p
}

/** Filter from a URL: unknown or malformed values are left out. */
export function fromParams(p: URLSearchParams): Filter {
  const f = emptyFilter()
  f.q = (p.get('q') || '').slice(0, 120)
  for (const k of FACETS) {
    const v = p.get(URL_KEYS[k])
    if (!v) continue
    const fixed = FIXED_VALUES[k]
    const vs = uniq(v.split(',').map((x) => x.trim()).filter((x) => URL_VALUE.test(x) && (!fixed || fixed.includes(x) || x === UNKNOWN)))
    if (vs.length) f.f[k] = vs.slice(0, 40)
  }
  const num = (k: string, max: number) => {
    const n = Math.round(Number(p.get(k)))
    return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0
  }
  f.estrelasMin = num('emin', 10_000_000)
  f.estrelasMax = num('emax', 10_000_000)
  f.contrib = num('contrib', 100_000)
  f.dias = num('dias', 3650)
  f.cabe = p.get('cabe') === '1'
  f.novos = p.get('novos') === '1'
  f.apoio = p.get('apoio') === '1'
  const order = p.get('ordem') as SortOrder | null
  if (order && (SORT_ORDERS as readonly string[]).includes(order)) f.ordem = order
  return f
}

/** The URL has some filter (to know whether it rules or the saved filter applies). */
export const hasFilterInUrl = (p: URLSearchParams) => ['q', 'ordem', 'emin', 'emax', 'contrib', 'dias', 'cabe', 'novos', 'apoio', ...Object.values(URL_KEYS)].some((k) => p.has(k))

/** Turns a value in a group on or off. */
export function toggle(f: Filter, k: Facet, v: string): Filter {
  const current = f.f[k] || []
  const next = current.includes(v) ? current.filter((x) => x !== v) : [...current, v]
  const g = { ...f.f }
  if (next.length) g[k] = next
  else delete g[k]
  return { ...f, f: g }
}

/** Needs more free space than the disk has (only when both are known). */
export const notEnoughDisk = (attrs: Pick<Attributes, 'tamanhoMb'>, freeGb: number | null | undefined) =>
  freeGb != null && Number.isFinite(freeGb) && freeGb >= 0 && attrs.tamanhoMb != null && attrs.tamanhoMb / 1024 > freeGb
