// Catalog filters, search and sort: the same rule on the site (Explore and Packs) and in the manager (Discover).
// Each attribute comes from the catalog data. What cannot be known stays "?" (not stated), never made up.
import type { Catalog, CatalogItem, OS, Pack } from './types.ts'
import { noAccents } from './text.ts'

/** Value of an attribute that the catalog does not provide. */
export const DESCONHECIDO = '?'

/** Which AI it works with. */
export const ALVOS = ['claude-code', 'claude-app', 'cursor', 'codex', 'chatgpt', 'outra'] as const
/** What it is for. */
export const USOS = ['codigo', 'web', 'video', 'imagem', 'audio', 'dados', 'jogos', 'local', 'seguranca', 'automacao'] as const
/** GPU that accelerates the item; "cpu" runs without a GPU (slower), "nenhuma" does not need a GPU. */
export const GPUS = ['nvidia', 'amd', 'intel', 'apple', 'cpu', 'nenhuma'] as const
export const SISTEMAS = ['win', 'mac', 'linux'] as const
export const SEGURANCAS = ['ok', 'atencao', 'risco'] as const
export const MIDIAS = ['video', 'video-pt', 'video-en', 'previa'] as const
/** Needs internet or works without it. */
export const REDES = ['online', 'offline'] as const
/** livre: no account at all; claude: only the Claude account; conta: another account; chave: an API key; pago: a paid program. */
export const ACESSOS = ['livre', 'claude', 'conta', 'chave', 'pago'] as const
/** Download size: up to 10 MB, up to 100 MB, up to 1 GB and over 1 GB. */
export const TAMANHOS = ['ate10', 'ate100', 'ate1g', 'mais1g'] as const
export const ESTADOS = ['instalado', 'nao', 'atualizar'] as const
export const ORDENS = ['relevancia', 'estrelas', 'atualizado', 'tamanho', 'nome', 'contrib', 'novos'] as const
/** Updated in the last N days. */
export const PASSOS_DIAS = [0, 7, 30, 90, 180, 365] as const
export const PASSOS_ESTRELAS = [0, 100, 500, 1000, 5000, 10000, 25000, 50000, 100000] as const
export const PASSOS_CONTRIB = [0, 5, 20, 50, 100, 300] as const

export type Ordem = (typeof ORDENS)[number]

/** Value groups (several values in the same group add up; different groups intersect). */
export const FACETAS = ['tipo', 'alvo', 'uso', 'cat', 'env', 'so', 'gpu', 'licenca', 'seg', 'midia', 'linguagem', 'tamanho', 'rede', 'acesso', 'estado'] as const
export type Faceta = (typeof FACETAS)[number]

/** Fixed values of each group. The others (type, category, environment, license, language) come from the catalog. */
export const VALORES_FIXOS: Partial<Record<Faceta, readonly string[]>> = {
  alvo: ALVOS, uso: USOS, so: SISTEMAS, gpu: GPUS, seg: SEGURANCAS, midia: MIDIAS, rede: REDES, acesso: ACESSOS, tamanho: TAMANHOS, estado: ESTADOS,
}

const CAT_USO: Record<string, readonly string[]> = {
  codigo: ['codigo'], mods: ['codigo'], sites: ['web'], design: ['web'], video: ['video'], avatar: ['video'], youtube: ['video'], legenda: ['video'],
  dub: ['video', 'audio'], img: ['imagem'], voz: ['audio'], musica: ['audio'], jogos: ['jogos'], local: ['local'], docs: ['dados'], auto: ['automacao'],
}

const KIND_ORDER = ['plugin', 'mod', 'skill', 'mcp', 'app', 'cli', 'lib']

/** The attributes of an item or pack that the filters use. Lists: an item can have several values. */
export interface Atributos {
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
export interface Entrada {
  id: string
  /** Pack (attributes summed from the items) or item. */
  pack: boolean
  /** Name in Portuguese and in English (sort by name). */
  nome: string
  nomeEn: string
  atr: Atributos
  /** Ids of the items (the item itself or the pack items): installed, fits on the PC. */
  itens: string[]
  busca: CamposBusca
}

export interface CamposBusca {
  nome: string[]
  tags: string[]
  texto: string[]
}

/** Catalog fields beyond the base type: the ones the filters read (all optional). */
type ItemFiltravel = CatalogItem & {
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

const lista = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])
const uniq = (xs: string[]) => [...new Set(xs)]
const data = (iso: unknown) => Date.parse(String(iso || '')) || 0

