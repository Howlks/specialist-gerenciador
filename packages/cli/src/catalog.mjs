// Catálogo: leitura, validação, atualização opcional e ajudantes de busca.
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { norm } from './ui.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
// Publicado no npm, o catálogo vai junto no pacote; dentro do repositório, usa o da raiz.
const NO_PACOTE = join(HERE, '..', 'catalog', 'catalog.json')
export const CATALOG_PATH = existsSync(NO_PACOTE) ? NO_PACOTE : join(HERE, '..', '..', '..', 'catalog', 'catalog.json')
export const USER_DIR = join(homedir(), '.specialist-agent')
export const CACHE_PATH = join(USER_DIR, 'catalog.json')
export const SUPPORTED_VERSION = 1
export const INSTALL_TYPES = ['cmd', 'one', 'open', 'info', 'pip', 'repo', 'skilldir']
export const ENV_ORDER = ['chat', 'ccweb', 'ccpc', 'app']
const CLAUDE_ENVS = ['chat', 'ccweb', 'ccpc']
const MAX_BYTES = 5 * 1024 * 1024

export const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/
const REPO_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/
const DIR_RE = /^[A-Za-z0-9._-]+$/

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const isStrArr = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string')
const optStr = (v) => v == null || typeof v === 'string'
const safeDir = (d) => typeof d === 'string' && DIR_RE.test(d) && d !== '.' && d !== '..'
const isUrl = (v, protocols) => {
  try {
    return protocols.includes(new URL(v).protocol)
  } catch {
    return false
  }
}

function checkInstall(i) {
  if (!isObj(i)) return 'falta o jeito de instalar ("i")'
  if (!INSTALL_TYPES.includes(i.t)) return `jeito de instalar desconhecido ("${i.t}")`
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

// Confere o formato do catálogo. Devolve a lista de problemas (vazia = tudo certo).
export function validateCatalog(cat) {
  const e = []
  if (!isObj(cat)) return ['o arquivo não é um objeto JSON']
  if (typeof cat.versao !== 'number') e.push('falta o campo "versao"')
  else if (cat.versao > SUPPORTED_VERSION) e.push(`o catálogo é da versão ${cat.versao} e este programa entende até a ${SUPPORTED_VERSION}. Atualize o specialist-agent.`)
  for (const k of ['categorias', 'tipos', 'ambientes', 'prerequisitos']) if (!isObj(cat[k])) e.push(`falta o campo "${k}"`)
  if (cat.limiteEstrelas != null && typeof cat.limiteEstrelas !== 'number') e.push('"limiteEstrelas" precisa ser um número')
  if (!Array.isArray(cat.itens) || !cat.itens.length) e.push('falta a lista "itens"')
  if (!Array.isArray(cat.pacotes)) e.push('falta a lista "pacotes"')
  if (e.length) return e

  const ids = new Set()
  cat.itens.forEach((m, n) => {
    const where = `item ${n + 1}${isObj(m) && typeof m.id === 'string' ? ` (${m.id})` : ''}`
    if (!isObj(m)) return void e.push(`${where}: não é um objeto`)
    if (typeof m.id !== 'string' || !ID_RE.test(m.id)) e.push(`${where}: id inválido`)
    else if (ids.has(m.id)) e.push(`${where}: id repetido`)
    else ids.add(m.id)
    if (typeof m.name !== 'string' || !m.name.trim()) e.push(`${where}: falta o nome`)
    if (typeof m.repo !== 'string' || !REPO_RE.test(m.repo)) e.push(`${where}: repositório inválido`)
    if (typeof m.kind !== 'string' || !(m.kind in cat.tipos)) e.push(`${where}: tipo desconhecido`)
    if (!isStrArr(m.env) || !m.env.length || m.env.some((x) => !(x in cat.ambientes))) e.push(`${where}: "env" inválido`)
    for (const k of ['deps', 'need', 'cats']) if (m[k] !== undefined && !isStrArr(m[k])) e.push(`${where}: "${k}" precisa ser uma lista`)
    for (const k of ['os', 'req', 'gh']) if (m[k] !== undefined && !isObj(m[k])) e.push(`${where}: "${k}" inválido`)
    const err = checkInstall(m.i)
    if (err) e.push(`${where}: ${err}`)
  })
  for (const m of cat.itens) {
    if (!isObj(m)) continue
    for (const d of isStrArr(m.deps) ? m.deps : []) if (!ids.has(d)) e.push(`${m.id}: depende de "${d}", que não está no catálogo`)
    if (isObj(m.req) && m.req.from && !ids.has(m.req.from)) e.push(`${m.id}: "req.from" aponta para um item que não existe`)
  }
  const packIds = new Set()
  cat.pacotes.forEach((p, n) => {
    const where = `combo ${n + 1}${isObj(p) && typeof p.id === 'string' ? ` (${p.id})` : ''}`
    if (!isObj(p)) return void e.push(`${where}: não é um objeto`)
    if (typeof p.id !== 'string' || !ID_RE.test(p.id) || packIds.has(p.id)) e.push(`${where}: id inválido ou repetido`)
    else packIds.add(p.id)
    if (typeof p.name !== 'string' || !p.name.trim()) e.push(`${where}: falta o nome`)
    if (!isStrArr(p.mods) || !p.mods.length || p.mods.some((id) => !ids.has(id))) e.push(`${where}: lista de itens inválida`)
    if (p.tema !== undefined && isObj(cat.temas) && !(p.tema in cat.temas)) e.push(`${where}: tema desconhecido`)
  })
  return e
}

// Completa campos opcionais para o resto do programa não precisar checar.
export function normalizeCatalog(cat) {
  if (typeof cat.limiteEstrelas !== 'number') cat.limiteEstrelas = 500
  for (const m of cat.itens) {
    m.os = { win: 1, mac: 1, linux: 1, ...(m.os || {}) }
    m.deps = m.deps || []
    m.need = m.need || []
    m.cats = m.cats || []
    m.req = m.req || {}
    m.gh = { estrelas: 0, contribuidores: 0, apoio: false, licenca: null, push: null, criado: null, arquivado: false, ...(m.gh || {}) }
  }
  return cat
}

export class CatalogError extends Error {
  constructor(message, details = []) {
    super(message)
    this.details = details
  }
}

export function parseCatalogText(text, origem) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new CatalogError(`${origem} não é um JSON válido`)
  }
  const errs = validateCatalog(data)
  if (errs.length) throw new CatalogError(`${origem} tem problemas`, errs)
  return normalizeCatalog(data)
}

