// Catálogo: validação, campos padrão, índice e ajudantes de busca. Roda no navegador e no Node.
import { criarPontuador } from './filtros.ts'
import { norm } from './text.ts'
import type { AdvancedFields, Ambiente, Catalog, CatalogIndex, CatalogItem, InstallSpec, InstallType, Pack } from './types.ts'

export const SUPPORTED_VERSION = 1
export const INSTALL_TYPES: readonly InstallType[] = ['cmd', 'one', 'open', 'info', 'pip', 'repo', 'skilldir']
export const ENV_ORDER = ['chat', 'ccweb', 'ccpc', 'app'] as const
const CLAUDE_ENVS = ['chat', 'ccweb', 'ccpc']
const DIA_MS = 24 * 60 * 60 * 1000
export const MAX_CATALOG_BYTES = 5 * 1024 * 1024

export const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const DIR_RE = /^[A-Za-z0-9._-]+$/

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')
const optStr = (v: unknown) => v == null || typeof v === 'string'
const safeDir = (d: unknown) => typeof d === 'string' && DIR_RE.test(d) && d !== '.' && d !== '..'
const isUrl = (v: unknown, protocols: string[]) => {
  try {
    return protocols.includes(new URL(String(v)).protocol)
  } catch {
    return false
  }
}

/** Origem (esquema + domínio) de um endereço https; null se não for https. */
const httpsOrigin = (site: unknown): string | null => {
  try {
    const u = new URL(String(site))
    return u.protocol === 'https:' ? u.origin : null
  } catch {
    return null
  }
}

function checkInstall(i: unknown): string {
  if (!isObj(i)) return 'falta o jeito de instalar ("i")'
  if (!INSTALL_TYPES.includes(i.t as InstallType)) return `jeito de instalar desconhecido ("${String(i.t)}")`
  switch (i.t) {
    case 'cmd':
      return Array.isArray(i.c) && i.c.length && i.c.every((x) => typeof x === 'string' && x.trim()) ? '' : 'comandos inválidos'
    case 'one':
      return optStr(i.win) && optStr(i.mac) ? '' : 'comandos inválidos'
    case 'open':
      return [i.win, i.mac].every((u) => !u || isUrl(u, ['https:', 'http:'])) && optStr(i.msg) ? '' : 'endereço inválido'
    case 'info':
      return typeof i.msg === 'string' && i.msg.trim() ? '' : 'falta a mensagem'
    case 'pip':
      return safeDir(i.dir) && typeof i.pkgs === 'string' && i.pkgs.trim() ? '' : 'pasta ou pacotes inválidos'
    case 'repo':
      return isUrl(i.url, ['https:']) && safeDir(i.dir) && (i.all == null || isStrArr(i.all)) ? '' : 'repositório ou pasta inválidos'
    case 'skilldir':
      return isUrl(i.url, ['https:']) && safeDir(i.dir) ? '' : 'repositório ou pasta inválidos'
    default:
      return ''
  }
}

