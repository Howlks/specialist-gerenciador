// Catálogo no app: carrega (o que veio junto, cache ou internet), traduz e liga o que está instalado aos itens.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { indexCatalog, parseCatalogText } from '@specialist-agent/core/catalog'
import type { Catalog, CatalogItem } from '../shared/catalog.ts'
import type { Feed } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { readJson, repoFromUrl, writeJson } from './files.ts'

export { indexCatalog }
export type FetchLike = (url: string, init?: { signal?: AbortSignal }) => Promise<Response>

const time = (c: { atualizadoEm?: string } | null | undefined) => Date.parse(c?.atualizadoEm || '') || 0
const parse = (text: string, origin: string, checarFuturo = true) => parseCatalogText(text, origin, { checarFuturo }) as Catalog

/** O catálogo que vem junto: ao lado do pacote (dist/catalog.json) ou, no código, na raiz do repositório. */
export function bundledCatalogText(): string {
  const aqui = dirname(fileURLToPath(import.meta.url))
  for (const f of [join(aqui, 'catalog.json'), join(aqui, '..', '..', '..', '..', 'catalog', 'catalog.json')]) if (existsSync(f)) return readFileSync(f, 'utf8')
  return '{"itens":[],"combos":[]}'
}

/** Usa o mais novo entre o que veio com o agente e o que foi baixado antes. */
export function loadCatalog(ctx: Pick<Ctx, 'catalogCache'>, bundled: string = bundledCatalogText()): { cat: Catalog; origin: 'bundled' | 'cache' } {
  let best: { cat: Catalog; origin: 'bundled' | 'cache' } = { cat: parse(bundled, 'catálogo do app', false), origin: 'bundled' }
  if (existsSync(ctx.catalogCache)) {
    try {
      const cat = parse(readFileSync(ctx.catalogCache, 'utf8'), ctx.catalogCache)
      if (time(cat) > time(best.cat)) best = { cat, origin: 'cache' }
    } catch {
      // cache estragado: fica o que veio com o app
    }
  }
  return best
}

/** Origem (esquema + domínio) de um endereço https; null se não for https. */
const origemHttps = (site: string | undefined): string | null => {
  try {
    const u = new URL(String(site))
    return u.protocol === 'https:' ? u.origin : null
  } catch {
    return null
  }
}

const siteFile = (site: string, file: string) => new URL(file, site.endsWith('/') ? site : site + '/').href

