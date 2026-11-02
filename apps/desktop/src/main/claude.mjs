// Tudo o que o app faz no Claude Code: plugins, mods, skills e conectores MCP.
// Usa a linha de comando oficial (claude plugin ..., claude mcp ...) e, se ela faltar, os arquivos.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, writeJson, listDirs, readFrontmatter, moveDir, isDir, readGitInfo, isLink, realPath } from './files.mjs'

// A saída JSON às vezes vem com avisos antes. Pega do primeiro [ ou { até o fim.
export function parseJsonOut(text) {
  const s = String(text || '')
  for (const open of ['[', '{']) {
    const i = s.indexOf(open)
    if (i < 0) continue
    try {
      return JSON.parse(s.slice(i))
    } catch {}
  }
  const last = s.trim().split('\n').pop()
  try {
    return JSON.parse(last)
  } catch {
    return null
  }
}

// "Always-on:   ~1.2k tok" → 1200
export function parseTokenCost(text) {
  const m = /Always-on:\s*~?\s*([\d.,]+)\s*(k)?\s*tok/i.exec(String(text || ''))
  if (!m) return null
  const n = parseFloat(m[1].replace(/,/g, ''))
  return Math.round(m[2] ? n * 1000 : n)
}

export function createClaude(ctx, exec) {
  const cli = async (args, { timeout = 60000, json = false, onData } = {}) => {
    const r = await exec.tool('claude', args, { timeout, onData })
    if (r.missing) return { ok: false, missing: true, out: '', err: '' }
    return { ok: r.code === 0, code: r.code, out: r.out, err: r.err, data: json ? parseJsonOut(r.out) : null }
  }

  const installedFile = () => readJson(join(ctx.pluginsDir, 'installed_plugins.json'), {})
  const settings = () => readJson(ctx.settingsJson, {})

  // Plugins pelos arquivos (quando o comando claude não está no PATH).
  function pluginsFromFiles() {
    const enabled = settings().enabledPlugins || {}
    const out = []
    for (const [id, list] of Object.entries(installedFile().plugins || {})) {
      for (const e of Array.isArray(list) ? list : [list]) {
        out.push({ id, version: e.version, scope: e.scope || 'user', enabled: enabled[id] !== false, installPath: e.installPath, installedAt: e.installedAt, lastUpdated: e.lastUpdated })
      }
    }
    return out
  }

  async function listPlugins() {
    const r = await cli(['plugin', 'list', '--json'], { json: true, timeout: 45000 })
    const list = Array.isArray(r.data) ? r.data : pluginsFromFiles()
    const shas = installedFile().plugins || {}
    return {
      cli: !r.missing,
      plugins: list.map((p) => {
        const rec = (Array.isArray(shas[p.id]) ? shas[p.id] : []).find((x) => (x.scope || 'user') === (p.scope || 'user')) || {}
        return { ...p, gitCommitSha: rec.gitCommitSha || null }
      }),
    }
  }

  const marketplaces = () => readJson(join(ctx.pluginsDir, 'known_marketplaces.json'), {})

  // Versão mais nova de um plugin, lida do marketplace já atualizado no computador.
  function marketplaceLatest(id) {
    const [name, mkt] = id.split('@')
    const loc = marketplaces()[mkt]?.installLocation
    if (!loc) return null
    const entry = (readJson(join(loc, '.claude-plugin', 'marketplace.json'), null)?.plugins || []).find((p) => p && p.name === name)
    if (!entry) return null
    let version = entry.version || null
    let sha = null
    if (typeof entry.source === 'string') version = version || readJson(join(loc, entry.source, '.claude-plugin', 'plugin.json'), null)?.version || null
    else if (entry.source && typeof entry.source === 'object') sha = entry.source.sha || null
    return { version, source: sha ? { sha } : {} }
  }

  async function available() {
    const r = await cli(['plugin', 'list', '--json', '--available'], { json: true, timeout: 120000 })
    return r.data && Array.isArray(r.data.available) ? r.data.available : null
  }

  // O que vem dentro de um plugin: skills, comandos e agentes (para ligar o uso ao plugin certo).
  function inventory(installPath) {
    const names = (sub, ext) => {
      try {
        return readdirSync(join(installPath, sub)).filter((f) => !ext || f.endsWith(ext)).map((f) => (ext ? f.slice(0, -ext.length) : f))
      } catch {
        return []
      }
    }
    const manifest = readJson(join(installPath, '.claude-plugin', 'plugin.json'), {}) || {}
    const mcp = readJson(join(installPath, '.mcp.json'), null)
    return {
      name: manifest.name || null,
      description: manifest.description || null,
      skills: names('skills').filter((s) => existsSync(join(installPath, 'skills', s, 'SKILL.md'))),
      commands: names('commands', '.md'),
      agents: names('agents', '.md'),
      mcp: Object.keys(mcp?.mcpServers || manifest.mcpServers || {}),
    }
  }

  async function details(name) {
    const r = await cli(['plugin', 'details', name], { timeout: 30000 })
    return r.ok ? { tokens: parseTokenCost(r.out), text: r.out } : null
  }

  // Skills soltas em ~/.claude/skills, ligadas e desligadas (o app guarda as desligadas à parte).
  function listSkills() {
    const read = (root, enabled) =>
      listDirs(root)
        .filter((n) => existsSync(join(root, n, 'SKILL.md')) && !existsSync(join(root, n, '.claude-plugin', 'plugin.json')))
        .map((n) => {
          const dir = join(root, n)
          const fm = readFrontmatter(join(dir, 'SKILL.md')) || {}
          const git = readGitInfo(realPath(dir))
          return { name: n, title: fm.name || n, description: fm.description || '', dir, enabled, link: isLink(dir), git, size: fm.size || 0 }
        })
    return [...read(ctx.skillsDir, true), ...read(ctx.disabledSkills, false)]
  }

  function listMcp() {
    const on = readJson(ctx.claudeJson, {})?.mcpServers || {}
    const off = readJson(ctx.disabledMcp, {}) || {}
    return [
      ...Object.entries(on).map(([name, config]) => ({ name, config, enabled: true })),
      ...Object.entries(off).filter(([name]) => !on[name]).map(([name, config]) => ({ name, config, enabled: false })),
    ]
  }

  // Liga ou desliga um plugin ou mod.
  async function setPlugin(id, on, onData) {
    const r = await cli(['plugin', on ? 'enable' : 'disable', id, '--json'], { json: true, onData })
    if (!r.missing) return { ok: r.ok && r.data?.outcome !== 'failed', out: r.out + r.err }
    const s = settings()
    s.enabledPlugins = { ...(s.enabledPlugins || {}), [id]: !!on }
    writeJson(ctx.settingsJson, s)
    return { ok: true, out: 'settings.json' }
  }

  async function uninstallPlugin(id, onData) {
    const r = await cli(['plugin', 'uninstall', id, '--json'], { json: true, timeout: 120000, onData })
    return { ok: r.ok && r.data?.outcome !== 'failed', missing: r.missing, out: r.out + r.err }
  }

  // Atualiza o marketplace e o plugin. Se o marketplace pedir para rodar um comando, devolve para a pessoa aprovar.
  async function updatePlugin(id, onData, acceptSha) {
    const mkt = id.split('@')[1]
    if (mkt && mkt !== 'builtin' && mkt !== 'skills-dir') await cli(['plugin', 'marketplace', 'update', mkt], { timeout: 180000, onData })
    const args = ['plugin', 'update', id, '--json', ...(acceptSha ? ['--accept-command', acceptSha] : [])]
    const r = await cli(args, { json: true, timeout: 300000, onData })
    const shown = r.data?.shownCommand
    if (shown?.sha256 && !r.ok) return { ok: false, needsApproval: { command: shown.command || shown.text || '', sha256: shown.sha256 }, out: r.out + r.err }
    return { ok: r.ok && r.data?.outcome !== 'failed', missing: r.missing, out: r.out + r.err }
  }

  const refreshMarketplaces = (onData) => cli(['plugin', 'marketplace', 'update'], { timeout: 300000, onData })

  // Desligar uma skill = tirar a pasta de ~/.claude/skills e guardar com o app. Ligar = devolver.
  function setSkill(name, on) {
    const from = on ? join(ctx.disabledSkills, name) : join(ctx.skillsDir, name)
    const to = on ? join(ctx.skillsDir, name) : join(ctx.disabledSkills, name)
    if (!isDir(from)) return { ok: false, out: 'pasta não encontrada' }
    moveDir(from, to)
    return { ok: true, out: to }
  }

  // Desligar um conector = guardar a configuração e tirar do Claude Code. Ligar = devolver igualzinho.
  async function setMcp(name, on, onData) {
    const store = readJson(ctx.disabledMcp, {}) || {}
    if (!on) {
      const config = readJson(ctx.claudeJson, {})?.mcpServers?.[name]
      if (!config) return { ok: false, out: 'conector não encontrado' }
      writeJson(ctx.disabledMcp, { ...store, [name]: config })
      const r = await cli(['mcp', 'remove', name, '-s', 'user'], { onData })
      if (r.missing) editMcp((m) => delete m[name])
      else if (!r.ok) return { ok: false, out: r.out + r.err }
      return { ok: true, out: '' }
    }
    const config = store[name]
    if (!config) return { ok: false, out: 'configuração guardada não encontrada' }
    const r = await cli(['mcp', 'add-json', '-s', 'user', name, JSON.stringify(config)], { onData })
    if (r.missing) editMcp((m) => (m[name] = config))
    else if (!r.ok) return { ok: false, out: r.out + r.err }
    delete store[name]
    writeJson(ctx.disabledMcp, store)
    return { ok: true, out: '' }
  }

  async function removeMcp(name, onData) {
    const store = readJson(ctx.disabledMcp, {}) || {}
    if (store[name]) {
      delete store[name]
      writeJson(ctx.disabledMcp, store)
    }
    const on = readJson(ctx.claudeJson, {})?.mcpServers?.[name]
    if (!on) return { ok: true, out: '' }
    const r = await cli(['mcp', 'remove', name, '-s', 'user'], { onData })
    if (r.missing) editMcp((m) => delete m[name])
    return { ok: r.missing || r.ok, out: r.out + r.err }
  }

  function editMcp(change) {
    const data = readJson(ctx.claudeJson, {}) || {}
    data.mcpServers = data.mcpServers || {}
    change(data.mcpServers)
    writeJson(ctx.claudeJson, data)
  }

  return { cli, listPlugins, marketplaces, marketplaceLatest, available, inventory, details, listSkills, listMcp, setPlugin, uninstallPlugin, updatePlugin, refreshMarketplaces, setSkill, setMcp, removeMcp }
}