/** Confere o formato do catálogo. Devolve a lista de problemas (vazia = tudo certo). */
/** `checarFuturo`: recusa data de atualização no futuro (use só em catálogo baixado ou em cache, nunca no que vem junto). */
export function validateCatalog(cat: unknown, { checarFuturo = false }: { checarFuturo?: boolean } = {}): string[] {
  const e: string[] = []
  if (!isObj(cat)) return ['o arquivo não é um objeto JSON']
  if (typeof cat.versao !== 'number') e.push('falta o campo "versao"')
  else if (cat.versao > SUPPORTED_VERSION) e.push(`o catálogo é da versão ${cat.versao} e este programa entende até a ${SUPPORTED_VERSION}. Atualize o specialist-agent.`)
  for (const k of ['categorias', 'tipos', 'ambientes', 'prerequisitos']) if (!isObj(cat[k])) e.push(`falta o campo "${k}"`)
  if (cat.limiteEstrelas != null && typeof cat.limiteEstrelas !== 'number') e.push('"limiteEstrelas" precisa ser um número')
  if (cat.site != null && !isUrl(cat.site, ['https:'])) e.push('"site" precisa ser um endereço https')
  if (cat.atualizadoEm != null) {
    const t = typeof cat.atualizadoEm === 'string' ? Date.parse(cat.atualizadoEm) : NaN
    if (Number.isNaN(t)) e.push('"atualizadoEm" não é uma data válida')
    else if (checarFuturo && t > Date.now() + DIA_MS) e.push('"atualizadoEm" está no futuro')
  }
  if (!Array.isArray(cat.itens) || !cat.itens.length) e.push('falta a lista "itens"')
  if (!Array.isArray(cat.pacotes)) e.push('falta a lista "pacotes"')
  if (e.length) return e
  const tipos = cat.tipos as Obj
  const ambientes = cat.ambientes as Obj
  const itens = cat.itens as unknown[]

  const ids = new Set<string>()
  itens.forEach((m, n) => {
    const where = `item ${n + 1}${isObj(m) && typeof m.id === 'string' ? ` (${m.id})` : ''}`
    if (!isObj(m)) return void e.push(`${where}: não é um objeto`)
    if (typeof m.id !== 'string' || !ID_RE.test(m.id)) e.push(`${where}: id inválido`)
    else if (ids.has(m.id)) e.push(`${where}: id repetido`)
    else ids.add(m.id)
    if (typeof m.name !== 'string' || !m.name.trim()) e.push(`${where}: falta o nome`)
    if (typeof m.repo !== 'string' || !REPO_RE.test(m.repo)) e.push(`${where}: repositório inválido`)
    if (typeof m.kind !== 'string' || !(m.kind in tipos)) e.push(`${where}: tipo desconhecido`)
    if (!isStrArr(m.env) || !m.env.length || m.env.some((x) => !(x in ambientes))) e.push(`${where}: "env" inválido`)
    for (const k of ['deps', 'need', 'cats']) if (m[k] !== undefined && !isStrArr(m[k])) e.push(`${where}: "${k}" precisa ser uma lista`)
    for (const k of ['os', 'req', 'gh']) if (m[k] !== undefined && !isObj(m[k])) e.push(`${where}: "${k}" inválido`)
    const err = checkInstall(m.i)
    if (err) e.push(`${where}: ${err}`)
  })
  for (const m of itens) {
    if (!isObj(m)) continue
    for (const d of isStrArr(m.deps) ? m.deps : []) if (!ids.has(d)) e.push(`${String(m.id)}: depende de "${d}", que não está no catálogo`)
    if (isObj(m.req) && m.req.from && !ids.has(String(m.req.from))) e.push(`${String(m.id)}: "req.from" aponta para um item que não existe`)
  }
  const packIds = new Set<string>()
  ;(cat.pacotes as unknown[]).forEach((p, n) => {
    const where = `combo ${n + 1}${isObj(p) && typeof p.id === 'string' ? ` (${p.id})` : ''}`
    if (!isObj(p)) return void e.push(`${where}: não é um objeto`)
    if (typeof p.id !== 'string' || !ID_RE.test(p.id) || packIds.has(p.id)) e.push(`${where}: id inválido ou repetido`)
    else packIds.add(p.id)
    if (typeof p.name !== 'string' || !p.name.trim()) e.push(`${where}: falta o nome`)
    if (!isStrArr(p.mods) || !p.mods.length || p.mods.some((id) => !ids.has(id))) e.push(`${where}: lista de itens inválida`)
    if (p.tema !== undefined && isObj(cat.temas) && !(String(p.tema) in cat.temas)) e.push(`${where}: tema desconhecido`)
  })
  return e
}

