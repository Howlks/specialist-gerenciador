// Checks whether each installed thing is up to date, has an update, was discontinued or is stale.
import { PIN_COMMITS, pinnedCommit, pinnedNpm } from '@specialist-agent/core/pinning'
import { offerRuns } from '@specialist-agent/core/node/plugin-offer'
import type { Catalog, CatalogItem } from '../shared/catalog.ts'
import type { Entry, StatusInfo } from '../shared/types.ts'
import type { Claude } from './claude.ts'
import type { ExecLike } from './exec.ts'
import { repoFromUrl } from '@specialist-agent/core/catalog-links'

export const S = { OK: 'current', UPDATE: 'update', DEAD: 'discontinued', STALE: 'stale', UNKNOWN: 'unknown' } as const

const STATUSES: readonly string[] = Object.values(S)

/**
 * The saved statuses (status.json, `{ version: 1, items }`). Another format (an older version's, a hand edit) counts as empty,
 * and an item whose status is not one of S is left out: the next check writes it again.
 */
export function readStatuses(raw: unknown): Record<string, StatusInfo> {
  const items = (raw as { version?: unknown; items?: unknown } | null)?.items
  if ((raw as { version?: unknown } | null)?.version !== 1 || !items || typeof items !== 'object' || Array.isArray(items)) return {}
  const out: Record<string, StatusInfo> = {}
  for (const [k, v] of Object.entries(items)) if (v && typeof v === 'object' && STATUSES.includes((v as StatusInfo).status)) out[k] = v as StatusInfo
  return out
}
const YEAR = 365 * 864e5

const PRE_RELEASE = new Set(['a', 'alpha', 'b', 'beta', 'c', 'rc', 'pre', 'preview', 'dev', 'canary', 'nightly', 'snapshot'])
const POST_RELEASE = new Set(['post', 'p', 'r', 'rev'])

/**
 * The numbers of a version and the suffix that comes after them ("v1.0.0-rc.1+abc" becomes [1, 0, 0] and ["rc", "1"]).
 * tipo: -1 pre-release (marked by "-" or by alpha, beta, rc, dev...), 1 post-release (post, p, r, rev or another suffix
 * without "-": "1.0.0.post1", "1.0.0_1"), 0 the final (no suffix).
 */
function versionParts(v: string) {
  const s = String(v).trim().replace(/^\D+/, '').replace(/\+.*$/, '')
  const nums = /^[\d.]*/.exec(s)![0]
  const rest = s.slice(nums.length)
  const pre = rest.match(/\d+|[a-z]+/gi) || []
  const mark = (pre[0] || '').toLowerCase()
  const kind = !pre.length ? 0 : POST_RELEASE.has(mark) ? 1 : rest.startsWith('-') || PRE_RELEASE.has(mark) ? -1 : 1
  return { nums: nums.split('.').filter(Boolean).map(Number), pre, kind }
}

/** One part of the suffix (pre- or post-release): number with number by value, number before word, word with word alphabetically. */
function comparePart(x: string, y: string): number {
  const nx = /^\d+$/.test(x)
  const ny = /^\d+$/.test(y)
  if (nx && ny) return Math.sign(Number(x) - Number(y))
  if (nx !== ny) return nx ? -1 : 1
  const a = x.toLowerCase()
  const b = y.toLowerCase()
  return a === b ? 0 : a < b ? -1 : 1
}

/** "1.10.2" > "1.9.9". The pre-release comes before the final and the post-release after: "1.0.0-rc.1" < "1.0.0" < "1.0.0.post1". */
export function cmpVersion(a: string, b: string): number {
  const pa = versionParts(a)
  const pb = versionParts(b)
  for (let i = 0; i < Math.max(pa.nums.length, pb.nums.length); i++) {
    const d = (pa.nums[i] || 0) - (pb.nums[i] || 0)
    if (d) return d > 0 ? 1 : -1
  }
  // Same numbers: pre-release, then the final, then the post-release. Of the same type, part by part.
  if (pa.kind !== pb.kind) return Math.sign(pa.kind - pb.kind)
  if (!pa.kind) return 0
  for (let i = 0; i < Math.min(pa.pre.length, pb.pre.length); i++) {
    const d = comparePart(pa.pre[i]!, pb.pre[i]!)
    if (d) return d
  }
  return Math.sign(pa.pre.length - pb.pre.length)
}