/** Uses Claude (browser, Code on the web or on the PC): needs the account and internet. */
const usaClaude = (m: CatalogItem) => m.env.some((e) => e === 'chat' || e === 'ccweb' || e === 'ccpc')
const comandos = (m: CatalogItem) => (m.i?.c || []).join(' && ')

/** What the install downloads is the repository itself (clone, plugin marketplace or skills installer). */
function baixaORepositorio(m: CatalogItem): boolean {
  if (m.i?.t === 'repo' || m.i?.t === 'skilldir') return true
  return m.i?.t === 'cmd' && /claude plugin (marketplace add|install)|skills(@latest)? add|git clone/.test(comandos(m))
}

export function faixaTamanho(mb: number | null): string {
  if (mb == null || !Number.isFinite(mb)) return DESCONHECIDO
  return mb <= 10 ? 'ate10' : mb <= 100 ? 'ate100' : mb <= 1024 ? 'ate1g' : 'mais1g'
}

/** Packs of the "reversa" theme (reverse engineering and security) that have the item, when it is in no other one. */
function soEmPacksDeSeguranca(id: string, packs: readonly Pack[]): boolean {
  const com = packs.filter((p) => p.mods.includes(id))
  return com.length > 0 && com.every((p) => p.tema === 'reversa')
}

function gpuDe(m: CatalogItem, byId: Record<string, CatalogItem>, vistos = new Set<string>()): string[] {
  const r = m.req || {}
  if (r.from && byId[r.from] && !vistos.has(r.from)) return gpuDe(byId[r.from]!, byId, vistos.add(m.id))
  if (!m.env.includes('app') || (!r.v && !r.r)) return ['nenhuma']
  const placas = r.gpu === 'nvidia' ? ['nvidia'] : r.gpu === 'nv+apple' ? ['nvidia', 'apple'] : r.gpu === 'any' ? ['nvidia', 'amd', 'intel', 'apple'] : []
  const out = r.cpu ? [...placas, 'cpu'] : placas
  return out.length ? out : [DESCONHECIDO]
}