/** Completa campos opcionais para o resto do programa não precisar checar. Muda o objeto recebido. */
export function normalizeCatalog(cat: Catalog): Catalog {
  if (typeof cat.limiteEstrelas !== 'number') cat.limiteEstrelas = 500
  for (const m of cat.itens) {
    // Antes de completar, os campos opcionais podem faltar no JSON.
    const raw = m as Partial<CatalogItem>
    m.os = { win: 1, mac: 1, linux: 1, ...((raw.os || {}) as Partial<CatalogItem['os']>) }
    m.deps = raw.deps || []
    m.need = raw.need || []
    m.cats = raw.cats || []
    m.req = raw.req || {}
    m.gh = { estrelas: 0, contribuidores: 0, apoio: false, licenca: null, push: null, criado: null, arquivado: false, ...((raw.gh || {}) as Partial<CatalogItem['gh']>) }
  }
  return cat
}

export class CatalogError extends Error {
  readonly details: string[]
  constructor(message: string, details: string[] = []) {
    super(message)
    this.name = 'CatalogError'
    this.details = details
  }
}

export function parseCatalogText(text: string, origem: string, opts: { checarFuturo?: boolean } = {}): Catalog {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new CatalogError(`${origem} não é um JSON válido`)
  }
  const errs = validateCatalog(data, opts)
  if (errs.length) throw new CatalogError(`${origem} tem problemas`, errs)
  return normalizeCatalog(data as Catalog)
}

/** Endereço do catálogo atualizado: o da variável SPECIALIST_CATALOG_URL ou o do site do catálogo. */
export function catalogUrl(cat: Pick<Catalog, 'site'> | null | undefined, env: Record<string, string | undefined> = {}): string | null {
  const fromEnv = (env.SPECIALIST_CATALOG_URL || '').trim()
  if (fromEnv) return fromEnv
  if (cat && typeof cat.site === 'string' && cat.site.trim()) return cat.site.trim().replace(/\/+$/, '') + '/catalog.json'
  return null
}

/** Baixa um catálogo novo, só por https, e confere o formato antes de usar. */
export async function downloadCatalog(
  url: string,
  { fetchImpl = globalThis.fetch, timeoutMs = 15000, siteEsperado }: { fetchImpl?: typeof fetch; timeoutMs?: number; siteEsperado?: string } = {},
): Promise<{ catalog: Catalog; text: string }> {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    throw new CatalogError(`endereço inválido: ${url}`)
  }
  if (u.protocol !== 'https:') throw new CatalogError('o catálogo só pode ser baixado por https')
  if (typeof fetchImpl !== 'function') throw new CatalogError('este Node não consegue baixar arquivos; use o Node 18 ou mais novo')
  let res: Response
  try {
    res = await fetchImpl(u.href, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } })
  } catch (err) {
    throw new CatalogError(`não consegui conectar (${err instanceof Error && err.message ? err.message : 'erro de rede'})`)
  }
  if (!res.ok) throw new CatalogError(`o servidor respondeu ${res.status}`)
  if (res.url && !res.url.startsWith('https:')) throw new CatalogError('o endereço redirecionou para fora do https')
  const text = await res.text()
  if (text.length > MAX_CATALOG_BYTES) throw new CatalogError('o arquivo baixado é grande demais')
  const catalog = parseCatalogText(text, 'o catálogo baixado', { checarFuturo: true })
  // Catálogo que aponta para outro site não pode trocar de onde vêm os próximos.
  if (siteEsperado && httpsOrigin(catalog.site) !== httpsOrigin(siteEsperado)) throw new CatalogError('o catálogo baixado aponta para outro site')
  return { catalog, text }
}

export function indexCatalog(cat: Pick<Catalog, 'itens' | 'pacotes'>): CatalogIndex {
  const byId: CatalogIndex['byId'] = Object.create(null)
  const packById: CatalogIndex['packById'] = Object.create(null)
  for (const m of cat.itens) byId[m.id] = m
  for (const p of cat.pacotes) packById[p.id] = p
  return { byId, packById }
}

export const isNew = (m: CatalogItem, cat: Pick<Catalog, 'limiteEstrelas'>) => (m.gh.estrelas || 0) < cat.limiteEstrelas