export function readCatalogFile(path) {
  if (!existsSync(path)) throw new CatalogError(`não achei o catálogo em ${path}`)
  return parseCatalogText(readFileSync(path, 'utf8'), 'o catálogo')
}

// Usa o catálogo que vem com o programa. Uma cópia baixada com --atualizar
// só entra no lugar quando é igual ou mais nova.
export function loadCatalog({ path, cachePath = CACHE_PATH } = {}) {
  const basePath = path || CATALOG_PATH
  const bundled = readCatalogFile(basePath)
  const result = { catalog: bundled, source: 'pacote', path: basePath }
  if (cachePath && existsSync(cachePath)) {
    try {
      const cached = readCatalogFile(cachePath)
      if (String(cached.atualizadoEm || '') >= String(bundled.atualizadoEm || '')) {
        return { catalog: cached, source: 'cache', path: cachePath }
      }
    } catch {
      result.cacheProblem = cachePath
    }
  }
  return result
}

export function catalogUrl(cat, env = process.env) {
  const fromEnv = (env.SPECIALIST_CATALOG_URL || '').trim()
  if (fromEnv) return fromEnv
  if (cat && typeof cat.site === 'string' && cat.site.trim()) return cat.site.trim().replace(/\/+$/, '') + '/catalog.json'
  return null
}

// Baixa um catálogo novo, só por https, e confere o formato antes de usar.
export async function downloadCatalog(url, { fetchImpl = globalThis.fetch, timeoutMs = 15000 } = {}) {
  let u
  try {
    u = new URL(url)
  } catch {
    throw new CatalogError(`endereço inválido: ${url}`)
  }
  if (u.protocol !== 'https:') throw new CatalogError('o catálogo só pode ser baixado por https')
  if (typeof fetchImpl !== 'function') throw new CatalogError('este Node não consegue baixar arquivos; use o Node 18 ou mais novo')
  let res
  try {
    res = await fetchImpl(u.href, { signal: AbortSignal.timeout(timeoutMs), headers: { accept: 'application/json' } })
  } catch (err) {
    throw new CatalogError(`não consegui conectar (${err && err.message ? err.message : 'erro de rede'})`)
  }
  if (!res.ok) throw new CatalogError(`o servidor respondeu ${res.status}`)
  if (res.url && !res.url.startsWith('https:')) throw new CatalogError('o endereço redirecionou para fora do https')
  const text = await res.text()
  if (text.length > MAX_BYTES) throw new CatalogError('o arquivo baixado é grande demais')
  return { catalog: parseCatalogText(text, 'o catálogo baixado'), text }
}

