// Confere se cada coisa instalada está em dia, tem atualização, foi descontinuada ou está parada.
import type { Catalog, CatalogItem } from '../shared/catalog.ts'
import type { Entry, StatusInfo } from '../shared/types.ts'
import type { Claude } from './claude.ts'
import type { ExecLike } from './exec.ts'
import { repoFromUrl } from './files.ts'

export const S = { OK: 'atualizado', UPDATE: 'atualizar', DEAD: 'descontinuado', STALE: 'parado', UNKNOWN: 'desconhecido' } as const
const YEAR = 365 * 864e5

/** "1.10.2" > "1.9.9". Ignora sufixos como "-beta". */
export function cmpVersion(a: string, b: string): number {
  const pa = String(a).split(/[^0-9]+/).filter(Boolean).map(Number)
  const pb = String(b).split(/[^0-9]+/).filter(Boolean).map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d > 0 ? 1 : -1
  }
  return 0
}

/** Plugin: compara a versão instalada com a do marketplace; sem versão, compara o commit. */
export function pluginStatus(entry: Pick<Entry, 'version' | 'commit'>, avail: { version?: string | null; source?: { sha?: string } } | null): StatusInfo | null {
  if (!avail) return null
  if (avail.version && entry.version) return cmpVersion(avail.version, entry.version) > 0 ? { status: S.UPDATE, latest: avail.version } : { status: S.OK, latest: avail.version }
  const sha = avail.source?.sha
  if (sha && entry.commit) return sha !== entry.commit ? { status: S.UPDATE, latest: sha.slice(0, 7) } : { status: S.OK }
  return null
}

/** Sinais do catálogo: projeto arquivado ou sem mudanças há mais de um ano. */
export function catalogStatus(item: Pick<CatalogItem, 'gh'> | null | undefined, now = Date.now()): StatusInfo | null {
  if (!item) return null
  if (item.gh?.arquivado) return { status: S.DEAD, reason: 'archived' }
  const push = Date.parse(item.gh?.push || '')
  if (push && now - push > YEAR) return { status: S.STALE, reason: 'stale', since: item.gh.push || undefined }
  return null
}

// O pior aviso ganha: descontinuado > tem atualização > parado > em dia > não sei.
const RANK: Record<string, number> = { [S.DEAD]: 4, [S.UPDATE]: 3, [S.STALE]: 2, [S.OK]: 1, [S.UNKNOWN]: 0 }
export const worst = (a: StatusInfo | null | undefined, b: StatusInfo | null | undefined) => ((RANK[b?.status || ''] ?? -1) > (RANK[a?.status || ''] ?? -1) ? b : a)

export const httpsRemote = (url: string | null | undefined) => {
  const repo = repoFromUrl(url)
  return repo ? `https://github.com/${repo}` : /^https:\/\//.test(url || '') ? url! : null
}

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

export function createUpdater({ claude, exec }: { claude: Pick<Claude, 'refreshMarketplaces' | 'marketplaceLatest'>; exec: ExecLike }) {
  async function remoteHead(url: string) {
    const r = await exec.tool('git', ['ls-remote', url, 'HEAD'], { timeout: 25000 })
    return /^([0-9a-f]{40})\s+HEAD/m.exec(r.out || '')?.[1] || null
  }

  /** entries = lista do scanner; onProgress recebe {done, total, label}. */
  async function check(entries: Entry[], cat: Catalog, { onProgress = () => {}, refresh = true, now = Date.now() }: { onProgress?: (p: CheckProgress) => void; refresh?: boolean; now?: number } = {}) {
    const byId = Object.fromEntries(cat.itens.map((m) => [m.id, m]))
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
      if (refresh) await claude.refreshMarketplaces()
      for (const e of plugins) {
        put(e, pluginStatus(e, claude.marketplaceLatest(e.id)))
        tick(e.name)
      }
    }

    const git = entries.filter((e) => (e.source === 'skill' || e.source === 'folder') && e.commit && httpsRemote(e.remote))
    await pool(git, 4, async (e) => {
      const head = await remoteHead(httpsRemote(e.remote)!)
      if (head) put(e, head === e.commit ? { status: S.OK } : { status: S.UPDATE, latest: head.slice(0, 7) })
      tick(e.name)
    })

    const npm = entries.filter((e) => e.npm)
    if (npm.length) {
      const r = await exec.tool('npm', ['outdated', '-g', '--json'], { timeout: 60000 })
      let data: Record<string, { current?: string; latest?: string }> = {}
      try {
        data = JSON.parse(r.out || '{}')
      } catch {
        // npm sem resposta: tudo em dia
      }
      for (const e of npm) {
        const d = data[e.npm!]
        put(e, d && d.latest && d.current !== d.latest ? { status: S.UPDATE, latest: d.latest } : { status: S.OK })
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
