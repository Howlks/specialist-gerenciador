// Catalog in the app: loads (the bundled one, cache or internet), translates and links what is installed to the items.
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

/** The bundled catalog: next to the package (dist/catalog.json) or, in source, at the repository root. */
export function bundledCatalogText(): string {
  const here = dirname(fileURLToPath(import.meta.url))
  for (const f of [join(here, 'catalog.json'), join(here, '..', '..', '..', '..', 'catalog', 'catalog.json')]) if (existsSync(f)) return readFileSync(f, 'utf8')
  return '{"itens":[],"combos":[]}'
}

/** Uses the newest between the one that came with the agent and the one downloaded before. */
export function loadCatalog(ctx: Pick<Ctx, 'catalogCache'>, bundled: string = bundledCatalogText()): { cat: Catalog; origin: 'bundled' | 'cache' } {
  let best: { cat: Catalog; origin: 'bundled' | 'cache' } = { cat: parse(bundled, 'catálogo do app', false), origin: 'bundled' }
  if (existsSync(ctx.catalogCache)) {
    try {
      const cat = parse(readFileSync(ctx.catalogCache, 'utf8'), ctx.catalogCache)
      if (time(cat) > time(best.cat)) best = { cat, origin: 'cache' }
    } catch {
      // broken cache: the one that came with the app stays
    }
  }
  return best
}

/** Origin (scheme + domain) of an https address; null if it is not https. */
const httpsOrigin = (site: string | undefined): string | null => {
  try {
    const u = new URL(String(site))
    return u.protocol === 'https:' ? u.origin : null
  } catch {
    return null
  }
}

const siteFile = (site: string, file: string) => new URL(file, site.endsWith('/') ? site : site + '/').href

/** Downloads the catalog from the site. Keeps it only if it is valid and newer. */
export async function refreshCatalog(ctx: Pick<Ctx, 'catalogCache'>, current: Catalog | null, fetchImpl: FetchLike): Promise<Catalog | null> {
  const site = current?.site
  if (!site || !httpsOrigin(site)) return null
  try {
    const res = await fetchImpl(siteFile(site, 'catalog.json'), { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return null
    const text = await res.text()
    const cat = parse(text, 'site')
    // A catalog that points to another site cannot change where the next ones come from.
    if (httpsOrigin(cat.site) !== httpsOrigin(site)) return null
    if (time(cat) <= time(current)) return null
    writeJson(ctx.catalogCache, JSON.parse(text))
    return cat
  } catch {
    return null
  }
}

/** Item in the chosen language: swaps the texts for those of the "en" block when they exist. */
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

/** Connector name in "claude mcp add [options] NAME ...". */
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

/** Indexes to recognize what is on the computer. */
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

/** Only returns when the answer is unique: better to not recognize than to recognize wrong. */
export const one = (set: Set<string> | undefined): string | null => (set && set.size === 1 ? [...set][0]! : null)

const validDate = (d: string | undefined) => {
  const t = Date.parse(d || '')
  return !Number.isNaN(t) && t <= Date.now() + 24 * 60 * 60 * 1000
}

const EMPTY_FEED: Feed = { versao: 1, afiliados: {}, apoio: {}, app: {} }

/** Site feed (agent version, affiliates and support): the one downloaded before or the one that came with the app, the newest. */
export function loadFeed(ctx: Pick<Ctx, 'feedCache'>, bundled: Feed | null = typeof __SA_FEED__ === 'undefined' ? null : __SA_FEED__): Feed {
  let cached = readJson<Feed | null>(ctx.feedCache, null)
  // A cache with an unreadable or future date would block every update: discards it.
  if (cached && !validDate(cached.geradoEm)) cached = null
  if (cached && bundled) return Date.parse(cached.geradoEm || '') >= Date.parse(bundled.geradoEm || '') ? cached : bundled
  return cached || bundled || EMPTY_FEED
}

/** Downloads the site feed. Keeps it only if newer than the current one (a stale CDN cache does not go back in time). */
export async function refreshFeed(ctx: Pick<Ctx, 'feedCache'>, site: string | undefined, fetchImpl: FetchLike, current?: Feed | null): Promise<Feed | null> {
  if (!site || !httpsOrigin(site)) return null
  try {
    const res = await fetchImpl(siteFile(site, 'app.json'), { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return null
    const feed = (await res.json()) as Feed
    if (!feed || typeof feed !== 'object' || feed.versao !== 1) return null
    const generatedAt = Date.parse(feed.geradoEm || '')
    if (current?.geradoEm && validDate(current.geradoEm) && !(generatedAt > Date.parse(current.geradoEm))) return null
    if (generatedAt > Date.now() + 24 * 60 * 60 * 1000) return null
    writeJson(ctx.feedCache, feed)
    return feed
  } catch {
    return null
  }
}