/** Attributes of an item, only with what the catalog provides. */
export function atributosDoItem(item: CatalogItem, cat: Pick<Catalog, 'pacotes'>, byId: Record<string, CatalogItem> = {}): Atributos {
  const m = item as ItemFiltravel
  const gh = m.gh || ({} as CatalogItem['gh'])
  const claude = usaClaude(m)
  const modelos = !!m.models
  const roda = m.env.includes('app') && (modelos || m.cats.includes('local'))

  const alvo: string[] = []
  if (m.env.includes('ccpc') || m.env.includes('ccweb')) alvo.push('claude-code')
  if (m.env.includes('chat')) alvo.push('claude-app')
  // MCP connector is an open protocol: it works in any agent that accepts MCP. A remote server (https) also in ChatGPT.
  if (m.kind === 'mcp') alvo.push('cursor', 'codex')
  if (m.kind === 'mcp' && /--transport (http|sse) \S+ https:\/\//.test(comandos(m))) alvo.push('chatgpt')
  if (m.env.includes('app')) alvo.push('outra')
  alvo.push(...lista(m.alvos).filter((a) => (ALVOS as readonly string[]).includes(a)))

  const uso = m.cats.flatMap((c) => CAT_USO[c] || [])
  if (modelos) uso.push('local')
  if (soEmPacksDeSeguranca(m.id, cat.pacotes)) uso.push('seguranca')
  uso.push(...lista(m.usos).filter((u) => (USOS as readonly string[]).includes(u)))

  const nivel = m.seg?.revisado?.nivel || m.seg?.nivel
  const midia: string[] = []
  const videos = Array.isArray(m.videos) ? m.videos : []
  if (videos.length) midia.push('video')
  for (const v of videos) if (v.idioma === 'pt' || v.idioma === 'en') midia.push(`video-${v.idioma}`)
  if (m.previa) midia.push('previa')

  // Size: the free space the item asks for (with models), or the repository when it is the only thing downloaded.
  const disco = typeof m.disco === 'number' && m.disco > 0 ? m.disco * 1024 : null
  const repoKb = typeof gh.tamanho === 'number' && gh.tamanho >= 0 ? gh.tamanho : null
  const tamanhoMb = disco ?? (!modelos && repoKb != null && baixaORepositorio(m) ? Math.max(0.01, repoKb / 1024) : null)

  const offline = m.offline === 1 || m.offline === true ? true : m.offline === 0 || m.offline === false ? false : null
  const rede = offline === true ? 'offline' : offline === false || claude ? 'online' : roda ? 'offline' : DESCONHECIDO

  const acessoExplicito = typeof m.acesso === 'string' && (ACESSOS as readonly string[]).includes(m.acesso) ? m.acesso : null
  const acesso = acessoExplicito ?? (claude ? 'claude' : roda ? 'livre' : DESCONHECIDO)

  return {
    tipo: [m.kind],
    alvo: uniq(alvo),
    uso: uniq(uso),
    cat: [...m.cats],
    env: [...m.env],
    so: SISTEMAS.filter((o) => !m.os || m.os[o as OS]),
    gpu: gpuDe(m, byId),
    licenca: [gh.licenca || DESCONHECIDO],
    seg: [nivel || DESCONHECIDO],
    midia,
    linguagem: [typeof gh.linguagem === 'string' && gh.linguagem ? gh.linguagem : DESCONHECIDO],
    tamanho: [faixaTamanho(tamanhoMb)],
    rede: [rede],
    acesso: [acesso],
    estrelas: gh.estrelas || 0,
    contribuidores: gh.contribuidores || 0,
    push: data(gh.push),
    criado: data(gh.criado),
    tamanhoMb,
    apoio: !!gh.apoio,
  }
}

const PIOR_SEG = ['risco', 'atencao', DESCONHECIDO, 'ok']
const PIOR_ACESSO = ['pago', 'chave', 'conta', DESCONHECIDO, 'claude', 'livre']

/**
 * Attributes of a pack from its items: what it has (types, uses, licenses...) adds up; where it runs (system,
 * GPU) is what all items accept; security and access take the worst item; stars add up.
 */
export function atributosDoPack(itens: readonly Atributos[], pack?: { videos?: unknown; previa?: unknown }): Atributos {
  const juntar = (k: keyof Atributos) => uniq(itens.flatMap((a) => a[k] as string[]))
  const todos = (k: 'so') => SISTEMAS.filter((o) => itens.every((a) => a[k].includes(o)))
  const QUALQUER = ['nvidia', 'amd', 'intel', 'apple', 'cpu', 'nenhuma']
  const gpu = itens.length ? QUALQUER.filter((g) => itens.every((a) => a.gpu.includes('nenhuma') || a.gpu.includes(g))) : []
  const pior = (k: 'seg' | 'acesso', ordem: string[]) => {
    const vs = juntar(k)
    return [ordem.find((v) => vs.includes(v)) || DESCONHECIDO]
  }
  const redes = juntar('rede')
  const midia = juntar('midia')
  if (Array.isArray(pack?.videos) && pack.videos.length && !midia.includes('video')) midia.push('video')
  if (pack?.previa && !midia.includes('previa')) midia.push('previa')
  const tamanhos = itens.map((a) => a.tamanhoMb)
  const tamanhoMb = tamanhos.length && tamanhos.every((t) => t != null) ? tamanhos.reduce((n: number, t) => n + (t as number), 0) : null
  return {
    tipo: juntar('tipo'),
    alvo: juntar('alvo'),
    uso: juntar('uso'),
    cat: juntar('cat'),
    env: juntar('env'),
    so: todos('so'),
    gpu: gpu.includes('nenhuma') ? gpu : gpu.length ? gpu : [DESCONHECIDO],
    licenca: juntar('licenca'),
    seg: pior('seg', PIOR_SEG),
    midia,
    linguagem: juntar('linguagem'),
    tamanho: [faixaTamanho(tamanhoMb)],
    rede: [redes.includes('online') ? 'online' : redes.length && redes.every((r) => r === 'offline') ? 'offline' : DESCONHECIDO],
    acesso: pior('acesso', PIOR_ACESSO),
    estrelas: itens.reduce((n, a) => n + a.estrelas, 0),
    contribuidores: itens.reduce((n, a) => n + a.contribuidores, 0),
    push: Math.max(0, ...itens.map((a) => a.push)),
    criado: Math.max(0, ...itens.map((a) => a.criado)),
    tamanhoMb,
    apoio: itens.some((a) => a.apoio),
  }
}

// ---------- typo-tolerant search ----------

const palavras = (...textos: unknown[]): string[] =>
  uniq(
    textos
      .flat(2)
      .map((t) => noAccents(t).toLowerCase())
      .join(' ')
      .split(/[^a-z0-9+#]+/)
      .filter(Boolean),
  )

/** Edit distance (with swap of two adjacent letters), stopping early above the limit. */
export function distancia(a: string, b: string, limite = 2): number {
  if (Math.abs(a.length - b.length) > limite) return limite + 1
  const d: number[][] = []
  for (let i = 0; i <= a.length; i++) d.push(new Array<number>(b.length + 1).fill(0))
  for (let i = 0; i <= a.length; i++) d[i]![0] = i
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++) {
    let menor = Infinity
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + custo)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1)
      d[i]![j] = v
      if (v < menor) menor = v
    }
    if (menor > limite) return limite + 1
  }
  return d[a.length]![b.length]!
}