/** Plugin: compares the installed version with the marketplace one; without a version, compares the commit. */
export function pluginStatus(entry: Pick<Entry, 'version' | 'commit'>, avail: { version?: string | null; source?: { sha?: string }; mark?: string; runs?: string[] | null | undefined } | null): StatusInfo | null {
  if (!avail) return null
  const mark = { ...(avail.mark ? { mark: avail.mark } : {}), ...(avail.runs !== undefined ? { runs: avail.runs } : {}) }
  if (avail.version && entry.version) return cmpVersion(avail.version, entry.version) > 0 ? { status: S.UPDATE, latest: avail.version, ...mark } : { status: S.OK, latest: avail.version }
  const sha = avail.source?.sha
  if (sha && entry.commit) return sha !== entry.commit ? { status: S.UPDATE, latest: sha.slice(0, 7), ...mark } : { status: S.OK }
  return null
}

/** Catalog signals: project archived or without changes for more than a year. */
export function catalogStatus(item: Pick<CatalogItem, 'gh'> | null | undefined, now = Date.now()): StatusInfo | null {
  if (!item) return null
  if (item.gh?.archived) return { status: S.DEAD, reason: 'archived' }
  const push = Date.parse(item.gh?.push || '')
  if (push && now - push > YEAR) return { status: S.STALE, reason: 'stale', since: item.gh.push || undefined }
  return null
}

// The worst warning wins: discontinued > has update > stale > up to date > unknown.
const RANK: Record<string, number> = { [S.DEAD]: 4, [S.UPDATE]: 3, [S.STALE]: 2, [S.OK]: 1, [S.UNKNOWN]: 0 }
export const worst = (a: StatusInfo | null | undefined, b: StatusInfo | null | undefined) => ((RANK[b?.status || ''] ?? -1) > (RANK[a?.status || ''] ?? -1) ? b : a)

export const httpsRemote = (url: string | null | undefined) => {
  const repo = repoFromUrl(url)
  return repo ? `https://github.com/${repo}` : /^https:\/\//.test(url || '') ? url! : null
}

/**
 * The released commit a skill or folder follows (update-check.md R23): its catalog item installs security.commit
 * (pinnedCommit) and its remote is that item's repository. Otherwise null, and the check goes back to the remote HEAD.
 */
export function releasedCommit(e: Pick<Entry, 'source' | 'remote'>, m: CatalogItem | null | undefined): string | null {
  if ((e.source !== 'skill' && e.source !== 'folder') || !m || !PIN_COMMITS) return null
  const commit = pinnedCommit(m)
  return commit && repoFromUrl(e.remote) === m.repo.toLowerCase() ? commit : null
}

/** The version the catalog fixes for a thing: the released commit or the exact npm version (update-check.md R23, R24). */
export const fixedVersion = (e: Pick<Entry, 'source' | 'remote' | 'npm'>, m: CatalogItem | null | undefined): string | null => (e.npm ? pinnedNpm(m, e.npm) : releasedCommit(e, m))

/** The marketplace of a plugin ("name@marketplace"). */
const marketplaceOf = (id: string) => id.split('@')[1] || null

async function pool<T>(list: T[], size: number, fn: (item: T) => Promise<void>) {
  let i = 0
  const run = async () => {
    while (i < list.length) await fn(list[i++]!)
  }
  await Promise.all(Array.from({ length: Math.min(size, list.length) }, run))
}

export interface CheckProgress {
  done: number
  total: number
  label: string
}

/**
 * The output of `npm outdated -g --json`, or null when it is not valid: no npm, killed (timeout, cancelled) or no JSON.
 * With an outdated package npm exits with code 1; empty output only counts with code 0 (nothing outdated).
 */
export function npmOutdated(r: { code: number | null; out?: string; missing?: boolean }): Record<string, { current?: string; latest?: string }> | null {
  if (r.missing || (r.code !== 0 && r.code !== 1)) return null
  const out = (r.out || '').trim()
  if (!out) return r.code === 0 ? {} : null
  try {
    const data = JSON.parse(out) as unknown
    return data && typeof data === 'object' && !Array.isArray(data) && !('error' in data) ? (data as Record<string, { current?: string; latest?: string }>) : null
  } catch {
    return null
  }
}

