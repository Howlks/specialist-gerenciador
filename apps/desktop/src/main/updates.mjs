// Confere se cada coisa instalada está em dia, tem atualização, foi descontinuada ou está parada.
import { repoFromUrl } from './files.mjs'

export const S = { OK: 'atualizado', UPDATE: 'atualizar', DEAD: 'descontinuado', STALE: 'parado', UNKNOWN: 'desconhecido' }
const YEAR = 365 * 864e5

// "1.10.2" > "1.9.9". Ignora sufixos como "-beta".
export function cmpVersion(a, b) {
  const pa = String(a).split(/[^0-9]+/).filter(Boolean).map(Number)
  const pb = String(b).split(/[^0-9]+/).filter(Boolean).map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d > 0 ? 1 : -1
  }
  return 0
}

// Plugin: compara a versão instalada com a do marketplace; sem versão, compara o commit.
export function pluginStatus(entry, avail) {
  if (!avail) return null
  if (avail.version && entry.version) {
    return cmpVersion(avail.version, entry.version) > 0 ? { status: S.UPDATE, latest: avail.version } : { status: S.OK, latest: avail.version }
  }
  const sha = avail.source?.sha
  if (sha && entry.commit) return sha !== entry.commit ? { status: S.UPDATE, latest: sha.slice(0, 7) } : { status: S.OK }
  return null
}

// Sinais do catálogo: projeto arquivado ou sem mudanças há mais de um ano.
export function catalogStatus(item, now = Date.now()) {
  if (!item) return null
  if (item.gh?.arquivado) return { status: S.DEAD, reason: 'archived' }
  const push = Date.parse(item.gh?.push || '')
  if (push && now - push > YEAR) return { status: S.STALE, reason: 'stale', since: item.gh.push }
  return null
}

// O pior aviso ganha: descontinuado > tem atualização > parado > em dia > não sei.
const RANK = { [S.DEAD]: 4, [S.UPDATE]: 3, [S.STALE]: 2, [S.OK]: 1, [S.UNKNOWN]: 0 }
export const worst = (a, b) => ((RANK[b?.status] ?? -1) > (RANK[a?.status] ?? -1) ? b : a)

export const httpsRemote = (url) => {
  const repo = repoFromUrl(url)
  return repo ? `https://github.com/${repo}` : /^https:\/\//.test(url || '') ? url : null
}

async function pool(list, size, fn) {
  let i = 0
  const run = async () => {
    while (i < list.length) {
      const item = list[i++]
      await fn(item)
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, list.length) }, run))
}

export function createUpdater({ claude, exec }) {
  async function remoteHead(url) {
    const r = await exec.tool('git', ['ls-remote', url, 'HEAD'], { timeout: 25000 })
    const m = /^([0-9a-f]{40})\s+HEAD/m.exec(r.out || '')
    return m ? m[1] : null
  }

  // entries = lista do scanner; cat = catálogo; onProgress recebe {done, total, label}.
  async function check(entries, cat, { onProgress = () => {}, refresh = true, now = Date.now() } = {}) {
    const byId = Object.fromEntries(cat.itens.map((m) => [m.id, m]))
    const out = {}
    const at = new Date(now).toISOString()
    const put = (e, r) => {
      if (r) out[e.key] = { ...worst(out[e.key], r), checkedAt: at }
    }
    const total = entries.length
    let done = 0
    const tick = (label) => onProgress({ done: ++done, total, label })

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
      const head = await remoteHead(httpsRemote(e.remote))
      if (head) put(e, head === e.commit ? { status: S.OK } : { status: S.UPDATE, latest: head.slice(0, 7) })
      tick(e.name)
    })

    const npm = entries.filter((e) => e.npm)
    if (npm.length) {
      const r = await exec.tool('npm', ['outdated', '-g', '--json'], { timeout: 60000 })
      let data = {}
      try {
        data = JSON.parse(r.out || '{}')
      } catch {}
      for (const e of npm) {
        const d = data[e.npm]
        put(e, d && d.latest && d.current !== d.latest ? { status: S.UPDATE, latest: d.latest } : { status: S.OK })
        tick(e.name)
      }
    }

    for (const e of entries) {
      if (e.source === 'mcp' && e.alwaysLatest) put(e, { status: S.OK, reason: 'latest' })
      put(e, catalogStatus(byId[e.itemId], now))
      if (!out[e.key]) put(e, { status: S.UNKNOWN })
    }
    onProgress({ done: total, total, label: '' })
    return out
  }

  return { check, remoteHead }
}

export function summarize(statuses) {
  const n = { [S.OK]: 0, [S.UPDATE]: 0, [S.DEAD]: 0, [S.STALE]: 0, [S.UNKNOWN]: 0 }
  for (const s of Object.values(statuses || {})) n[s.status] = (n[s.status] || 0) + 1
  return n
}
