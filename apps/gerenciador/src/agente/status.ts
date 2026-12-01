// Confere se cada coisa instalada está em dia, tem atualização, foi descontinuada ou está parada.
import type { Catalog, CatalogItem } from '../shared/catalog.ts'
import type { Entry, StatusInfo } from '../shared/types.ts'
import type { Claude } from './claude.ts'
import type { ExecLike } from './exec.ts'
import { repoFromUrl } from './files.ts'

export const S = { OK: 'atualizado', UPDATE: 'atualizar', DEAD: 'descontinuado', STALE: 'parado', UNKNOWN: 'desconhecido' } as const
const YEAR = 365 * 864e5

const PRE_VERSAO = new Set(['a', 'alpha', 'b', 'beta', 'c', 'rc', 'pre', 'preview', 'dev', 'canary', 'nightly', 'snapshot'])
const POS_VERSAO = new Set(['post', 'p', 'r', 'rev'])

/**
 * Os números de uma versão e o sufixo que vem depois deles ("v1.0.0-rc.1+abc" vira [1, 0, 0] e ["rc", "1"]).
 * tipo: -1 pré-versão (marcada por "-" ou por alpha, beta, rc, dev…), 1 pós-versão (post, p, r, rev ou outro sufixo
 * sem "-": "1.0.0.post1", "1.0.0_1"), 0 a final (sem sufixo).
 */
function partesVersao(v: string) {
  const s = String(v).trim().replace(/^\D+/, '').replace(/\+.*$/, '')
  const nums = /^[\d.]*/.exec(s)![0]
  const resto = s.slice(nums.length)
  const pre = resto.match(/\d+|[a-z]+/gi) || []
  const marca = (pre[0] || '').toLowerCase()
  const tipo = !pre.length ? 0 : POS_VERSAO.has(marca) ? 1 : resto.startsWith('-') || PRE_VERSAO.has(marca) ? -1 : 1
  return { nums: nums.split('.').filter(Boolean).map(Number), pre, tipo }
}

/** Uma parte do sufixo (pré ou pós-versão): número com número pelo valor, número antes de palavra, palavra com palavra pelo alfabeto. */
function cmpParte(x: string, y: string): number {
  const nx = /^\d+$/.test(x)
  const ny = /^\d+$/.test(y)
  if (nx && ny) return Math.sign(Number(x) - Number(y))
  if (nx !== ny) return nx ? -1 : 1
  const a = x.toLowerCase()
  const b = y.toLowerCase()
  return a === b ? 0 : a < b ? -1 : 1
}

/** "1.10.2" > "1.9.9". A pré-versão vem antes da final e a pós-versão depois: "1.0.0-rc.1" < "1.0.0" < "1.0.0.post1". */
export function cmpVersion(a: string, b: string): number {
  const pa = partesVersao(a)
  const pb = partesVersao(b)
  for (let i = 0; i < Math.max(pa.nums.length, pb.nums.length); i++) {
    const d = (pa.nums[i] || 0) - (pb.nums[i] || 0)
    if (d) return d > 0 ? 1 : -1
  }
  // Mesmos números: pré-versão, depois a final, depois a pós-versão. Do mesmo tipo, parte a parte.
  if (pa.tipo !== pb.tipo) return Math.sign(pa.tipo - pb.tipo)
  if (!pa.tipo) return 0
  for (let i = 0; i < Math.min(pa.pre.length, pb.pre.length); i++) {
    const d = cmpParte(pa.pre[i]!, pb.pre[i]!)
    if (d) return d
  }
  return Math.sign(pa.pre.length - pb.pre.length)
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

/** O marketplace de um plugin ("nome@marketplace"). */
const marketplaceDe = (id: string) => id.split('@')[1] || null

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
 * A saída do `npm outdated -g --json`, ou null quando ela não vale: sem npm, morto (timeout, cancelado) ou sem JSON.
 * Com pacote desatualizado o npm sai com código 1; saída vazia só vale com código 0 (nada desatualizado).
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
  /** O commit do HEAD remoto, ou o motivo de não saber: sem git (`no-git`) ou sem resposta (`git-failed`). */
  async function remoteHeadOuMotivo(url: string): Promise<{ head: string } | { reason: string }> {
    const r = await exec.tool('git', ['ls-remote', url, 'HEAD'], { timeout: 25000 })
    if (r.missing) return { reason: 'no-git' }
    const head = /^([0-9a-f]{40})\s+HEAD/m.exec(r.out || '')?.[1]
    return head ? { head } : { reason: 'git-failed' }
  }
  async function remoteHead(url: string) {
    const r = await remoteHeadOuMotivo(url)
    return 'head' in r ? r.head : null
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
      // Marketplace que não se atualizou (sem o claude ou com o comando falhando): a cópia do computador pode estar velha.
      // Ela ainda mostra uma versão nova que já conhece, mas não garante que o plugin está em dia. Cada marketplace à
      // parte, um por vez (o claude grava a lista dos marketplaces): um que falha não deixa os plugins dos outros sem verificar.
      const velho = new Map<string, string>()
      if (refresh) {
        const mkts = [...new Set(plugins.map((e) => marketplaceDe(e.id)).filter((m): m is string => !!m && m !== 'builtin' && m !== 'skills-dir'))]
        for (const mkt of mkts) {
          const r = await claude.refreshMarketplaces(mkt)
          if (r.missing) {
            for (const m of mkts) velho.set(m, 'no-claude')
            break
          }
          if (!r.ok) velho.set(mkt, 'marketplace-failed')
        }
      }
      for (const e of plugins) {
        const s = pluginStatus(e, claude.marketplaceLatest(e.id))
        const motivo = velho.get(marketplaceDe(e.id) || '')
        put(e, motivo && s?.status !== S.UPDATE ? { status: S.UNKNOWN, reason: motivo } : s)
        tick(e.name)
      }
    }

    const git = entries.filter((e) => (e.source === 'skill' || e.source === 'folder') && e.commit && httpsRemote(e.remote))
    await pool(git, 4, async (e) => {
      const r = await remoteHeadOuMotivo(httpsRemote(e.remote)!)
      if ('head' in r) put(e, r.head === e.commit ? { status: S.OK } : { status: S.UPDATE, latest: r.head.slice(0, 7) })
      else put(e, { status: S.UNKNOWN, reason: r.reason })
      tick(e.name)
    })

    const npm = entries.filter((e) => e.npm)
    if (npm.length) {
      const r = await exec.tool('npm', ['outdated', '-g', '--json'], { timeout: 60000 })
      const data = npmOutdated(r)
      // Sem resposta que valha, não dá para dizer que está em dia: fica desconhecido, com o motivo.
      const falha: StatusInfo | null = data ? null : { status: S.UNKNOWN, reason: r.missing ? 'no-npm' : 'npm-failed' }
      for (const e of npm) {
        const d = data?.[e.npm!]
        put(e, falha || (d && d.latest && d.current !== d.latest ? { status: S.UPDATE, latest: d.latest } : { status: S.OK }))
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