export function createUpdater({ claude, exec }: { claude: Pick<Claude, 'refreshMarketplaces' | 'marketplaceLatest'>; exec: ExecLike }) {
  /** The remote HEAD commit, or the reason for not knowing: no git (`no-git`) or no answer (`git-failed`). */
  async function remoteHeadOrReason(url: string): Promise<{ head: string } | { reason: string }> {
    const r = await exec.tool('git', ['ls-remote', url, 'HEAD'], { timeout: 25000 })
    if (r.missing) return { reason: 'no-git' }
    const head = /^([0-9a-f]{40})\s+HEAD/m.exec(r.out || '')?.[1]
    return head ? { head } : { reason: 'git-failed' }
  }
  async function remoteHead(url: string) {
    const r = await remoteHeadOrReason(url)
    return 'head' in r ? r.head : null
  }

  /** entries = scanner list; onProgress receives {done, total, label}. */
  async function check(entries: Entry[], cat: Catalog, { onProgress = () => {}, refresh = true, now = Date.now() }: { onProgress?: (p: CheckProgress) => void; refresh?: boolean; now?: number } = {}) {
    const byId = Object.fromEntries(cat.items.map((m) => [m.id, m]))
    const out: Record<string, StatusInfo> = {}
    const at = new Date(now).toISOString()
    const put = (e: Entry, r: StatusInfo | null) => {
      const w = r ? worst(out[e.key], r) : null
      if (w) out[e.key] = { ...w, checkedAt: at }
    }
    const total = entries.length
    let done = 0
    const tick = (label: string) => onProgress({ done: ++done, total, label })

    const plugins = entries.filter((e) => e.source === 'plugin' && e.can.update)
    if (plugins.length) {
      onProgress({ done, total, label: 'marketplaces' })
      // A marketplace that did not update (no claude or with the command failing): the computer's copy may be old.
      // It still shows a new version it already knows, but does not guarantee the plugin is up to date. Each marketplace
      // separately, one at a time (claude writes the marketplace list): one that fails does not leave the others' plugins unchecked.
      const old = new Map<string, string>()
      if (refresh) {
        const mkts = [...new Set(plugins.map((e) => marketplaceOf(e.id)).filter((m): m is string => !!m && m !== 'builtin' && m !== 'skills-dir'))]
        for (const mkt of mkts) {
          const r = await claude.refreshMarketplaces(mkt)
          if (r.missing) {
            for (const m of mkts) old.set(m, 'no-claude')
            break
          }
          if (!r.ok) old.set(mkt, 'marketplace-failed')
        }
      }
      for (const e of plugins) {
        const offer = claude.marketplaceLatest(e.id)
        const s = pluginStatus(e, offer && { ...offer, runs: offerRuns(offer, cat.items) })
        const reason = old.get(marketplaceOf(e.id) || '')
        put(e, reason && s?.status !== S.UPDATE ? { status: S.UNKNOWN, reason: reason } : s)
        tick(e.name)
      }
    }

    // An item of a newer app is not compared: its released commit is one this version does not install (R26 of catalog-validate-download.md).
    const git = entries.filter((e) => !e.newer && (e.source === 'skill' || e.source === 'folder') && e.commit && httpsRemote(e.remote))
    // A folder of an item with a released commit compares with it, without the network (R23): even a newer HEAD goes back to it.
    const released = new Map(git.map((e) => [e, releasedCommit(e, byId[e.itemId || ''])] as const))
    for (const e of git) {
      const commit = released.get(e)
      if (!commit) continue
      put(e, e.commit!.toLowerCase() === commit ? { status: S.OK } : { status: S.UPDATE, latest: commit.slice(0, 7) })
      tick(e.name)
    }
    await pool(git.filter((e) => !released.get(e)), 4, async (e) => {
      const r = await remoteHeadOrReason(httpsRemote(e.remote)!)
      if ('head' in r) put(e, r.head === e.commit ? { status: S.OK } : { status: S.UPDATE, latest: r.head.slice(0, 7), commit: r.head })
      else put(e, { status: S.UNKNOWN, reason: r.reason })
      tick(e.name)
    })

    // A program the catalog installs in an exact version goes to that one, never past it (R24): nothing to ask npm.
    const pins = new Map(entries.flatMap((e) => (e.npm && !e.newer ? [[e, pinnedNpm(byId[e.itemId || ''], e.npm)] as const] : [])))
    for (const [e, pin] of pins) {
      if (!pin) continue
      put(e, !e.version ? { status: S.UNKNOWN } : cmpVersion(pin, e.version) > 0 ? { status: S.UPDATE, latest: pin } : { status: S.OK })
      tick(e.name)
    }
    const npm = entries.filter((e) => e.npm && !e.newer && !pins.get(e))
    if (npm.length) {
      const r = await exec.tool('npm', ['outdated', '-g', '--json'], { timeout: 60000 })
      const data = npmOutdated(r)
      // Without a valid answer, it cannot say it is up to date: stays unknown, with the reason.
      const failure: StatusInfo | null = data ? null : { status: S.UNKNOWN, reason: r.missing ? 'no-npm' : 'npm-failed' }
      for (const e of npm) {
        const d = data?.[e.npm!]
        put(e, failure || (d && d.latest && d.current !== d.latest ? { status: S.UPDATE, latest: d.latest } : { status: S.OK }))
        tick(e.name)
      }
    }

    for (const e of entries) {
      if (e.source === 'mcp' && e.alwaysLatest) put(e, { status: S.OK, reason: 'latest' })
      put(e, catalogStatus(byId[e.itemId || ''], now))
      if (!out[e.key]) put(e, { status: S.UNKNOWN })
    }
    onProgress({ done: total, total, label: '' })
    return out
  }

  return { check, remoteHead }
}