/** How much a search word matches a word of the text (0 = no match). */
function casa(termo: string, palavra: string): number {
  if (palavra === termo) return 1
  if (palavra.startsWith(termo)) return termo.length >= 2 ? 0.9 : 0.5
  if (termo.length >= 3 && palavra.includes(termo)) return 0.7
  if (termo.length < 4) return 0
  const limite = termo.length >= 8 ? 2 : 1
  // Typo in the whole word or in its beginning (someone still typing).
  if (distancia(termo, palavra, limite) <= limite) return 0.6
  if (palavra.length > termo.length && distancia(termo, palavra.slice(0, termo.length), limite) <= limite) return 0.5
  return 0
}

const PESOS: [keyof CamposBusca, number][] = [['nome', 3], ['tags', 2], ['texto', 1]]

/**
 * Scorer for a search: compares each typed word only once with each known word (the vocabulary of
 * all entries) and then only looks up the table. So the search with typos stays fast on every key press.
 */
export function criarPontuador(q: string): (busca: CamposBusca) => number {
  const termos = palavras(q)
  if (!termos.length) return () => 1
  const tabelas = termos.map(() => new Map<string, number>())
  const nota = (i: number, p: string) => {
    const t = tabelas[i]!
    let v = t.get(p)
    if (v === undefined) t.set(p, (v = casa(termos[i]!, p)))
    return v
  }
  return (busca) => {
    let total = 0
    for (let i = 0; i < termos.length; i++) {
      let melhor = 0
      for (const [campo, peso] of PESOS) for (const p of busca[campo]) {
        const v = nota(i, p) * peso
        if (v > melhor) melhor = v
      }
      if (!melhor) return 0
      total += melhor
    }
    return total
  }
}

/** Search points: each word needs to match in some field (name counts more). 0 = does not pass. */
export const pontuar = (busca: CamposBusca, q: string): number => criarPontuador(q)(busca)

type Rotulos = Partial<Record<'categorias' | 'tipos' | 'temas', Record<string, string>>>
const rotulosDe = (cat: Catalog, en: Rotulos) => (grupo: keyof Rotulos, id: string) => [String((cat[grupo] as Record<string, string> | undefined)?.[id] || ''), String(en[grupo]?.[id] || '')]

/** Catalog items ready to filter. */
export function entradasDeItens(cat: Catalog): Entrada[] {
  const byId = Object.fromEntries(cat.itens.map((m) => [m.id, m]))
  const en = ((cat as { en?: Rotulos }).en || {}) as Rotulos
  const rot = rotulosDe(cat, en)
  return cat.itens.map((item) => {
    const m = item as ItemFiltravel
    const atr = atributosDoItem(item, cat, byId)
    const e = (m.en || {}) as Record<string, unknown>
    return {
      id: m.id,
      pack: false,
      nome: m.name,
      nomeEn: typeof e.name === 'string' && e.name ? e.name : m.name,
      atr,
      itens: [m.id],
      busca: {
        nome: palavras(m.name, e.name, m.id, m.repo.split('/')),
        tags: palavras(m.cats.map((c) => rot('categorias', c)), rot('tipos', m.kind), m.kind, atr.uso, atr.linguagem.filter((l) => l !== DESCONHECIDO)),
        texto: palavras(m.sub, m.what, e.sub, e.what, lista(m.poderes), lista(e.poderes)),
      },
    }
  })
}

