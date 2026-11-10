// Filtros, busca e ordem do catálogo: a mesma regra no site (Explorar e Packs) e no gerenciador (Descobrir).
// Cada atributo sai dos dados do catálogo. O que não dá para saber fica "?" (não informado), nunca inventado.
import type { Catalog, CatalogItem, OS, Pack } from './types.ts'
import { noAccents } from './text.ts'

/** Valor de um atributo que o catálogo não informa. */
export const DESCONHECIDO = '?'

/** Com qual IA funciona. */
export const ALVOS = ['claude-code', 'claude-app', 'cursor', 'codex', 'chatgpt', 'outra'] as const
/** Para que serve. */
export const USOS = ['codigo', 'web', 'video', 'imagem', 'audio', 'dados', 'jogos', 'local', 'seguranca', 'automacao'] as const
/** Placa de vídeo que acelera o item; "cpu" roda sem placa (mais devagar), "nenhuma" não precisa de placa. */
export const GPUS = ['nvidia', 'amd', 'intel', 'apple', 'cpu', 'nenhuma'] as const
export const SISTEMAS = ['win', 'mac', 'linux'] as const
export const SEGURANCAS = ['ok', 'atencao', 'risco'] as const
export const MIDIAS = ['video', 'video-pt', 'video-en', 'previa'] as const
/** Precisa de internet ou funciona sem. */
export const REDES = ['online', 'offline'] as const
/** livre: sem conta nenhuma; claude: só a conta do Claude; conta: outra conta; chave: uma chave de API; pago: um programa pago. */
export const ACESSOS = ['livre', 'claude', 'conta', 'chave', 'pago'] as const
/** Tamanho para baixar: até 10 MB, até 100 MB, até 1 GB e mais de 1 GB. */
export const TAMANHOS = ['ate10', 'ate100', 'ate1g', 'mais1g'] as const
export const ESTADOS = ['instalado', 'nao', 'atualizar'] as const
export const ORDENS = ['relevancia', 'estrelas', 'atualizado', 'tamanho', 'nome', 'contrib', 'novos'] as const
/** Atualizado nos últimos N dias. */
export const PASSOS_DIAS = [0, 7, 30, 90, 180, 365] as const
export const PASSOS_ESTRELAS = [0, 100, 500, 1000, 5000, 10000, 25000, 50000, 100000] as const
export const PASSOS_CONTRIB = [0, 5, 20, 50, 100, 300] as const

export type Ordem = (typeof ORDENS)[number]

/** Grupos de valores (vários valores do mesmo grupo somam; grupos diferentes se cruzam). */
export const FACETAS = ['tipo', 'alvo', 'uso', 'cat', 'env', 'so', 'gpu', 'licenca', 'seg', 'midia', 'linguagem', 'tamanho', 'rede', 'acesso', 'estado'] as const
export type Faceta = (typeof FACETAS)[number]

/** Valores fixos de cada grupo. Os outros (tipo, categoria, ambiente, licença, linguagem) vêm do catálogo. */
export const VALORES_FIXOS: Partial<Record<Faceta, readonly string[]>> = {
  alvo: ALVOS, uso: USOS, so: SISTEMAS, gpu: GPUS, seg: SEGURANCAS, midia: MIDIAS, rede: REDES, acesso: ACESSOS, tamanho: TAMANHOS, estado: ESTADOS,
}

const CAT_USO: Record<string, readonly string[]> = {
  codigo: ['codigo'], mods: ['codigo'], sites: ['web'], design: ['web'], video: ['video'], avatar: ['video'], youtube: ['video'], legenda: ['video'],
  dub: ['video', 'audio'], img: ['imagem'], voz: ['audio'], musica: ['audio'], jogos: ['jogos'], local: ['local'], docs: ['dados'], auto: ['automacao'],
}

const KIND_ORDER = ['plugin', 'mod', 'skill', 'mcp', 'app', 'cli', 'lib']

/** Os atributos de um item ou pack que os filtros usam. Listas: um item pode ter vários valores. */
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
  /** Último push (ms), 0 se não informado. */
  push: number
  /** Criação do repositório (ms), 0 se não informado. */
  criado: number
  /** Megabytes para baixar e instalar, ou null se não dá para saber. */
  tamanhoMb: number | null
  apoio: boolean
}

/** Um item ou pack pronto para filtrar: atributos e as palavras da busca. */
export interface Entrada {
  id: string
  /** Pack (atributos somados dos itens) ou item. */
  pack: boolean
  /** Nome em português e em inglês (ordem por nome). */
  nome: string
  nomeEn: string
  atr: Atributos
  /** Ids dos itens (o próprio item ou os itens do pack): instalado, cabe no PC. */
  itens: string[]
  busca: CamposBusca
}

export interface CamposBusca {
  nome: string[]
  tags: string[]
  texto: string[]
}

/** Campos do catálogo além do tipo base: os que os filtros leem (todos opcionais). */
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

