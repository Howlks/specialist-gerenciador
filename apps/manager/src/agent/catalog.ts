// Catalog in the app: loads (the bundled one, cache or internet), translates and links what is installed to the items.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { askAgain, type Get } from '@specialist-agent/core/ask-again'
import { CatalogError, checkCatalogFeed, downloadCatalog, indexCatalog, MAX_FEED_BYTES, readLimited, localize as localizeItem, parseCatalogText, type CatalogItem as CoreItem } from '@specialist-agent/core/catalog'
import { readGithubCounts } from '@specialist-agent/core/github-repo'
import type { Catalog, CatalogItem } from '../shared/catalog.ts'
import type { Feed } from '../shared/types.ts'
import type { Ctx } from './env.ts'
import { readJson, writeJson } from './files.ts'
import { type Log, errorTextWithoutPath } from './log.ts'

export { indexCatalog }
export type FetchLike = (url: string, init?: { signal?: AbortSignal; redirect?: 'follow' | 'manual' | 'error'; headers?: Record<string, string> }) => Promise<Response>

const time = (c: { updatedAt?: string } | null | undefined) => Date.parse(c?.updatedAt || '') || 0
/** `known`: the catalog the app has, null without one; it is what lets an item of a newer app be set aside (core/catalog-validate-download.md R24). */
const parseCache = (text: string, origin: string, known: Catalog | null) => parseCatalogText(text, origin, { checkFuture: true, known }) as Catalog

/** The bundled catalog: next to the package (dist/catalog.json) or, in source, at the repository root. */
export function bundledCatalogText(): string {
  const here = dirname(fileURLToPath(import.meta.url))
  for (const f of [join(here, 'catalog.json'), join(here, '..', '..', '..', '..', 'catalog', 'catalog.json')]) if (existsSync(f)) return readFileSync(f, 'utf8')
  return '{"items":[],"packs":[]}'
}

/**
 * Uses the newest between the one that came with the agent and the one downloaded before. A package catalog that is missing
 * or invalid does not stop the agent when the cache is valid: the cache is used, even if older. With both bad, the package's
 * error goes up.
 */
export function loadCatalog(ctx: Pick<Ctx, 'catalogCache'>, bundled: string = bundledCatalogText()): { cat: Catalog; origin: 'bundled' | 'cache' } {
  let best: { cat: Catalog; origin: 'bundled' | 'cache' } | null = null
  let bundledError: unknown = null
  try {
    best = { cat: parseCatalogText(bundled, 'catálogo do app') as Catalog, origin: 'bundled' }
  } catch (e) {
    bundledError = e
  }
  if (existsSync(ctx.catalogCache)) {
    try {
      const cat = parseCache(readFileSync(ctx.catalogCache, 'utf8'), ctx.catalogCache, best?.cat ?? null)
      if (!best || time(cat) > time(best.cat)) best = { cat, origin: 'cache' }
    } catch {
      // broken cache: the one that came with the app stays
    }
  }
  if (!best) throw bundledError
  return best
}

/** Origin (scheme + domain) of an https address; null if it is not https. */
export const httpsOrigin = (site: string | undefined): string | null => {
  try {
    const u = new URL(String(site))
    return u.protocol === 'https:' ? u.origin : null
  } catch {
    return null
  }
}

/** A small file of the site, asked again only for a hiccup of the server (core/download-retry.md). Null for an answer that is not the file. */
export const siteText = (url: string, fetchImpl: FetchLike, read: (res: Response) => Promise<string>): Promise<string | null> =>
  askAgain(
    async (get) => {
      const res = await get(url)
      return res.ok ? read(res) : null
    },
    { fetch: fetchImpl as Get, tryMs: 15_000, totalMs: 30_000 },
  )

export const siteFile = (site: string, file: string) => new URL(file, site.endsWith('/') ? site : site + '/').href

/**
 * Downloads the catalog from the site, through the core's download (`downloadCatalog`): https only, each redirect checked
 * before following it, a size limit and the format check; a catalog that points to another site is refused, so it cannot
 * change where the next ones come from. Keeps it only if newer, and only when its sha256 is the one in `<site>/app.json`
 * (catalog-and-feed R2); `onHashError` hears when that check fails. `SPECIALIST_CATALOG_URL` is a terminal option: the
 * agent fetches only `<site>/catalog.json`.
 */
export async function refreshCatalog(ctx: Pick<Ctx, 'catalogCache'>, current: Catalog | null, fetchImpl: FetchLike, log?: Log, onHashError?: () => void): Promise<Catalog | null> {
  const site = current?.site
  if (!site || !httpsOrigin(site)) return null
  try {
    const { catalog, text } = await downloadCatalog(siteFile(site, 'catalog.json'), { fetchImpl: fetchImpl as typeof fetch, expectedSite: site, known: current })
    const cat = catalog as Catalog
    if (time(cat) <= time(current)) return null
    // Only a catalog that would be kept is checked: an older one asks for nothing more.
    await checkCatalogFeed(text, siteFile(site, 'app.json'), { fetchImpl: fetchImpl as typeof fetch })
    writeJson(ctx.catalogCache, JSON.parse(text))
    return cat
  } catch (err) {
    // Only the check against the feed is worth a line; any other failure is tried again next round.
    if (err instanceof CatalogError && err.code === 'hash') {
      log?.warn('the downloaded catalog was not kept: it could not be checked against the site feed', { error: errorTextWithoutPath(err) })
      onHashError?.()
    }
    return null
  }
}