/** Catalog packs ready to filter, with the attributes summed from the items. */
export function entradasDePacks(cat: Catalog, itens: readonly Entrada[] = entradasDeItens(cat)): Entrada[] {
  const porId = new Map(itens.map((x) => [x.id, x]))
  const en = ((cat as { en?: Rotulos }).en || {}) as Rotulos
  const rot = rotulosDe(cat, en)
  return cat.pacotes.map((p) => {
    const dentro = p.mods.flatMap((id) => porId.get(id) ?? [])
    const e = ((p as { en?: Record<string, unknown> }).en || {}) as Record<string, unknown>
    const x = p as Pack & { goal?: string; pitch?: string; videos?: unknown; previa?: unknown }
    return {
      id: p.id,
      pack: true,
      nome: p.name,
      nomeEn: typeof e.name === 'string' && e.name ? e.name : p.name,
      atr: atributosDoPack(dentro.map((d) => d.atr), x),
      itens: dentro.map((d) => d.id),
      busca: {
        nome: palavras(p.name, e.name, p.id),
        tags: palavras(rot('temas', String(p.tema || '')), dentro.map((d) => d.busca.nome), dentro.flatMap((d) => d.busca.tags)),
        texto: palavras(x.goal, x.pitch, e.goal, e.pitch),
      },
    }
  })
}

// ---------- filter ----------

export interface Filtro {
  q: string
  /** Per group, the chosen values (they add up within the group). */
  f: Partial<Record<Faceta, string[]>>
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
  ordem: Ordem
}

export const filtroVazio = (): Filtro => ({ q: '', f: {}, estrelasMin: 0, estrelasMax: 0, contrib: 0, dias: 0, cabe: false, novos: false, apoio: false, ordem: 'relevancia' })