/** Usa o Claude (navegador, Code na web ou no PC): precisa da conta e de internet. */
const usaClaude = (m: CatalogItem) => m.env.some((e) => e === 'chat' || e === 'ccweb' || e === 'ccpc')
const comandos = (m: CatalogItem) => (m.i?.c || []).join(' && ')

/** O que a instalação baixa é o próprio repositório (clone, marketplace de plugins ou instalador de skills). */
function baixaORepositorio(m: CatalogItem): boolean {
  if (m.i?.t === 'repo' || m.i?.t === 'skilldir') return true
  return m.i?.t === 'cmd' && /claude plugin (marketplace add|install)|skills(@latest)? add|git clone/.test(comandos(m))
}

export function faixaTamanho(mb: number | null): string {
  if (mb == null || !Number.isFinite(mb)) return DESCONHECIDO
  return mb <= 10 ? 'ate10' : mb <= 100 ? 'ate100' : mb <= 1024 ? 'ate1g' : 'mais1g'
}

/** Packs do tema "reversa" (engenharia reversa e segurança) que têm o item, quando ele não está em nenhum outro. */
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

/** Atributos de um item, só com o que o catálogo informa. */
export function atributosDoItem(item: CatalogItem, cat: Pick<Catalog, 'pacotes'>, byId: Record<string, CatalogItem> = {}): Atributos {
  const m = item as ItemFiltravel
  const gh = m.gh || ({} as CatalogItem['gh'])
  const claude = usaClaude(m)
  const modelos = !!m.models
  const roda = m.env.includes('app') && (modelos || m.cats.includes('local'))

  const alvo: string[] = []
  if (m.env.includes('ccpc') || m.env.includes('ccweb')) alvo.push('claude-code')
  if (m.env.includes('chat')) alvo.push('claude-app')
  // Conector MCP é um protocolo aberto: funciona em qualquer agente que aceita MCP. Servidor remoto (https) também no ChatGPT.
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

  // Tamanho: o espaço livre que o item pede (com modelos), ou o repositório quando é só ele que se baixa.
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
 * Atributos de um pack a partir dos itens: o que ele tem (tipos, usos, licenças...) soma; onde ele roda (sistema,
 * placa) é o que todos os itens aceitam; segurança e acesso ficam com o pior item; estrelas somam.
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

// ---------- busca tolerante a erro de digitação ----------

const palavras = (...textos: unknown[]): string[] =>
  uniq(
    textos
      .flat(2)
      .map((t) => noAccents(t).toLowerCase())
      .join(' ')
      .split(/[^a-z0-9+#]+/)
      .filter(Boolean),
  )

/** Distância de edição (com troca de duas letras vizinhas), parando cedo acima do limite. */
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

/** Quanto uma palavra da busca casa com uma palavra do texto (0 = não casa). */
function casa(termo: string, palavra: string): number {
  if (palavra === termo) return 1
  if (palavra.startsWith(termo)) return termo.length >= 2 ? 0.9 : 0.5
  if (termo.length >= 3 && palavra.includes(termo)) return 0.7
  if (termo.length < 4) return 0
  const limite = termo.length >= 8 ? 2 : 1
  // Erro de digitação na palavra inteira ou no começo dela (quem ainda está digitando).
  if (distancia(termo, palavra, limite) <= limite) return 0.6
  if (palavra.length > termo.length && distancia(termo, palavra.slice(0, termo.length), limite) <= limite) return 0.5
  return 0
}

const PESOS: [keyof CamposBusca, number][] = [['nome', 3], ['tags', 2], ['texto', 1]]

/**
 * Pontuador de uma busca: compara cada palavra digitada uma vez só com cada palavra conhecida (o vocabulário de
 * todas as entradas) e depois só consulta a tabela. Assim a busca com erro de digitação continua rápida a cada tecla.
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

/** Pontos da busca: cada palavra precisa casar em algum campo (nome vale mais). 0 = não passa. */
export const pontuar = (busca: CamposBusca, q: string): number => criarPontuador(q)(busca)

type Rotulos = Partial<Record<'categorias' | 'tipos' | 'temas', Record<string, string>>>
const rotulosDe = (cat: Catalog, en: Rotulos) => (grupo: keyof Rotulos, id: string) => [String((cat[grupo] as Record<string, string> | undefined)?.[id] || ''), String(en[grupo]?.[id] || '')]

/** Itens do catálogo prontos para filtrar. */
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

/** Packs do catálogo prontos para filtrar, com os atributos somados dos itens. */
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

// ---------- filtro ----------

export interface Filtro {
  q: string
  /** Por grupo, os valores escolhidos (somam dentro do grupo). */
  f: Partial<Record<Faceta, string[]>>
  /** Estrelas: mínimo e máximo (0 = sem limite). */
  estrelasMin: number
  estrelasMax: number
  contrib: number
  /** Atualizado nos últimos N dias (0 = qualquer data). */
  dias: number
  /** Só o que roda neste PC (memória, placa e disco). */
  cabe: boolean
  /** Mostra também os projetos novos (abaixo do limite de estrelas). */
  novos: boolean
  /** Só projetos que aceitam apoio. */
  apoio: boolean
  ordem: Ordem
}

export const filtroVazio = (): Filtro => ({ q: '', f: {}, estrelasMin: 0, estrelasMax: 0, contrib: 0, dias: 0, cabe: false, novos: false, apoio: false, ordem: 'relevancia' })

export interface ContextoFiltro {
  agora: number
  /** Projetos com menos estrelas ficam escondidos até ligar "novos". 0 = mostra todos. */
  limiteEstrelas?: number
  /** O item não roda neste PC (memória, placa ou disco). Sem PC informado, nada sai. */
  naoCabe?: (id: string) => boolean
  /** Situação no computador: instalado, com atualização, ou null (não instalado). */
  estado?: (id: string) => 'instalado' | 'atualizar' | null
  /** Ordem por nome no idioma da página. */
  lang?: 'pt' | 'en'
}

type Regra = Faceta | 'q' | 'estrelas' | 'contrib' | 'dias' | 'cabe' | 'novos' | 'apoio'

/** Situação de uma entrada: instalado (todos os itens), atualizar (algum tem atualização) ou nao. */
function estadoDe(e: Entrada, c: ContextoFiltro): string[] {
  if (!c.estado) return []
  const st = e.itens.map((id) => c.estado!(id))
  if (st.some((s) => s === 'atualizar')) return ['atualizar', 'instalado']
  return st.length && st.every((s) => s) ? ['instalado'] : ['nao']
}

const valoresDe = (e: Entrada, k: Faceta, c: ContextoFiltro): string[] => (k === 'estado' ? estadoDe(e, c) : e.atr[k])

/** Regras que a entrada não cumpre (vazia = passa). */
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
  /** Por grupo e valor: quantos aparecem ao marcar esse valor, com todos os outros filtros. */
  f: Record<Faceta, Record<string, number>>
  cabe: number
  apoio: number
  /** Projetos novos escondidos que apareceriam ao mostrar os novos. */
  novos: number
  dias: Record<number, number>
  estrelas: Record<number, number>
}

export interface Resultado {
  lista: Entrada[]
  contagens: Contagens
  /** Pontos da busca de cada entrada da lista (para a ordem por relevância). */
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

/** Filtra, conta cada valor de cada grupo e ordena. */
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
    // Conta de um valor: as entradas que só falham (se falharem) no próprio grupo.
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

/** Quantos filtros estão ligados (a busca e a ordem não contam). */
export function filtrosAtivos(f: Filtro): number {
  const grupos = FACETAS.reduce((n, k) => n + (f.f[k]?.length || 0), 0)
  return grupos + (f.estrelasMin ? 1 : 0) + (f.estrelasMax ? 1 : 0) + (f.contrib ? 1 : 0) + (f.dias ? 1 : 0) + (f.cabe ? 1 : 0) + (f.novos ? 1 : 0) + (f.apoio ? 1 : 0)
}

/** Valores de um grupo que existem no catálogo, na ordem de exibição. */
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
  // Licença e linguagem: as mais comuns primeiro, "não informado" no fim.
  return [...conta.entries()].sort((a, b) => (a[0] === DESCONHECIDO ? 1 : b[0] === DESCONHECIDO ? -1 : b[1] - a[1] || a[0].localeCompare(b[0]))).map(([v]) => v)
}

// ---------- endereço (URL) ----------

const CHAVE_URL: Record<Faceta, string> = {
  tipo: 'tipo', alvo: 'ia', uso: 'uso', cat: 'cat', env: 'onde', so: 'so', gpu: 'placa', licenca: 'lic', seg: 'seg', midia: 'midia', linguagem: 'ling', tamanho: 'tam', rede: 'rede', acesso: 'conta', estado: 'estado',
}
const VALOR_URL = /^[\w.+#?-]{1,40}$/

/** Filtro para a URL: só o que difere do padrão, valores separados por vírgula. */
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

/** Filtro de uma URL: valores desconhecidos ou fora do formato ficam de fora. */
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

/** A URL tem algum filtro (para saber se ela manda ou se vale o filtro salvo). */
export const temFiltroNaUrl = (p: URLSearchParams) => ['q', 'ordem', 'emin', 'emax', 'contrib', 'dias', 'cabe', 'novos', 'apoio', ...Object.values(CHAVE_URL)].some((k) => p.has(k))

/** Liga ou desliga um valor num grupo. */
export function alternar(f: Filtro, k: Faceta, v: string): Filtro {
  const atual = f.f[k] || []
  const novo = atual.includes(v) ? atual.filter((x) => x !== v) : [...atual, v]
  const g = { ...f.f }
  if (novo.length) g[k] = novo
  else delete g[k]
  return { ...f, f: g }
}

/** Precisa de mais espaço livre do que o disco tem (só quando os dois são conhecidos). */
export const faltaDisco = (atr: Pick<Atributos, 'tamanhoMb'>, livreGb: number | null | undefined) =>
  livreGb != null && Number.isFinite(livreGb) && livreGb >= 0 && atr.tamanhoMb != null && atr.tamanhoMb / 1024 > livreGb