/** Nível da análise de segurança: o revisado pela curadoria vale mais que o automático. Sem análise, null. */
export function securityLevel(m: object | null | undefined): string | null {
  const seg = (m as { seg?: { nivel?: string; revisado?: { nivel?: string } } } | null | undefined)?.seg
  return seg ? seg.revisado?.nivel || seg.nivel || null : null
}
export const kindLabel = (m: CatalogItem, cat: Pick<Catalog, 'tipos'>) => cat.tipos[m.kind] || m.kind
export const byStars = (a: CatalogItem, b: CatalogItem) => (b.gh.estrelas || 0) - (a.gh.estrelas || 0) || a.name.localeCompare(b.name, 'pt-BR')

/** "Todos os Claude, Programa" quando funciona no navegador, na web e no PC. */
export function whereShort(env: readonly string[], cat: Pick<Catalog, 'ambientes'>): string {
  const all3 = CLAUDE_ENVS.every((e) => env.includes(e))
  const out = all3 ? ['Todos os Claude'] : []
  for (const e of ENV_ORDER) {
    if (!env.includes(e) || (all3 && e !== 'app')) continue
    out.push(cat.ambientes[e]?.curto || e)
  }
  return out.join(', ')
}

export const whereLong = (env: readonly string[], cat: Pick<Catalog, 'ambientes'>) =>
  ENV_ORDER.filter((e) => env.includes(e)).map((e) => cat.ambientes[e]?.nome || e).join(', ')