/** Baixa o catálogo do site. Guarda só se for válido e mais novo. */
export async function refreshCatalog(ctx: Pick<Ctx, 'catalogCache'>, current: Catalog | null, fetchImpl: FetchLike): Promise<Catalog | null> {
  const site = current?.site
  if (!site || !origemHttps(site)) return null
  try {
    const res = await fetchImpl(siteFile(site, 'catalog.json'), { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return null
    const text = await res.text()
    const cat = parse(text, 'site')
    // Catálogo que aponta para outro site não pode trocar de onde vêm os próximos.
    if (origemHttps(cat.site) !== origemHttps(site)) return null
    if (time(cat) <= time(current)) return null
    writeJson(ctx.catalogCache, JSON.parse(text))
    return cat
  } catch {
    return null
  }
}

/** Item no idioma escolhido: troca os textos pelos do bloco "en" quando existem. */
export function localize(m: CatalogItem, lang: string): CatalogItem {
  if (lang !== 'en' || !m.en) return m
  const e = m.en
  const i = m.i
  return {
    ...m,
    name: e.name || m.name,
    sub: e.sub || m.sub,
    what: e.what || m.what,
    run: e.run || m.run,
    note: e.note || m.note,
    i: { ...i, ...(i.msg ? { msg: e.msg || i.msg } : {}), ...(i.msgWin ? { msgWin: e.msgWin || i.msgWin } : {}), ...(i.msgMac ? { msgMac: e.msgMac || i.msgMac } : {}) },
  }
}

/** Nome do conector em "claude mcp add [opções] NOME ...". */
export function mcpNameFromCommand(cmd: string): string | null {
  const t = String(cmd).split(/\s+/)
  const i = t.findIndex((x, n) => x === 'add' && t[n - 1] === 'mcp')
  if (i < 0) return null
  const withValue = new Set(['--scope', '-s', '--transport', '-t', '-e', '--env', '--header', '-H'])
  for (let n = i + 1; n < t.length; n++) {
    const w = t[n]!
    if (w === '--') return null
    if (withValue.has(w)) {
      n++
      continue
    }
    if (w.startsWith('-')) continue
    return w
  }
  return null
}

export type MatchIndex = Record<'plugin' | 'pluginName' | 'mcp' | 'skill' | 'repo' | 'dir' | 'cmd' | 'npm' | 'mkt', Map<string, Set<string>>>

const add = (map: Map<string, Set<string>>, k: string | null | undefined, v: string) => {
  if (!k) return
  if (!map.has(k)) map.set(k, new Set())
  map.get(k)!.add(v)
}

function indexCommand(idx: MatchIndex, c: string, id: string) {
  let r: RegExpExecArray | null
  for (const re of [/claude plugin install\s+([\w.-]+)@([\w.-]+)/, /plugin enable\s+([\w.-]+)@([\w.-]+)/]) {
    if (!(r = re.exec(c))) continue
    add(idx.plugin, `${r[1]}@${r[2]}`, id)
    add(idx.pluginName, r[1], id)
  }
  if ((r = /claude plugin marketplace add\s+([\w.-]+\/[\w.-]+)/.exec(c))) add(idx.mkt, r[1]!.toLowerCase(), id)
  const mcp = /claude mcp add\b/.test(c) ? mcpNameFromCommand(c) : null
  if (mcp) add(idx.mcp, mcp, id)
  if ((r = /skills(?:@[\w.]+)? add\s+([\w.-]+\/[\w.-]+)/.exec(c))) {
    add(idx.repo, r[1]!.toLowerCase(), id)
    const s = /--skill\s+['"]?([\w.-]+)['"]?/.exec(c)
    if (s && s[1] !== '*') add(idx.skill, s[1], id)
  }
  if ((r = /npm (?:install|i) (?:-g|--global)\s+(@?[\w.-]+(?:\/[\w.-]+)?)/.exec(c))) add(idx.npm, r[1], id)
}

/** Índices para reconhecer o que está no computador. */
export function buildMatchIndex(cat: Catalog): MatchIndex {
  const idx: MatchIndex = { plugin: new Map(), pluginName: new Map(), mcp: new Map(), skill: new Map(), repo: new Map(), dir: new Map(), cmd: new Map(), npm: new Map(), mkt: new Map() }
  for (const m of cat.itens) {
    const i = m.i || {}
    const lines = [...(i.t === 'cmd' ? i.c || [] : []), ...(i.t === 'repo' ? i.all || [] : []), i.msg || '', i.win || '', i.mac || '']
    for (const c of lines) indexCommand(idx, c, m.id)
    add(idx.repo, String(m.repo).toLowerCase(), m.id)
    if (i.url) add(idx.repo, repoFromUrl(i.url), m.id)
    if (i.t === 'repo' || i.t === 'pip') add(idx.dir, String(i.dir).toLowerCase(), m.id)
    if (i.t === 'skilldir') add(idx.skill, i.dir, m.id)
    for (const s of m.detect?.skills || []) add(idx.skill, s, m.id)
    for (const x of m.detect?.cmd || []) add(idx.cmd, x, m.id)
  }
  return idx
}

/** Só devolve quando a resposta é única: melhor não reconhecer do que reconhecer errado. */
export const one = (set: Set<string> | undefined): string | null => (set && set.size === 1 ? [...set][0]! : null)

const dataValida = (d: string | undefined) => {
  const t = Date.parse(d || '')
  return !Number.isNaN(t) && t <= Date.now() + 24 * 60 * 60 * 1000
}

const EMPTY_FEED: Feed = { versao: 1, afiliados: {}, apoio: {}, app: {} }

/** Feed do site (versão do agente, afiliados e apoio): o baixado antes ou o que veio com o app, o mais novo. */
export function loadFeed(ctx: Pick<Ctx, 'feedCache'>, bundled: Feed | null = typeof __SA_FEED__ === 'undefined' ? null : __SA_FEED__): Feed {
  let cached = readJson<Feed | null>(ctx.feedCache, null)
  // Cache com data ilegível ou no futuro travaria toda atualização: descarta.
  if (cached && !dataValida(cached.geradoEm)) cached = null
  if (cached && bundled) return Date.parse(cached.geradoEm || '') >= Date.parse(bundled.geradoEm || '') ? cached : bundled
  return cached || bundled || EMPTY_FEED
}

/** Baixa o feed do site. Guarda só se for mais novo que o atual (cache de CDN atrasado não volta no tempo). */
export async function refreshFeed(ctx: Pick<Ctx, 'feedCache'>, site: string | undefined, fetchImpl: FetchLike, atual?: Feed | null): Promise<Feed | null> {
  if (!site || !origemHttps(site)) return null
  try {
    const res = await fetchImpl(siteFile(site, 'app.json'), { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return null
    const feed = (await res.json()) as Feed
    if (!feed || typeof feed !== 'object' || feed.versao !== 1) return null
    const novo = Date.parse(feed.geradoEm || '')
    if (atual?.geradoEm && dataValida(atual.geradoEm) && !(novo > Date.parse(atual.geradoEm))) return null
    if (novo > Date.now() + 24 * 60 * 60 * 1000) return null
    writeJson(ctx.feedCache, feed)
    return feed
  } catch {
    return null
  }
}
