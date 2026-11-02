// Catálogo no app: carrega (cache, internet ou o que veio junto), traduz e liga o que está instalado aos itens.
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCatalogText, normalizeCatalog, indexCatalog } from '../../core/cli/catalog.mjs'
import { readJson, writeJson, repoFromUrl } from './files.mjs'
import { readFileSync, existsSync } from 'node:fs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const BUNDLED_CATALOG = join(HERE, '..', '..', 'core', 'catalog', 'catalog.json')
export const BUNDLED_FEED = join(HERE, '..', '..', 'core', 'app.json')

const time = (c) => Date.parse(c?.atualizadoEm || 0) || 0

// Usa o mais novo entre o que veio com o app e o que foi baixado antes.
export function loadCatalog(ctx) {
  let best = null
  for (const [file, origin] of [[BUNDLED_CATALOG, 'bundled'], [ctx.catalogCache, 'cache']]) {
    if (!existsSync(file)) continue
    try {
      const cat = normalizeCatalog(parseCatalogText(readFileSync(file, 'utf8'), file))
      if (!best || time(cat) > time(best.cat)) best = { cat, origin }
    } catch {}
  }
  if (!best) throw new Error('catálogo não encontrado')
  return best
}

// Baixa o catálogo do site. Guarda só se for válido e mais novo.
export async function refreshCatalog(ctx, current, fetchImpl) {
  const site = current?.site
  if (!site || !fetchImpl) return null
  try {
    const res = await fetchImpl(new URL('catalog.json', site.endsWith('/') ? site : site + '/').href, { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return null
    const text = await res.text()
    const cat = normalizeCatalog(parseCatalogText(text, 'site'))
    if (time(cat) <= time(current)) return null
    writeJson(ctx.catalogCache, JSON.parse(text))
    return cat
  } catch {
    return null
  }
}

// Item no idioma escolhido: troca os textos pelos do bloco "en" quando existem.
export function localize(m, lang) {
  if (lang !== 'en' || !m.en) return m
  const e = m.en
  return {
    ...m,
    name: e.name || m.name,
    sub: e.sub || m.sub,
    what: e.what || m.what,
    run: e.run || m.run,
    note: e.note || m.note,
    i: { ...m.i, ...(m.i.msg ? { msg: e.msg || m.i.msg } : {}), ...(m.i.msgWin ? { msgWin: e.msgWin || m.i.msgWin } : {}), ...(m.i.msgMac ? { msgMac: e.msgMac || m.i.msgMac } : {}) },
  }
}

const add = (map, k, v) => {
  if (!k) return
  if (!map.has(k)) map.set(k, new Set())
  map.get(k).add(v)
}

// Nome do conector em "claude mcp add [opções] NOME ...".
export function mcpNameFromCommand(cmd) {
  const t = String(cmd).split(/\s+/)
  const i = t.findIndex((x, n) => x === 'add' && t[n - 1] === 'mcp')
  if (i < 0) return null
  const withValue = new Set(['--scope', '-s', '--transport', '-t', '-e', '--env', '--header', '-H'])
  for (let n = i + 1; n < t.length; n++) {
    if (t[n] === '--') return null
    if (withValue.has(t[n])) {
      n++
      continue
    }
    if (t[n].startsWith('-')) continue
    return t[n]
  }
  return null
}

// Índices para reconhecer o que está no computador.
export function buildMatchIndex(cat) {
  const idx = { plugin: new Map(), pluginName: new Map(), mcp: new Map(), skill: new Map(), repo: new Map(), dir: new Map(), cmd: new Map(), npm: new Map(), mkt: new Map() }
  for (const m of cat.itens) {
    const i = m.i || {}
    const lines = [...(i.t === 'cmd' ? i.c : []), ...(i.t === 'repo' ? i.all || [] : []), i.msg || '', i.win || '', i.mac || '']
    for (const c of lines) {
      let r
      if ((r = /claude plugin install\s+([\w.-]+)@([\w.-]+)/.exec(c))) {
        add(idx.plugin, `${r[1]}@${r[2]}`, m.id)
        add(idx.pluginName, r[1], m.id)
      }
      if ((r = /plugin enable\s+([\w.-]+)@([\w.-]+)/.exec(c))) {
        add(idx.plugin, `${r[1]}@${r[2]}`, m.id)
        add(idx.pluginName, r[1], m.id)
      }
      if ((r = /claude plugin marketplace add\s+([\w.-]+\/[\w.-]+)/.exec(c))) add(idx.mkt, r[1].toLowerCase(), m.id)
      const mcp = /claude mcp add\b/.test(c) ? mcpNameFromCommand(c) : null
      if (mcp) add(idx.mcp, mcp, m.id)
      if ((r = /skills(?:@[\w.]+)? add\s+([\w.-]+\/[\w.-]+)/.exec(c))) {
        add(idx.repo, r[1].toLowerCase(), m.id)
        const s = /--skill\s+['"]?([\w.-]+)['"]?/.exec(c)
        if (s && s[1] !== '*') add(idx.skill, s[1], m.id)
      }
      if ((r = /npm (?:install|i) (?:-g|--global)\s+(@?[\w.-]+(?:\/[\w.-]+)?)/.exec(c))) add(idx.npm, r[1], m.id)
    }
    add(idx.repo, String(m.repo).toLowerCase(), m.id)
    if (i.url) add(idx.repo, repoFromUrl(i.url), m.id)
    if (i.t === 'repo' || i.t === 'pip') add(idx.dir, String(i.dir).toLowerCase(), m.id)
    if (i.t === 'skilldir') add(idx.skill, i.dir, m.id)
    for (const s of m.detect?.skills || []) add(idx.skill, s, m.id)
    for (const x of m.detect?.cmd || []) add(idx.cmd, x, m.id)
  }
  return idx
}

// Só devolve quando a resposta é única: melhor não reconhecer do que reconhecer errado.
export const one = (set) => (set && set.size === 1 ? [...set][0] : null)

export function loadFeed(ctx) {
  const cached = readJson(ctx.feedCache, null)
  const bundled = readJson(BUNDLED_FEED, null)
  if (cached && bundled) return Date.parse(cached.geradoEm || 0) >= Date.parse(bundled.geradoEm || 0) ? cached : bundled
  return cached || bundled || { versao: 1, patrocinios: [], afiliados: {}, pro: {}, apoio: {}, app: {} }
}

export async function refreshFeed(ctx, site, fetchImpl) {
  if (!site || !fetchImpl) return null
  try {
    const res = await fetchImpl(new URL('app.json', site.endsWith('/') ? site : site + '/').href, { signal: AbortSignal.timeout(15000) })
    if (!res.ok) return null
    const feed = await res.json()
    if (!feed || typeof feed !== 'object' || feed.versao !== 1) return null
    writeJson(ctx.feedCache, feed)
    return feed
  } catch {
    return null
  }
}

export { indexCatalog }