export function matchesSearch(m: CatalogItem, words: readonly string[], cat: Pick<Catalog, 'tipos' | 'categorias'>): boolean {
  if (!words.length) return true
  const hay = norm([m.id, m.name, m.repo, m.sub, m.what, kindLabel(m, cat), ...m.cats.map((k) => cat.categorias[k] || k)].join(' '))
  if (words.every((w) => hay.includes(norm(w)))) return true
  // Erro de digitação ("olama", "blendr"): a mesma regra da busca do site e do gerenciador.
  return criarPontuador(words.join(' '))({ nome: [], tags: [], texto: hay.split(/[^a-z0-9+#]+/).filter(Boolean) }) > 0
}

const squash = (s: unknown) => norm(s).replace(/[\s_-]+/g, '')
const ALIASES: Record<string, Record<string, string>> = {
  tipo: { programa: 'app', programas: 'app', program: 'app', modelo: 'lib', model: 'lib', conector: 'mcp', connector: 'mcp', comando: 'cli', terminal: 'cli' },
  onde: { navegador: 'chat', browser: 'chat', web: 'ccweb', codeweb: 'ccweb', pc: 'ccpc', code: 'ccpc', claudecode: 'ccpc', programa: 'app', program: 'app' },
  categoria: {},
}

/** Aceita o id ("app") ou o nome ("Programa"), sem acento e sem diferenciar maiúsculas. */
export function resolveChoice(value: unknown, dict: Record<string, string | Ambiente>, aliasKey: string): string | null {
  const v = squash(value)
  if (!v) return null
  const tries = v.length > 3 && v.endsWith('s') ? [v, v.slice(0, -1)] : [v]
  for (const t of tries) {
    for (const [id, label] of Object.entries(dict)) {
      const labels = typeof label === 'string' ? [label] : [label?.curto, label?.nome]
      if (squash(id) === t || labels.some((l) => l && squash(l) === t)) return id
    }
    const alias = (ALIASES[aliasKey] || {})[t]
    if (alias && alias in dict) return alias
  }
  return null
}

export function licenseInfo(l: string | null | undefined): { t: string; d: string } {
  if (l === 'MIT' || l === 'Apache-2.0' || l === 'ISC' || l === 'Unlicense') return { t: l, d: 'Pode usar até em trabalho comercial.' }
  if (/GPL/.test(l || '')) return { t: l!, d: 'Livre, mas quem distribuir mudanças precisa abrir o código também.' }
  return { t: l && l !== 'NOASSERTION' ? l : 'Sem licença clara', d: 'Confira a licença no repositório antes de usar em algo comercial.' }
}

/** Uso avançado: o item ou o pack mostra o aviso de risco no site, no gerenciador e no terminal antes de instalar. */
export const isAdvanced = (x: AdvancedFields | null | undefined): boolean => !!x && (x.avancado === 1 || x.avancado === true)

/** Aviso de uso avançado no idioma pedido ("risco" ou "rede"). Sem o texto em inglês, usa o português. */
export function advancedText(x: AdvancedFields | null | undefined, campo: 'risco' | 'rede', lang: 'pt' | 'en' = 'pt'): string {
  if (!isAdvanced(x)) return ''
  const en = lang === 'en' ? x!.en?.[campo] : ''
  return String((typeof en === 'string' && en.trim()) || x![campo] || '').trim()
}

/** Itens de uso avançado de uma lista de ids, na ordem dela. */
export const advancedItems = (ids: readonly string[], byId: Record<string, CatalogItem | undefined>): CatalogItem[] =>
  ids.map((id) => byId[id]).filter((m): m is CatalogItem => !!m && isAdvanced(m))

/** O pack pede o aviso: é de uso avançado ou tem algum item de uso avançado. */
export const packHasAdvanced = (p: Pack, byId: Record<string, CatalogItem | undefined>): boolean => isAdvanced(p) || p.mods.some((id) => isAdvanced(byId[id]))

/**
 * Packs de uso avançado que valem para um item: os packs marcados que têm o item, quando ele não aparece em nenhum
 * pack comum. Assim a Ghidra (só nos packs de engenharia reversa) leva o aviso do pack mesmo instalada sozinha,
 * por um código SA- ou pelo "completar pack", e o Chrome DevTools (também num pack de jogos) não leva.
 */
export function advancedPacksOf(id: string, packs: readonly Pack[]): Pack[] {
  const com = packs.filter((p) => p.mods.includes(id))
  return com.length && com.every((p) => isAdvanced(p)) ? com : []
}

/** Os packs de uso avançado ligados a uma lista de itens, sem repetir, na ordem do catálogo. */
export function advancedPacksFor(ids: readonly string[], packs: readonly Pack[]): Pack[] {
  const ligados = new Set(ids.flatMap((id) => advancedPacksOf(id, packs).map((p) => p.id)))
  return packs.filter((p) => ligados.has(p.id))
}

/**
 * Packs de uso avançado que o plano precisa avisar: os que valem para algum item ativo (item que só existe em packs
 * de uso avançado) e os marcados que vêm inteiros no plano, mesmo sem nenhum item exclusivo deles. É a conta da
 * caixa "li os avisos" da janela e a que o agente refaz antes de aceitar o `install`.
 */
export function advancedPacksForPlan(planned: readonly string[], active: readonly string[], packs: readonly Pack[]): Pack[] {
  const todos = new Set(planned)
  const ligados = new Set(active.flatMap((id) => advancedPacksOf(id, packs).map((p) => p.id)))
  return packs.filter((p) => ligados.has(p.id) || (isAdvanced(p) && p.mods.length > 0 && p.mods.every((id) => todos.has(id))))
}

/** O plano precisa do aviso de uso avançado: algum item ativo é avançado ou algum pack avançado vale para ele. */
export const planHasAdvanced = (planned: readonly string[], active: readonly string[], byId: Record<string, CatalogItem | undefined>, packs: readonly Pack[]): boolean =>
  advancedItems(active, byId).length > 0 || advancedPacksForPlan(planned, active, packs).length > 0

/** Item de uso avançado, pela marca dele ou por só existir em packs de uso avançado. */
export const isAdvancedItem = (m: CatalogItem | undefined, packs: readonly Pack[]): boolean => !!m && (isAdvanced(m) || advancedPacksOf(m.id, packs).length > 0)

export type { Catalog, CatalogIndex, CatalogItem, InstallSpec }