/** Item in the chosen language (the core's rule), with the manager's item type. */
export const localize = (m: CatalogItem, lang: string): CatalogItem => localizeItem(m as unknown as CoreItem, lang) as unknown as CatalogItem

export const validDate = (d: string | undefined) => {
  const t = Date.parse(d || '')
  return !Number.isNaN(t) && t <= Date.now() + 24 * 60 * 60 * 1000
}

const EMPTY_FEED: Feed = { version: 1, affiliates: {}, funding: {}, app: {} }

const isText = (v: unknown): v is string => typeof v === 'string'
const isWebUrl = (v: unknown): v is string => {
  if (!isText(v)) return false
  try {
    const u = new URL(v)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

/**
 * The feed fields the window turns into text and links, only with the expected type: the affiliate offer only with an
 * http(s) address (a `javascript:` one would become a link), its texts only as text, `courses` only as `true`. The rest of the
 * feed is kept as it came.
 */
export function sanitizeFeed(f: Feed): Feed {
  let changed = false
  const drop = () => (changed = true)
  const a = f.affiliates as unknown
  let affiliates = f.affiliates
  if (a !== undefined) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) affiliates = (drop(), {})
    else {
      const copy = { ...(a as Record<string, unknown>) }
      for (const k of ['notice', 'noticeEn']) if (k in copy && !isText(copy[k])) (drop(), delete copy[k])
      if ('cloud' in copy) {
        const n = copy.cloud as Record<string, unknown> | null
        if (!n || typeof n !== 'object' || !isWebUrl(n.url)) (drop(), delete copy.cloud)
        else if ('name' in n && !isText(n.name)) copy.cloud = (drop(), { url: n.url })
      }
      affiliates = copy as Feed['affiliates']
    }
  }
  const badCourses = f.courses !== undefined && f.courses !== true
  const app = f.app as unknown
  const badThumbs = !!app && typeof app === 'object' && 'videoThumbnails' in app && (app as { videoThumbnails?: unknown }).videoThumbnails !== true
  // The feed's `github` through the core's rule (readGithubCounts): `repo` only as `owner/name`, counts only as whole numbers of 0 or more.
  const github = f.github === undefined ? undefined : (readGithubCounts(f.github) ?? undefined)
  const badGithub = f.github !== undefined && JSON.stringify(github) !== JSON.stringify(f.github)
  if (!changed && !badCourses && !badThumbs && !badGithub) return f
  const out: Feed = { ...f, affiliates }
  if (badCourses) delete out.courses
  if (badGithub) {
    // The repository link and its counts (community.md R10, R11): only `owner/name`, counts only as whole numbers of 0 or more.
    if (github) out.github = github
    else delete out.github
  }
  if (badThumbs) {
    // The thumbnails switch only as `true` (drawer-and-media.md R27): anything else is dropped, so it stays off.
    out.app = { ...f.app }
    delete out.app.videoThumbnails
  }
  return out
}

/** Site feed (agent version, affiliates and support): the one downloaded before or the one that came with the app, the newest. */
export function loadFeed(ctx: Pick<Ctx, 'feedCache'>, bundled: Feed | null = typeof __SA_FEED__ === 'undefined' ? null : __SA_FEED__): Feed {
  let cached = readJson<Feed | null>(ctx.feedCache, null)
  // A cache with an unreadable or future date would block every update: discards it.
  if (cached && (typeof cached !== 'object' || !validDate(cached.generatedAt))) cached = null
  if (cached && bundled) return sanitizeFeed(Date.parse(cached.generatedAt || '') >= Date.parse(bundled.generatedAt || '') ? cached : bundled)
  return sanitizeFeed(cached || bundled || EMPTY_FEED)
}

/** Downloads the site feed. Keeps it only if newer than the current one (a stale CDN cache does not go back in time). */
export async function refreshFeed(ctx: Pick<Ctx, 'feedCache'>, site: string | undefined, fetchImpl: FetchLike, current?: Feed | null): Promise<Feed | null> {
  if (!site || !httpsOrigin(site)) return null
  try {
    const text = await siteText(siteFile(site, 'app.json'), fetchImpl, (res) => readLimited(res, MAX_FEED_BYTES))
    if (text === null) return null
    const raw = JSON.parse(text) as Feed
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== 1) return null
    const generatedAt = Date.parse(raw.generatedAt || '')
    if (current?.generatedAt && validDate(current.generatedAt) && !(generatedAt > Date.parse(current.generatedAt))) return null
    if (generatedAt > Date.now() + 24 * 60 * 60 * 1000) return null
    const feed = sanitizeFeed(raw)
    writeJson(ctx.feedCache, feed)
    return feed
  } catch {
    return null
  }
}