export function saveCache(text, cachePath = CACHE_PATH) {
  mkdirSync(dirname(cachePath), { recursive: true })
  const tmp = cachePath + '.tmp'
  writeFileSync(tmp, text)
  renameSync(tmp, cachePath)
}

export function indexCatalog(cat) {
  const byId = Object.create(null)
  const packById = Object.create(null)
  for (const m of cat.itens) byId[m.id] = m
  for (const p of cat.pacotes) packById[p.id] = p
  return { byId, packById }
}

export const isNew = (m, cat) => (m.gh.estrelas || 0) < cat.limiteEstrelas
export const kindLabel = (m, cat) => cat.tipos[m.kind] || m.kind
export const byStars = (a, b) => (b.gh.estrelas || 0) - (a.gh.estrelas || 0) || a.name.localeCompare(b.name, 'pt-BR')

// "Todos os Claude, Programa" quando funciona no navegador, na web e no PC.
export function whereShort(env, cat) {
  const all3 = CLAUDE_ENVS.every((e) => env.includes(e))
  const out = all3 ? ['Todos os Claude'] : []
  for (const e of ENV_ORDER) {
    if (!env.includes(e) || (all3 && e !== 'app')) continue
    out.push((cat.ambientes[e] && cat.ambientes[e].curto) || e)
  }
  return out.join(', ')
}

export const whereLong = (env, cat) =>
  ENV_ORDER.filter((e) => env.includes(e)).map((e) => (cat.ambientes[e] && cat.ambientes[e].nome) || e).join(', ')

export function matchesSearch(m, words, cat) {
  if (!words.length) return true
  const hay = norm([m.id, m.name, m.repo, m.sub, m.what, kindLabel(m, cat), ...m.cats.map((k) => cat.categorias[k] || k)].join(' '))
  return words.every((w) => hay.includes(norm(w)))
}

const squash = (s) => norm(s).replace(/[\s_-]+/g, '')
const ALIASES = {
  tipo: { programa: 'app', programas: 'app', program: 'app', modelo: 'lib', model: 'lib', conector: 'mcp', connector: 'mcp', comando: 'cli', terminal: 'cli' },
  onde: { navegador: 'chat', browser: 'chat', web: 'ccweb', codeweb: 'ccweb', pc: 'ccpc', code: 'ccpc', claudecode: 'ccpc', programa: 'app', program: 'app' },
  categoria: {},
}

// Aceita o id ("app") ou o nome ("Programa"), sem acento e sem diferenciar maiúsculas.
export function resolveChoice(value, dict, aliasKey) {
  const v = squash(value)
  if (!v) return null
  const tries = v.length > 3 && v.endsWith('s') ? [v, v.slice(0, -1)] : [v]
  for (const t of tries) {
    for (const [id, label] of Object.entries(dict)) {
      const labels = typeof label === 'string' ? [label] : [label && label.curto, label && label.nome]
      if (squash(id) === t || labels.some((l) => l && squash(l) === t)) return id
    }
    const alias = (ALIASES[aliasKey] || {})[t]
    if (alias && alias in dict) return alias
  }
  return null
}

export function licenseInfo(l) {
  if (l === 'MIT' || l === 'Apache-2.0' || l === 'ISC' || l === 'Unlicense') return { t: l, d: 'Pode usar até em trabalho comercial.' }
  if (/GPL/.test(l || '')) return { t: l, d: 'Livre, mas quem distribuir mudanças precisa abrir o código também.' }
  return { t: l && l !== 'NOASSERTION' ? l : 'Sem licença clara', d: 'Confira a licença no repositório antes de usar em algo comercial.' }
}
