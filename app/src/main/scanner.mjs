// Descobre o que está instalado no computador e liga cada coisa ao item do catálogo.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { listDirs, readGitInfo, repoFromUrl, readJson } from './files.mjs'
import { buildMatchIndex, one } from './catalog.mjs'

const expand = (p, ctx) =>
  String(p)
    .replace(/^~(?=$|[\\/])/, ctx.home)
    .replace(/%([A-Z_]+)%/gi, (_, k) => ctx.env[k] || ctx.env[k.toUpperCase()] || '')
    .replace(/\$\{?([A-Z_]+)\}?/g, (_, k) => ctx.env[k] || '')

// Item do catálogo para um plugin "nome@marketplace". Se o marketplace for outro, aceita pelo nome quando não há dúvida.
function pluginItem(idx, id) {
  const [name] = id.split('@')
  return one(idx.plugin.get(id)) || one(idx.pluginName.get(name))
}

export function createScanner(ctx, { claude, exec }) {
  let idx = null
  let idxFor = null
  const index = (cat) => {
    if (idxFor !== cat) {
      idx = buildMatchIndex(cat)
      idxFor = cat
    }
    return idx
  }

  async function plugins(cat, byId) {
    const { plugins: list, cli } = await claude.listPlugins()
    const mkts = claude.marketplaces()
    const out = list.map((p) => {
      const [name, mkt] = p.id.split('@')
      const itemId = pluginItem(index(cat), p.id)
      const m = itemId ? byId[itemId] : null
      const inv = p.installPath ? claude.inventory(p.installPath) : {}
      const src = mkts[mkt]?.source || {}
      return {
        key: 'plugin:' + p.id,
        source: 'plugin',
        id: p.id,
        name: m ? (list.filter((x) => pluginItem(index(cat), x.id) === itemId).length > 1 ? `${m.name} · ${name}` : m.name) : inv.name || name,
        itemId,
        kind: mkt === 'skills-dir' ? 'skill' : m?.kind || 'plugin',
        enabled: p.enabled !== false,
        version: p.version || null,
        commit: p.gitCommitSha || null,
        path: p.installPath || null,
        scope: p.scope || 'user',
        marketplace: mkt || null,
        remote: src.repo ? `https://github.com/${src.repo}` : src.url || null,
        installedAt: p.installedAt || null,
        updatedAt: p.lastUpdated || null,
        description: inv.description || null,
        inventory: { skills: inv.skills || [], commands: inv.commands || [], agents: inv.agents || [], mcp: inv.mcp || [] },
        can: { toggle: true, update: mkt !== 'builtin' && mkt !== 'skills-dir', remove: mkt !== 'builtin', open: !!p.installPath },
      }
    })
    return { list: out, cli }
  }

  function skills(cat, byId) {
    return claude.listSkills().map((s) => {
      const repo = repoFromUrl(s.git?.url)
      const itemId = one(index(cat).skill.get(s.name)) || (repo ? one(index(cat).repo.get(repo)) : null)
      const m = itemId ? byId[itemId] : null
      return {
        key: 'skill:' + s.name,
        source: 'skill',
        id: s.name,
        name: s.title && s.title !== s.name ? s.title : m && one(index(cat).skill.get(s.name)) ? m.name : s.name,
        itemId,
        kind: 'skill',
        enabled: s.enabled,
        version: null,
        commit: s.git?.commit || null,
        path: s.dir,
        remote: s.git?.url || null,
        description: s.description,
        tokens: Math.round((s.description || '').length / 4) + 20,
        can: { toggle: true, update: !!s.git?.url, remove: true, open: true },
      }
    })
  }

  function mcps(cat, byId) {
    return claude.listMcp().map((s) => {
      const itemId = one(index(cat).mcp.get(s.name))
      const c = s.config || {}
      const latest = /@latest\b/.test([c.command, ...(c.args || [])].join(' '))
      return {
        key: 'mcp:' + s.name,
        source: 'mcp',
        id: s.name,
        name: itemId ? byId[itemId].name : s.name,
        itemId,
        kind: 'mcp',
        enabled: s.enabled,
        version: latest ? 'latest' : null,
        transport: c.type || (c.url ? 'http' : 'stdio'),
        description: c.url || [c.command, ...(c.args || [])].filter(Boolean).join(' '),
        alwaysLatest: latest || !!c.url,
        can: { toggle: true, update: false, remove: true, open: false },
      }
    })
  }

  function folders(cat, byId) {
    return listDirs(ctx.base).map((d) => {
      const path = join(ctx.base, d)
      const git = readGitInfo(path)
      const itemId = one(index(cat).dir.get(d.toLowerCase())) || (git?.url ? one(index(cat).repo.get(repoFromUrl(git.url))) : null)
      const m = itemId ? byId[itemId] : null
      return {
        key: 'folder:' + d,
        source: 'folder',
        id: d,
        name: m ? m.name : d,
        itemId,
        kind: m?.kind || 'app',
        enabled: null,
        commit: git?.commit || null,
        path,
        remote: git?.url || null,
        venv: existsSync(join(path, '.venv')),
        can: { toggle: false, update: !!git?.url || m?.i?.t === 'pip', remove: true, open: true },
      }
    })
  }

  async function programs(cat, byId, known) {
    const out = []
    const seen = new Set(known)
    const push = (itemId, extra) => {
      if (!itemId || seen.has(itemId)) return
      seen.add(itemId)
      const m = byId[itemId]
      out.push({ key: 'program:' + itemId, source: 'program', id: itemId, name: m.name, itemId, kind: m.kind, enabled: null, can: { toggle: false, update: m.i.t === 'one' || !!extra.npm, remove: !!extra.npm, open: !!extra.path }, ...extra })
    }
    for (const [cmd, ids] of index(cat).cmd) {
      const found = exec.which(cmd)
      if (found) push(one(ids), { path: found, command: cmd })
    }
    for (const m of cat.itens) {
      for (const p of m.detect?.paths?.[ctx.os] || []) {
        const full = expand(p, ctx)
        if (existsSync(full)) push(m.id, { path: full })
      }
    }
    if (index(cat).npm.size && exec.has('npm')) {
      const r = await exec.tool('npm', ['ls', '-g', '--depth=0', '--json'], { timeout: 30000 })
      let deps = {}
      try {
        deps = JSON.parse(r.out || '{}').dependencies || {}
      } catch {}
      for (const [pkg, ids] of index(cat).npm) if (deps[pkg]) push(one(ids), { npm: pkg, version: deps[pkg].version || null })
    }
    return out
  }

  // Lista completa. registry = o que o app instalou ou a pessoa marcou como "já tenho".
  async function scan(cat, registry = {}) {
    const byId = Object.fromEntries(cat.itens.map((m) => [m.id, m]))
    const p = await plugins(cat, byId)
    const list = [...p.list, ...skills(cat, byId), ...mcps(cat, byId), ...folders(cat, byId)]
    const known = new Set(list.map((e) => e.itemId).filter(Boolean))
    list.push(...(await programs(cat, byId, known)))
    for (const e of list) if (e.itemId) known.add(e.itemId)
    for (const [itemId, rec] of Object.entries(registry.items || {})) {
      if (known.has(itemId) || !byId[itemId]) continue
      const m = byId[itemId]
      list.push({ key: 'manual:' + itemId, source: 'manual', id: itemId, name: m.name, itemId, kind: m.kind, enabled: null, installedAt: rec.at || null, marked: true, can: { toggle: false, update: false, remove: true, open: false } })
    }
    return { entries: list, claudeCli: p.cli, scannedAt: new Date().toISOString() }
  }

  return { scan, index }
}

export const readRegistry = (ctx) => readJson(ctx.registryFile, { versao: 1, items: {} }) || { versao: 1, items: {} }