export interface ContextoFiltro {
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

type Regra = Faceta | 'q' | 'estrelas' | 'contrib' | 'dias' | 'cabe' | 'novos' | 'apoio'

/** Status of an entry: instalado (all items), atualizar (some has an update) or nao. */
function estadoDe(e: Entrada, c: ContextoFiltro): string[] {
  if (!c.estado) return []
  const st = e.itens.map((id) => c.estado!(id))
  if (st.some((s) => s === 'atualizar')) return ['atualizar', 'instalado']
  return st.length && st.every((s) => s) ? ['instalado'] : ['nao']
}

const valoresDe = (e: Entrada, k: Faceta, c: ContextoFiltro): string[] => (k === 'estado' ? estadoDe(e, c) : e.atr[k])

/** Rules the entry does not meet (empty = passes). */
function falhas(e: Entrada, f: Filtro, c: ContextoFiltro, pontos: number): Regra[] {
  const out: Regra[] = []
  const a = e.atr
  if (f.q.trim() && !pontos) out.push('q')
  for (const k of FACETAS) {
    const quer = f.f[k]
    if (quer?.length && !valoresDe(e, k, c).some((v) => quer.includes(v))) out.push(k)
  }
  if ((f.estrelasMin && a.estrelas < f.estrelasMin) || (f.estrelasMax && a.estrelas > f.estrelasMax)) out.push('estrelas')
  if (f.contrib && a.contribuidores < f.contrib) out.push('contrib')
  if (f.dias && (!a.push || c.agora - a.push > f.dias * 864e5)) out.push('dias')
  if (f.cabe && c.naoCabe && e.itens.some((id) => c.naoCabe!(id))) out.push('cabe')
  if (!f.novos && c.limiteEstrelas && !e.pack && a.estrelas < c.limiteEstrelas) out.push('novos')
  if (f.apoio && !a.apoio) out.push('apoio')
  return out
}

export interface Contagens {
  /** Per group and value: how many show up when that value is checked, with all the other filters. */
  f: Record<Faceta, Record<string, number>>
  cabe: number
  apoio: number
  /** Hidden new projects that would show up when showing the new ones. */
  novos: number
  dias: Record<number, number>
  estrelas: Record<number, number>
}

export interface Resultado {
  lista: Entrada[]
  contagens: Contagens
  /** Search points of each entry in the list (for the sort by relevance). */
  pontos: Map<string, number>
}

const comparar = (ordem: Ordem, pontos: Map<string, number>, c: ContextoFiltro) => {
  const en = c.lang === 'en'
  const nome = (e: Entrada) => (en ? e.nomeEn : e.nome)
  const tamanho = (e: Entrada) => e.atr.tamanhoMb ?? Infinity
  const porEstrelas = (a: Entrada, b: Entrada) => b.atr.estrelas - a.atr.estrelas
  const tabela: Record<Ordem, (a: Entrada, b: Entrada) => number> = {
    relevancia: (a, b) => (pontos.get(b.id) ?? 0) - (pontos.get(a.id) ?? 0) || porEstrelas(a, b),
    estrelas: porEstrelas,
    atualizado: (a, b) => b.atr.push - a.atr.push || porEstrelas(a, b),
    tamanho: (a, b) => tamanho(a) - tamanho(b) || porEstrelas(a, b),
    nome: (a, b) => nome(a).localeCompare(nome(b), en ? 'en' : 'pt-BR'),
    contrib: (a, b) => b.atr.contribuidores - a.atr.contribuidores || porEstrelas(a, b),
    novos: (a, b) => b.atr.criado - a.atr.criado || porEstrelas(a, b),
  }
  return tabela[ordem] || tabela.relevancia
}

/** Filters, counts each value of each group and sorts. */
export function filtrar(entradas: readonly Entrada[], f: Filtro, c: ContextoFiltro): Resultado {
  const contagens: Contagens = {
    f: Object.fromEntries(FACETAS.map((k) => [k, {}])) as Record<Faceta, Record<string, number>>,
    cabe: 0, apoio: 0, novos: 0,
    dias: Object.fromEntries(PASSOS_DIAS.map((d) => [d, 0])),
    estrelas: Object.fromEntries(PASSOS_ESTRELAS.map((d) => [d, 0])),
  }
  const pontos = new Map<string, number>()
  const lista: Entrada[] = []
  const somar = (k: Faceta, e: Entrada) => {
    for (const v of valoresDe(e, k, c)) contagens.f[k][v] = (contagens.f[k][v] || 0) + 1
  }
  const pontuador = criarPontuador(f.q)
  for (const e of entradas) {
    const p = pontuador(e.busca)
    const fs = falhas(e, f, c, p)
    if (!fs.length) {
      lista.push(e)
      pontos.set(e.id, p)
    }
    // Count for a value: the entries that only fail (if they fail) in that value's own group.
    const so = fs.length === 1 ? fs[0] : fs.length ? null : undefined
    for (const k of FACETAS) if (so === undefined || so === k) somar(k, e)
    if (so === undefined || so === 'cabe') if (!c.naoCabe || !e.itens.some((id) => c.naoCabe!(id))) contagens.cabe++
    if ((so === undefined || so === 'apoio') && e.atr.apoio) contagens.apoio++
    if (so === 'novos') contagens.novos++
    if (so === undefined || so === 'dias') for (const d of PASSOS_DIAS) if (!d || (e.atr.push && c.agora - e.atr.push <= d * 864e5)) contagens.dias[d]!++
    if (so === undefined || so === 'estrelas') for (const s of PASSOS_ESTRELAS) if (e.atr.estrelas >= s && (!f.estrelasMax || e.atr.estrelas <= f.estrelasMax)) contagens.estrelas[s]!++
  }
  lista.sort(comparar(f.ordem, pontos, c))
  return { lista, contagens, pontos }
}

/** How many filters are on (the search and the sort do not count). */
export function filtrosAtivos(f: Filtro): number {
  const grupos = FACETAS.reduce((n, k) => n + (f.f[k]?.length || 0), 0)
  return grupos + (f.estrelasMin ? 1 : 0) + (f.estrelasMax ? 1 : 0) + (f.contrib ? 1 : 0) + (f.dias ? 1 : 0) + (f.cabe ? 1 : 0) + (f.novos ? 1 : 0) + (f.apoio ? 1 : 0)
}

/** Values of a group that exist in the catalog, in display order. */
export function valoresDaFaceta(k: Faceta, entradas: readonly Entrada[], cat?: { tipos?: object; categorias?: object; ambientes?: object }): string[] {
  if (k === 'estado') return [...ESTADOS]
  const fixos = VALORES_FIXOS[k]
  if (fixos) return !entradas.some((e) => e.atr[k].includes(DESCONHECIDO)) ? [...fixos] : [...fixos, DESCONHECIDO]
  if (k === 'tipo') {
    const tipos = Object.keys(cat?.tipos || {})
    return cat ? [...KIND_ORDER.filter((t) => tipos.includes(t)), ...tipos.filter((t) => !KIND_ORDER.includes(t))] : [...KIND_ORDER]
  }
  if (k === 'cat') return Object.keys(cat?.categorias || {})
  if (k === 'env') return Object.keys(cat?.ambientes || {})
  const conta = new Map<string, number>()
  for (const e of entradas) for (const v of e.atr[k]) conta.set(v, (conta.get(v) || 0) + 1)
  // License and language: the most common first, "não informado" at the end.
  return [...conta.entries()].sort((a, b) => (a[0] === DESCONHECIDO ? 1 : b[0] === DESCONHECIDO ? -1 : b[1] - a[1] || a[0].localeCompare(b[0]))).map(([v]) => v)
}

// ---------- address (URL) ----------

const CHAVE_URL: Record<Faceta, string> = {
  tipo: 'tipo', alvo: 'ia', uso: 'uso', cat: 'cat', env: 'onde', so: 'so', gpu: 'placa', licenca: 'lic', seg: 'seg', midia: 'midia', linguagem: 'ling', tamanho: 'tam', rede: 'rede', acesso: 'conta', estado: 'estado',
}
const VALOR_URL = /^[\w.+#?-]{1,40}$/

/** Filter for the URL: only what differs from the default, values separated by commas. */
export function paraParams(f: Filtro, base?: URLSearchParams): URLSearchParams {
  const p = new URLSearchParams(base)
  for (const k of ['q', 'ordem', 'emin', 'emax', 'contrib', 'dias', 'cabe', 'novos', 'apoio', ...Object.values(CHAVE_URL)]) p.delete(k)
  if (f.q.trim()) p.set('q', f.q.trim())
  for (const k of FACETAS) if (f.f[k]?.length) p.set(CHAVE_URL[k], f.f[k]!.join(','))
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
export function deParams(p: URLSearchParams): Filtro {
  const f = filtroVazio()
  f.q = (p.get('q') || '').slice(0, 120)
  for (const k of FACETAS) {
    const v = p.get(CHAVE_URL[k])
    if (!v) continue
    const fixos = VALORES_FIXOS[k]
    const vs = uniq(v.split(',').map((x) => x.trim()).filter((x) => VALOR_URL.test(x) && (!fixos || fixos.includes(x) || x === DESCONHECIDO)))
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
  const ordem = p.get('ordem') as Ordem | null
  if (ordem && (ORDENS as readonly string[]).includes(ordem)) f.ordem = ordem
  return f
}

/** The URL has some filter (to know whether it rules or the saved filter applies). */
export const temFiltroNaUrl = (p: URLSearchParams) => ['q', 'ordem', 'emin', 'emax', 'contrib', 'dias', 'cabe', 'novos', 'apoio', ...Object.values(CHAVE_URL)].some((k) => p.has(k))

/** Turns a value in a group on or off. */
export function alternar(f: Filtro, k: Faceta, v: string): Filtro {
  const atual = f.f[k] || []
  const novo = atual.includes(v) ? atual.filter((x) => x !== v) : [...atual, v]
  const g = { ...f.f }
  if (novo.length) g[k] = novo
  else delete g[k]
  return { ...f, f: g }
}

/** Needs more free space than the disk has (only when both are known). */
export const faltaDisco = (atr: Pick<Atributos, 'tamanhoMb'>, livreGb: number | null | undefined) =>
  livreGb != null && Number.isFinite(livreGb) && livreGb >= 0 && atr.tamanhoMb != null && atr.tamanhoMb / 1024 > livreGb
